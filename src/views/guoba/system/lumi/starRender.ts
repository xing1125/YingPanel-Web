/**
 * 星图的 Canvas 2D 绘制层（纯函数：吃 ctx + 场景状态，不持有组件状态）。
 *
 * 为什么从 SVG innerHTML 换成 Canvas（已批 B 方案）：
 *   旧实现每帧把整个场景序列化成 HTML 字符串再让浏览器重新解析建树，
 *   自转/拖拽时每秒 60 次全量解析是主要开销，而且没有平价的方式画 minimap 视口框。
 *   Canvas 每帧只是重放绘制指令；交互命中从「DOM data-node」换成几何最近点检测。
 *
 * 视觉逐项复刻旧 SVG 输出（颜色/尺寸/排序/透明度公式都没动）：
 *   - 人物光晕：feGaussianBlur 滤镜 → 径向渐变（近似，肉眼同观感）
 *   - 呼吸光圈：SMIL <animate> → 相位 = f(now)，钉钟下完全确定
 *   - 文字描边：paint-order:stroke → 先 strokeText 再 fillText
 *
 * 确定性纪律：所有随时间变的量（呼吸相位）都从 Date.now() 推导——
 * harness 钉死时钟后，连续重绘的每一帧都逐像素相同，截图 A/A = 0。
 */
import { COLOR, GEO, orbitPoint, project, viewRect, type Cam, type Placed } from './memoryGraphGeom';
import { drawGlobe } from './globeMesh';

/** 一次绘制所需的全部状态（由 StarMap 组装） */
export interface SceneState {
  nodes: Placed[];
  links: Array<{ source: string; target: string; kind?: string }>;
  categories: string[];
  cam: Cam;
  use3d: boolean;
  /** 压暗集合：搜索时=未命中者；聚焦时=非邻接者；null=无人被压暗 */
  dimIds: Set<string> | null;
  hoverId: string;
  /** 当前聚焦的节点（点人/实体后）：只有它和它的邻居是亮的 */
  focusId?: string;
  /** 她此刻的心境（-1 厌恶 ~ 1 偏好）：球心那句「今天偏暖」靠它 */
  mood?: number;
  /** 球心头像（已加载的 image），没有就只画光核 */
  avatar?: HTMLImageElement | null;
  /** 已固定（拖拽钉住）的节点 id 集合，画金色虚线标记 */
  pinnedSet: Set<string>;
  /** 呼吸光圈相位基准（Date.now()；harness 钉钟 → 恒定） */
  now: number;
  /** 遗忘推演用的「虚拟此刻」（now + N 天）；只驱动留存，不驱动动画/呼吸 */
  simNow?: number;
  /** 减少动态：呼吸光圈画静态一帧，不进动画循环 */
  reduceMotion: boolean;
  /** 星轨模式：轨道环 = 扇区，节点坐在环上（2026-11-06 参考太阳系式记忆轨道） */
  orbitMode?: boolean;
  /** 超宽画布横向铺展系数（轨道环与节点同步拉伸） */
  spreadX?: number;
  /** 星球模式下球的世界半径 */
  globeR?: number;
}

/** 投影后的节点（渲染、命中检测、探针三方共用的缓存） */
export interface ProjNode {
  id: string;
  cat: number;
  /** viewBox 坐标系下的屏幕位置与半径（viewBox 与画布 css 像素 1:1，见 StarMap 的视口变换） */
  sx: number;
  sy: number;
  r: number;
  clickable: boolean;
  dimmed: boolean;
  fresh: boolean;
  isEnt: boolean;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** 两个 hex 之间插值：用来给记忆上「年龄色温」（新→暖、旧→冷） */
function mixHex(a: string, b: string, t: number): string {
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const va = parseInt(pa.length === 3 ? pa.split('').map((c) => c + c).join('') : pa, 16);
  const vb = parseInt(pb.length === 3 ? pb.split('').map((c) => c + c).join('') : pb, 16);
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round((((va >> 16) & 255) * (1 - k) + ((vb >> 16) & 255) * k));
  const g = Math.round((((va >> 8) & 255) * (1 - k) + ((vb >> 8) & 255) * k));
  const bl = Math.round(((va & 255) * (1 - k) + (vb & 255) * k));
  return `rgb(${r},${g},${bl})`;
}

/**
 * 银河星系底图（2026-11-02 用户要求「参考银河星系、不要其它形状」）。
 * 结构：明亮核球 → 4 条对数旋臂（2 主 2 淡）→ 臂间尘埃带 → 外围暗角。
 * 视角做成倾斜盘（y 方向压到 0.62），才有星系的斜视感，不是正面圆形。
 * 全部由固定种子 PRNG 驱动：同一 seed 逐像素恒定，门禁 A/A 不破。
 */
const GAL = { arms: 5, r0: 17, k: 0.335, squash: 0.62, thMax: 8.25 }; // 臂数=扇区数，视觉上才对齐

/** 旋臂上的点：u∈[0,1] 沿臂走，arm 选臂号 */
function galaxyPoint(u: number, arm: number, W: number, H: number, jr = 1, ja = 0) {
  const th = u * GAL.thMax;
  const r = GAL.r0 * Math.exp(GAL.k * th) * jr;
  const a = th + (arm * TAU) / GAL.arms + ja;
  return { x: W / 2 + Math.cos(a) * r, y: H / 2 + Math.sin(a) * r * GAL.squash };
}

export function makeNebula(w: number, h: number, seed = 20261102): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  if (!c) return null;
  let s = seed % 2147483647;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const cx = w / 2;
  const cy = h / 2;

  c.fillStyle = '#05070e';
  c.fillRect(0, 0, w, h);

  // 核球：暖白光核 → 金 → 透明的三层，星系的重心
  const core = [
    [0, 'rgba(255,242,214,0.16)', 16],
    [0.35, 'rgba(255,206,148,0.07)', 38],
    [1, 'rgba(255,176,116,0)', 74],
  ] as Array<[number, string, number]>;
  for (const [stop, col, r] of core) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, cy, r, r * (stop === 0 ? 0.9 : GAL.squash + 0.28), 0, 0, TAU);
    c.fill();
  }

  // 旋臂：沿对数螺旋撒柔光斑，越往外越冷（内金 → 中蓝白 → 外蓝紫）
  const ARM_SAMPLES = 460;
  const galScale = Math.min(w, h) / 1180; // 方形贴图里把星系缩到「竖着也放得下」：半径 ≈ 0.4×边长
  for (let i = 0; i < ARM_SAMPLES; i++) {
    const arm = i % GAL.arms;
    const u = (i / ARM_SAMPLES) * GAL.thMax / GAL.thMax; // 0..1 均匀
    const fade = arm % 2 === 1 ? 0.6 : 1; // 隔一条淡一档，5 臂时是 3 主 2 副
    const jr = 0.95 + rnd() * 0.1; // 收紧径向抖动：臂要细才像臂，散开就成雾
    const ja = (rnd() - 0.5) * 0.075;
    const pt = galaxyPoint(u, arm, w, h, jr * galScale, ja);
    const dist = Math.hypot(pt.x - cx, (pt.y - cy) / GAL.squash);
    const warm = Math.max(0, 1 - dist / 120);
    // 色:核区暖金 → 中段蓝白 → 外缘紫蓝;越外越冷,星系才有温度梯度
    const col = warm > 0.45
      ? `255,${Math.round(206 + warm * 34)},${Math.round(150 + warm * 70)}`
      : dist < 170
        ? '64,108,232'
        : dist < 260
          ? '56,74,204'
          : '94,68,214';
    const a = (0.075 + 0.105 * fade) * (0.5 + rnd() * 0.85) * (0.45 + 0.55 * Math.min(1, dist / 150));
    const br = (9 + dist * 0.07 + rnd() * 12) * galScale;
    const g = c.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, br);
    g.addColorStop(0, `rgba(${col},${a.toFixed(3)})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(pt.x - br, pt.y - br, br * 2, br * 2);
  }

  // 盘面零散星尘云：填掉空黑区（记忆少的时候，空的地方不该是死黑）
  for (let i = 0; i < 46; i++) {
    const rr = Math.sqrt(rnd()) * Math.max(w, h) * 0.46 * galScale;
    const aa = rnd() * TAU;
    const px2 = cx + Math.cos(aa) * rr;
    const py2 = cy + Math.sin(aa) * rr * GAL.squash;
    const br = 12 + rnd() * 26;
    const g = c.createRadialGradient(px2, py2, 0, px2, py2, br);
    g.addColorStop(0, `rgba(96,120,210,${(0.03 + rnd() * 0.045).toFixed(3)})`);
    g.addColorStop(1, 'rgba(96,120,210,0)');
    c.fillStyle = g;
    c.fillRect(px2 - br, py2 - br, br * 2, br * 2);
  }

  // 盘面薄雾：倾斜的椭圆雾，星系才有「盘」的体积，不是几条臂浮在真空里
  {
    const hz = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.52);
    hz.addColorStop(0, 'rgba(58,74,152,0.14)');
    hz.addColorStop(0.55, 'rgba(44,56,132,0.07)');
    hz.addColorStop(1, 'rgba(40,48,120,0)');
    c.save();
    c.translate(cx, cy);
    c.scale(1, GAL.squash);
    c.translate(-cx, -cy);
    c.fillStyle = hz;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  // 臂上的星团结：几处明显更亮的团，旋臂才有「骨节」
  for (let i = 0; i < 64; i++) {
    const arm = i % GAL.arms;
    const u = 0.06 + rnd() * 0.9;
    const pt = galaxyPoint(u, arm, w, h, (0.97 + rnd() * 0.06) * galScale, (rnd() - 0.5) * 0.05);
    const br = 3.5 + rnd() * 7;
    const g = c.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, br);
    g.addColorStop(0, `rgba(150,182,255,${(0.09 + rnd() * 0.13).toFixed(3)})`);
    g.addColorStop(1, 'rgba(150,182,255,0)');
    c.fillStyle = g;
    c.fillRect(pt.x - br, pt.y - br, br * 2, br * 2);
  }

  // 尘埃带：沿臂内侧压暗，星系才有「骨头」
  for (let i = 0; i < 110; i++) {
    const arm = i % GAL.arms;
    const u = rnd();
    const pt = galaxyPoint(u, arm, w, h, (0.88 + rnd() * 0.06) * galScale, (rnd() - 0.5) * 0.07);
    const br = 4 + rnd() * 10;
    const g = c.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, br);
    g.addColorStop(0, `rgba(3,5,11,${0.1 + rnd() * 0.12})`);
    g.addColorStop(1, 'rgba(3,5,11,0)');
    c.fillStyle = g;
    c.fillRect(pt.x - br, pt.y - br, br * 2, br * 2);
  }

  // 场星：手臂上更密（密度本身就是旋臂的证据）
  for (let i = 0; i < 620; i++) {
    const onArm = i % 4 !== 0;
    const pt = onArm
      ? galaxyPoint(rnd(), i % GAL.arms, w, h, (0.9 + rnd() * 0.2) * galScale, (rnd() - 0.5) * 0.3)
      : { x: rnd() * w, y: rnd() * h };
    c.fillStyle = `rgba(${onArm ? '210,226,255' : '170,190,230'},${(0.08 + rnd() * 0.22).toFixed(3)})`;
    c.beginPath();
    c.arc(pt.x, pt.y, 0.35 + rnd() * 0.8, 0, TAU);
    c.fill();
  }

  // 未探索星域：外圈几团极淡的椭圆薄影（远处的星云/星系），只做纵深，不当数据
  for (let i = 0; i < 14; i++) {
    const a2 = rnd() * TAU;
    const rr = Math.max(w, h) * (0.42 + rnd() * 0.18);
    const gx = cx + Math.cos(a2) * rr;
    const gy = cy + Math.sin(a2) * rr * GAL.squash;
    const rx = 14 + rnd() * 26;
    const ry = rx * (0.35 + rnd() * 0.4);
    const g = c.createRadialGradient(gx, gy, 0, gx, gy, rx);
    g.addColorStop(0, `rgba(120,140,220,${(0.03 + rnd() * 0.04).toFixed(3)})`);
    g.addColorStop(1, 'rgba(120,140,220,0)');
    c.save();
    c.translate(gx, gy);
    c.rotate(rnd() * Math.PI);
    c.scale(1, ry / rx);
    c.translate(-gx, -gy);
    c.fillStyle = g;
    c.fillRect(gx - rx, gy - rx, rx * 2, rx * 2);
    c.restore();
  }

  // 外围暗角：星系边缘化进深空
  const vg = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.78);
  vg.addColorStop(0, 'rgba(3,6,13,0)');
  vg.addColorStop(1, 'rgba(3,6,13,0.7)');
  c.fillStyle = vg;
  c.fillRect(0, 0, w, h);
  return cv;
}

/** 世界坐标 → 屏幕坐标 + 派生量（draw/hitTest/debug 共用，保证三方看到同一个场景） */
export function projectNodes(st: SceneState): ProjNode[] {
  const use3d = st.use3d;
  return st.nodes.map((n: any) => {
    const p = project(n, st.cam, use3d);
    const cat = n.cat ?? n.category ?? 0;
    // 人：星的大小 = 事实条数（value 已由后端改为事实数），动态范围拉大，
    // 认真记过的人必须是明显更大的恒星；事实仍按重要度。
    const size =
      (cat === 0 ? 8 + Math.min(15, n.v * 2.2) : 2.6 + n.v * 3.6) * (use3d ? p.k : 1.15);
    return {
      id: n.id,
      cat,
      sx: p.x,
      sy: p.y,
      r: size,
      clickable: (!!n.raw || cat === 0 || n.kind === 'entity'),
      dimmed: st.dimIds ? !st.dimIds.has(n.id) : false,
      fresh: !!(n.raw?.at && st.now - n.raw.at < 7 * 86400000),
      isEnt: n.kind === 'entity',
    };
  });
}

/** 几何命中检测：光标 (mx,my)（viewBox 坐标）最近的**可点**节点，热区 = max(r+4, 9) */
export function hitTest(P: ProjNode[], mx: number, my: number): ProjNode | null {
  let best: ProjNode | null = null;
  let bestD = Infinity;
  for (const p of P) {
    if (!p.clickable || p.dimmed) continue;
    const d = Math.hypot(p.sx - mx, p.sy - my);
    const hit = Math.max(p.r + 4, 9);
    if (d <= hit && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/* ════════════════════════════════════════════════════════════════════════
 * D7 纯粒子渲染层（2026-11-02）
 * 画布上没有一个圆、一条线、一个菱形——只有加性叠加的光点。唯一例外是文字。
 * 确定性：每粒的位置/相位 = f(节点投影, 固定种子, st.now)。钉钟下逐像素恒定；
 *         reduced-motion 时相位固定 0（静态一帧）。
 * 性能：sprite 预渲染 + drawImage 盖章（不用 shadowBlur），单帧 ~2400 粒。
 * ════════════════════════════════════════════════════════════════════════ */
const TAU = Math.PI * 2;

/** 字符串 → 32 位种子（FNV-1a）：同一节点永远同一团粒子 */
const hashStr = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** (种子, 序号) → [0,1)：粒子散布用它，不用 Math.random 才不会逐帧抖 */
const hash2 = (seed: number, i: number): number => {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((i | 0) + 0x165667b1, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2545f491);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};

/** sprite 档位（像素）：按粒子半径挑最近一档，避免大幅缩放糊掉 */
const SPRITE_PX = [12, 20, 32, 48];
const spriteCache = new Map<string, HTMLCanvasElement[]>();

const hexRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

/**
 * 粒子贴图，两套：
 *   soft —— 径向柔光，给「晕」用（加性叠加成辉）
 *   hard —— 中心实、边缘只留 12% 羽化，给「核」用：一颗星得先有个清楚的核，才不会被邻星糊成雾
 */
function spriteOf(col: string, k: number, hard = false): HTMLCanvasElement | null {
  const key = hard ? `${col}|h` : col;
  let arr = spriteCache.get(key);
  if (!arr) {
    if (typeof document === 'undefined') return null;
    const [r, g, b] = hexRgb(col);
    arr = SPRITE_PX.map((px) => {
      const cv = document.createElement('canvas');
      cv.width = px;
      cv.height = px;
      const c = cv.getContext('2d') as CanvasRenderingContext2D;
      const m = px / 2;
      const gr = c.createRadialGradient(m, m, 0, m, m, m);
      if (hard) {
        // 2026-11-06 用户「咋还是色块」：实心盘改成「亮核+快速衰减」的发光星型
        gr.addColorStop(0, 'rgba(255,255,255,0.75)');
        gr.addColorStop(0.26, `rgba(${r},${g},${b},0.92)`);
        gr.addColorStop(0.5, `rgba(${r},${g},${b},0.5)`);
        gr.addColorStop(0.8, `rgba(${r},${g},${b},0.12)`);
        gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      } else {
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.22, `rgba(${r},${g},${b},1)`);
        gr.addColorStop(0.5, `rgba(${r},${g},${b},0.46)`);
        gr.addColorStop(0.78, `rgba(${r},${g},${b},0.13)`);
        gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      }
      c.fillStyle = gr;
      c.fillRect(0, 0, px, px);
      return cv;
    });
    spriteCache.set(key, arr);
  }
  return arr[k];
}

/** 盖一颗粒子（坐标系已是 viewBox 0 0 GW GH） */
function stamp(
  ctx: CanvasRenderingContext2D,
  col: string,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  hard = false,
): void {
  if (alpha <= 0.004 || radius <= 0.15) return;
  const k = radius < 2.2 ? 0 : radius < 4.2 ? 1 : radius < 8 ? 2 : 3;
  const sp = spriteOf(col, k, hard);
  if (!sp) return;
  ctx.globalAlpha = alpha > 1 ? 1 : alpha;
  ctx.drawImage(sp, x - radius, y - radius, radius * 2, radius * 2);
  // 复位：粒子是加性叠加的临时透明度，不能漏给后面的描边/文字（漏了环线会整条变淡）
  ctx.globalAlpha = 1;
}

/** 深度淡出系数：3D 按远近，2D 恒定（与旧 SVG 的 near 公式一致） */
const nearOf = (z: number, use3d: boolean) => (use3d ? clamp01(1 - (z + 300) / 600) : 0.85);

/**
 * 留存模型（借鉴 dafeiyu-astrbot 的 memory_observatory / LivingMemory）：
 *   ① 半衰期按记忆类型分档，不是一个全局 30 天；
 *   ② 双轨留存——细节(detail)掉得快，要点(gist)掉得慢：记忆久了「说不上细节但记得这回事」。
 *      detail = 2^(-age/half_life)      → 驱动粒子数（细节散了就是粒子少了）
 *      gist   = 2^(-age/(half_life*3))  → 驱动亮度（要点还在就不该全灭）
 *   纯函数、只看 (now, at, kind)，钉钟下恒定。
 */
export /**
 * 半衰表 = 插件 profile.js 的 HALF_LIFE_BY_KIND（逐字对齐）。
 * 面板显示的留存必须和她真实召回用的模型完全一致——
 * 否则「清晰/淡化/沉睡」三档就是在骗人。
 */
const HALF_LIFE: Record<string, number> = {
  事件: 7,
  其他: 7,
  计划: 2,
  关系: 90,
  爱好: 60,
  口味: 60,
  宠物: 60,
  工作: 180,
  称呼: 365,
  城市: 365,
  忌讳: 365,
};
export function retentionOf(kind: string, at: number | undefined, now: number): { detail: number; gist: number } {
  if (!at) return { detail: 1, gist: 1 };
  const hl = HALF_LIFE[kind] ?? 30; // 插件默认 HALF_LIFE_DAYS=30
  const age = Math.max(0, (now - at) / 86400000);
  // 插件 vitalityOf：单轨 0.5^(days/half)，pinned 恒 1。detail/gist 两字段都取同一值，
  // 上层（亮度/粒子数）不用改——显示语义从「双轨」退回「单轨」，换来与召回行为一致。
  const v = Math.pow(0.5, age / hl);
  return { detail: v, gist: v };
}

/** 脑叶扇区（cat = idx + 1） */
const SEC_NAMES = ['称呼', '爱好', '口味', '其他', '未完的事'];
const SECT_LBL: Record<string, string> = {
  称呼: '称呼与关系',
  爱好: '爱好区',
  口味: '口味区',
  其他: '日常匰',
  未完的事: '未完的事',
};

/** 星尘：七成落在旋臂上（密度即结构），三成撒在臂间做底噪；远近视差分层 */
const DUST_N = 320;
function drawStardust(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  const px = st.cam.panX;
  const py = st.cam.panY;
  for (let i = 0; i < DUST_N; i++) {
    const far = i >= 190;
    const k = far ? 0.34 : 0.16;
    const onArm = i % 10 < 7;
    const base = onArm
      ? galaxyPoint(hash2(0x51ab, i * 5), i % GAL.arms, GEO.W, GEO.H, 0.9 + hash2(0x77c1, i) * 0.22, (hash2(0x2b3d, i) - 0.5) * 0.3)
      : { x: hash2(0x51ab, i * 5) * GEO.W, y: hash2(0x77c1, i * 5 + 1) * GEO.H };
    // 缓慢公转（约 6 分钟一圈）：星尘是点，转动不会有纹理裁切问题
    const rot = t * 0.00006; // 与银河同一角速度（约 105 秒一圈），两层才不打架
    const cx0 = GEO.W / 2;
    const cy0 = GEO.H / 2;
    const rx0 = base.x - cx0;
    const ry0 = base.y - cy0;
    let x = cx0 + rx0 * Math.cos(rot) - ry0 * Math.sin(rot) - px * k;
    let y = cy0 + rx0 * Math.sin(rot) + ry0 * Math.cos(rot) - py * k;
    x = ((x % GEO.W) + GEO.W) % GEO.W;
    y = ((y % GEO.H) + GEO.H) % GEO.H;
    const tw = 0.62 + 0.38 * Math.sin(t * 0.0011 + hash2(0x2b3d, i * 5) * TAU);
    const a0 = (far ? 0.13 : 0.24) * (onArm ? 1.15 : 0.7);
    const a = a0 * (0.45 + 0.55 * hash2(0x91d3, i * 5 + 2)) * tw;
    const rad = far ? 0.7 + 0.5 * hash2(0x33, i) : 1.0 + 0.9 * hash2(0x35, i);
    stamp(ctx, far ? '#8fb8ff' : '#c9d8ff', x, y, rad, a);
  }
}

/**
 * 神经网络氛围层（D7：只做氛围不做结构）——三层极淡的脑回粒子轮廓，
 * 用它替掉旧的 3D 虚线轨道环：既不出现「圆」，又保留纵深线索。
 * 沿世界坐标的圆采样后投影，所以会随相机一起转。
 */
const CONTOUR_R = [150, 214, 272];
function drawNeuralContours(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  for (let li = 0; li < CONTOUR_R.length; li++) {
    const r = CONTOUR_R[li];
    const n = 34 + li * 4;
    const spin = t * 0.00004 * (li % 2 ? -1 : 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + spin;
      const wob = 1 + 0.055 * Math.sin(a * 3 + li * 1.7) + 0.03 * Math.sin(a * 5 - li);
      const p = project(
        { x: Math.cos(a) * r * wob, y: Math.sin(a * 2 + li * 1.3) * 12, z: Math.sin(a) * r * wob },
        st.cam,
        st.use3d,
      );
      stamp(ctx, '#6f9bd1', p.x, p.y, 1.3 + 0.9 * hash2(li * 97 + 3, i), 0.05);
    }
  }
}

/** 边上的粒子（返回边两端的投影与方向基准，供粒子流与突触脉冲共用） */
interface Flow {
  from: ProjNode;
  to: ProjNode;
  kind: string;
  col: string;
  alpha: number;
  seed: number;
  z: number;
}

function buildFlows(st: SceneState, P: ProjNode[]): Flow[] {
  const byId = new Map(P.map((p) => [p.id, p]));
  const zOf = new Map(st.nodes.map((n: any) => [n.id, n.z ?? 0]));
  const out: Flow[] = [];
  for (const l of st.links as any[]) {
    const a = byId.get(l.source);
    const b = byId.get(l.target);
    if (!a || !b) continue;
    const isTopic = l.kind === 'topic';
    const isMentions = l.kind === 'mentions';
    const isChain = l.kind === 'chain';
    // 方向：人 → 事实（决策 4「她主动想起」）；两端都不是人则按 source→target
    const from = a.cat === 0 ? a : b.cat === 0 ? b : a;
    const to = from === a ? b : a;
    out.push({
      from,
      to,
      kind: l.kind,
      // chain = 星座连线：同一个人身上的故事线，暖金色（和实体金呼应，但更淡更暖）
      col: isTopic ? '#5ee7e0' : isMentions ? '#a9c6a0' : isChain ? '#ffd9a0' : '#9fc4e0',
      // D6 的降档口径换算到「每粒」：原来一条线 0.26/0.14/0.08，粒子流靠数量补
      alpha: isTopic ? 0.3 : isChain ? 0.34 : isMentions ? 0.17 : 0.11,
      seed: hashStr(`${from.id}>${to.id}`),
      z: ((zOf.get(a.id) ?? 0) + (zOf.get(b.id) ?? 0)) / 2,
    });
  }
  out.sort((m, n) => n.z - m.z); // 远 → 近
  return out;
}

/** 边的控制点：给每条边一点弧度，直线看着像「排线」，弧线才像神经纤维 */
function edgeCtrl(f: Flow): { cx: number; cy: number } {
  const dx = f.to.sx - f.from.sx;
  const dy = f.to.sy - f.from.sy;
  const len = Math.hypot(dx, dy) || 1;
  const bend = (hash2(f.seed, 3) - 0.5) * Math.min(46, len * 0.3);
  return { cx: (f.from.sx + f.to.sx) / 2 + (-dy / len) * bend, cy: (f.from.sy + f.to.sy) / 2 + (dx / len) * bend };
}

/** 二次贝塞尔取点（边与脉冲共用） */
function edgeAt(f: Flow, u: number, c: { cx: number; cy: number }): { x: number; y: number } {
  const w0 = (1 - u) * (1 - u);
  const w1 = 2 * (1 - u) * u;
  const w2 = u * u;
  return { x: w0 * f.from.sx + w1 * c.cx + w2 * f.to.sx, y: w0 * f.from.sy + w1 * c.cy + w2 * f.to.sy };
}

/** 连线：线消失，改成沿边滑动的粒子流（8–14 粒/边，两端淡出避免糊住节点） */
/** 神经连线实体层：星轨模式下给每条边画一条淡弧线（粒子流是「动」，这层是「网」） */
/** 神经连线：沿贝塞尔的粒子珠链（呼吸明暗）——连线也是光，不是线 */
function drawEdgeLines(ctx: CanvasRenderingContext2D, st: SceneState, flows: Flow[], t: number): void {
  for (const f of flows) {
    const dx = f.to.sx - f.from.sx;
    const dy = f.to.sy - f.from.sy;
    if (Math.abs(dx) + Math.abs(dy) < 1) continue;
    const len = Math.hypot(dx, dy);
    const ctrl = edgeCtrl(f);
    const breathe = 0.7 + 0.3 * Math.sin(t * 0.0009 + f.seed);
    // 星座连线（chain）是这张图的主叙事，珠链比话题边更亮更密
    const col = f.kind === 'topic' ? '#4de8c2' : f.kind === 'chain' ? '#ffce8f' : '#8fc0f5';
    const chainMul = f.kind === 'chain' ? 1.7 : 1;
    const n = Math.max(8, Math.min(26, Math.round((len / 9) * chainMul)));
    for (let i = 0; i < n; i++) {
      const u = 0.06 + (i / (n - 1 || 1)) * 0.88;
      const pt = edgeAt(f, u, ctrl);
      const a = 0.16 * breathe * chainMul * Math.pow(Math.sin(Math.PI * u), 1.6);
      stamp(ctx, col, pt.x, pt.y, f.kind === 'chain' ? 1.25 : 1.05, a);
    }
  }
}

function drawEdgeStreams(ctx: CanvasRenderingContext2D, st: SceneState, flows: Flow[], t: number): void {
  for (const f of flows) {
    const dx = f.to.sx - f.from.sx;
    const dy = f.to.sy - f.from.sy;
    if (Math.abs(dx) + Math.abs(dy) < 1) continue;
    const len = Math.hypot(f.to.sx - f.from.sx, f.to.sy - f.from.sy);
    const ctrl = edgeCtrl(f);
    const n = Math.max(14, Math.min(38, Math.round(len / 7.2))); // 按边长定密度：间距恒定才像细丝不像断点
    const speed = 0.00003 + hash2(f.seed, 2) * 0.00005;
    const near = nearOf(f.z, st.use3d);
    const a0 = f.alpha * 1.25 * (0.35 + near * 0.9);
    for (let i = 0; i < n; i++) {
      const j = hash2(f.seed, 10 + i);
      // 相位沿边参数推进 = 流动；每粒速度略不同，才像「流」而不是「传送带」
      const u = ((i / n + t * speed * (0.6 + 0.9 * j)) % 1 + 1) % 1;
      const uu = 0.07 + u * 0.86;
      const p = edgeAt(f, uu, ctrl);
      const x = p.x + (j - 0.5) * 0.9;
      const y = p.y + (hash2(f.seed, 40 + i) - 0.5) * 0.9;
      const a = a0 * Math.pow(Math.sin(Math.PI * uu), 2.2) * (0.55 + 0.45 * j);
      stamp(ctx, f.col, x, y, 1.25 + 1.05 * hash2(f.seed, 70 + i), a);
    }
    // 神经末梢：约三分之一的边在侧向长出 3 粒短分叉，网络才不是一堆平行线
    if (hash2(f.seed, 11) > 0.66) {
      const ub = 0.3 + hash2(f.seed, 12) * 0.4;
      const bp = edgeAt(f, ub, ctrl);
      const nx = -(f.to.sy - f.from.sy) / len;
      const ny = (f.to.sx - f.from.sx) / len;
      const dir = hash2(f.seed, 13) > 0.5 ? 1 : -1;
      for (let k = 1; k <= 3; k++) {
        const d = k * (2.2 + hash2(f.seed, 14 + k) * 1.6);
        stamp(ctx, f.col, bp.x + nx * d * dir, bp.y + ny * d * dir, 1.15 - k * 0.18, a0 * 0.5 * (1 - k * 0.25));
      }
    }
  }
}

/** 突触脉冲：粒子流的亮头 + 尾迹，同时最多 6 个（亮头是「她想起这件事」的瞬间） */
const PULSE_MAX = 6;
const PULSE_CYCLE = 4200;
function drawSynapsePulses(ctx: CanvasRenderingContext2D, st: SceneState, flows: Flow[], t: number): void {
  if (st.reduceMotion || !flows.length) return;
  const picked = flows
    .map((f) => ({ f, h: hash2(f.seed, 99) }))
    .sort((a, b) => a.h - b.h)
    .slice(0, PULSE_MAX);
  const span = 0.26;
  for (const { f, h } of picked) {
    const ph = ((t / PULSE_CYCLE + h) % 1 + 1) % 1;
    if (ph > span) continue; // 大部分时间不亮，亮起来才像「突然想起」
    const prog = ph / span;
    const ctrl = edgeCtrl(f);
    for (let k = 0; k < 5; k++) {
      const u = Math.max(0, prog - k * 0.038);
      const a = (k === 0 ? 0.9 : 0.5 * (1 - k / 5)) * Math.sin(Math.PI * Math.min(1, prog + 0.08));
      const pt = edgeAt(f, 0.07 + u * 0.86, ctrl);
      stamp(ctx, k === 0 ? '#eaf6ff' : f.col, pt.x, pt.y, k === 0 ? 2.1 : 1.1 - k * 0.14, a);
    }
  }
}

/**
 * 年龄色温：新记忆偏暖（她的肤色），旧记忆偏冷（冰蓝）。
 * 人 / 实体不参与——人是常驻的，不该按时间褪色。
 */
function ageTint(base: string, n: any, st: SceneState, skip: boolean): string {
  if (skip) return base;
  const at = n?.raw?.at;
  if (!at) return base;
  const ageDays = Math.max(0, ((st.simNow ?? st.now) - at) / 86400000);
  if (ageDays <= 14) return mixHex(base, '#ffe0b8', 0.55);
  if (ageDays <= 45) return mixHex(base, '#ffe0b8', 0.3);
  if (ageDays <= 120) return base;
  return mixHex(base, '#7f9bb4', 0.45);
}

/** 节点：人=48 粒星云、事实=8–24 粒（随重要度）、实体=沿菱形轮廓的粒子环、钉住=公转粒子 */
function drawNodeClouds(
  ctx: CanvasRenderingContext2D,
  st: SceneState,
  P: ProjNode[],
  t: number,
): void {
  const world = new Map(st.nodes.map((n: any) => [n.id, n]));
  const zOf = new Map(st.nodes.map((n: any) => [n.id, n.z ?? 0]));
  const order = P.map((p) => ({ p, z: zOf.get(p.id) ?? 0 })).sort((m, n) => n.z - m.z);

  // 近期记忆的呼吸相位（全局同相，像整片星云在呼吸）
  const ph = st.reduceMotion ? 0 : (((t % 2600) + 2600) % 2600) / 2600;
  const tri = ph < 0.5 ? ph * 2 : 2 - ph * 2;

  const view = order.map(({ p, z }) => {
    const n: any = world.get(p.id);
    const near = st.use3d ? clamp01(1 - (z + 300) / 600) : 1;
    const kind = st.categories[p.cat] ?? '';
    // 人和实体不按时间衰减（人是节点、实体是话题锚点）；事实走双轨留存
    const ret = p.cat === 0 || p.isEnt ? { detail: 1, gist: 1 } : retentionOf(n?.raw?.k ?? kind, n?.raw?.at, st.simNow ?? st.now);
    // 亲密度：affinity 实测 -12..40，归一后决定「人的光晕」——越熟，那团光越大。
    // 核心大小仍只跟记忆量走，两个指标不混。
    const affRaw = p.cat === 0 ? Number(n?.raw?.affinity ?? 0) : 0;
    const aff = Math.max(0, Math.min(1, (affRaw + 12) / 52));
    // 情绪浓度：这个人名下带情绪标注的事实占比（0..1）。亮度跟着它走——
    // 一个只有流水账的人是一颗稳定的星，有喜怒哀乐的人是一颗会发光的星。
    const emo = p.cat === 0 ? clamp01(Number(n?.raw?.emoRatio) || 0) : 0;
    return {
      p,
      n,
      near,
      col: ageTint(p.cat === 0 || p.isEnt ? COLOR[st.categories[p.cat]] || '#8fa3bf' : (COLOR[st.categories[p.cat]] || '#8fa3bf'), n, st, p.cat === 0 || p.isEnt),
      boost: st.hoverId === p.id && p.clickable ? 1.3 : 1,
      dim: p.dimmed ? 0.1 : 1, // 压暗=粒子几乎熄灭，聚光更戏剧化
      pul: p.fresh ? 1 + 0.1 * tri : 1, // 呼吸：半径涨、亮度落
      detail: ret.detail,
      gist: ret.gist,
      aff,
      emo,
      // 亮度跟着「要点留存」走：要点还在（gist 高）就不该全灭
      amul: (p.fresh ? 0.76 + 0.24 * (1 - tri) : 1) * (p.cat === 0 || p.isEnt ? 1 : 0.35 + 0.65 * ret.gist),
      seed: hashStr(p.id),
      tw: 0.84 + 0.16 * Math.sin(t * (0.0012 + ((hashStr(p.id) % 100) / 100) * 0.0026) + (hashStr(p.id) % 7)),
      imp: clamp01(n?.v ?? 0.5),
    };
  });

  // ── 第 1 遍：光晕与轨道。加性叠加——光点相遇会变亮，才有星云的「辉」 ──
  ctx.globalCompositeOperation = 'lighter';
  for (const v of view) {
    const { p, col, seed } = v;
    // 人是主角：比事实亮一档，球面上才一眼找得到
    const base = (0.34 + v.near * 0.56) * v.amul * v.boost * v.dim * v.tw * (p.cat === 0 ? 1.6 : 1);
    const R = p.r * v.pul;

    if (p.cat === 0) {
      // 人：外圈粒子环（亲密度越高越亮越密，情绪浓度补亮度），最亲的人带方向性光粒。
      // 2026-11-07：删掉残留的 SVG 正圆描边与四向芒线——盘面已经有了真三维的轨道环，
      // 再套一个屏幕空间的正圆就成了「雷达泡泡」，一立体一平面，互相打架。
      if (st.orbitMode) {
        const RN = 14;
        for (let i = 0; i < RN; i++) {
          const ang = (TAU / RN) * i + t * 0.00018 + seed;
          stamp(ctx, "#f2c9b8", p.sx + Math.cos(ang) * R * 2.3, p.sy + Math.sin(ang) * R * 2.3 * 0.96, 1.35, (0.16 + v.aff * 0.24 + v.emo * 0.22) * (0.7 + 0.3 * Math.sin(t * 0.003 + i)));
        }
        if (v.aff > 0.55) {
          for (let q = 0; q < 4; q++) {
            const ang2 = (Math.PI / 2) * q + t * 0.0004;
            for (let k2 = 1; k2 <= 3; k2++) {
              stamp(ctx, "#f2c9b8", p.sx + Math.cos(ang2) * (R * (1.15 + k2 * 0.24)), p.sy + Math.sin(ang2) * (R * (1.15 + k2 * 0.24)), 1.15 - k2 * 0.16, (0.2 + v.aff * 0.25) * (1 - k2 / 4));
            }
          }
        }
      }
      for (let i = 0; i < 22; i++) {
        const u = hash2(seed, i * 7);
        const g = hash2(seed, i * 7 + 1);
        const w = hash2(seed, i * 7 + 2);
        const ang = g * TAU + t * 0.00006 * (0.5 + w) * (i % 2 ? 1 : -1);
        const rad = R * (0.95 + 1.7 * Math.pow(u, 0.9));
        stamp(
          ctx,
          col,
          p.sx + Math.cos(ang) * rad,
          p.sy + Math.sin(ang) * rad * 0.92,
          (1.1 + 1.9 * (1 - u)) * (0.85 + v.near * 0.2),
          base * (0.12 + 0.2 * (1 - u)) * (p.cat === 0 ? 1.5 : 1),
        );
      }
    } else if (p.isEnt) {
      // 实体：纯粒子亮云（2026-11-03 主人要求「关系网纯粒子、不用其它形状」，四芒星退役）。
      // 种子驱动：核区密、外缘疏，读起来是一团更亮更金的粒子光，没有任何几何轨迹。
      if (st.orbitMode) {
        for (let q = 0; q < 4; q++) {
          const ang2 = (Math.PI / 2) * q - t * 0.0006;
          for (let k2 = 1; k2 <= 3; k2++) {
            stamp(ctx, "#ffd166", p.sx + Math.cos(ang2) * (R * (0.85 + k2 * 0.3)), p.sy + Math.sin(ang2) * (R * (0.85 + k2 * 0.3)), 1.05 - k2 * 0.12, (0.22 + 0.1 * Math.sin(t * 0.002 + seed)) * (1 - k2 / 4));
          }
        }
      }
      for (let i = 0; i < 18; i++) {
        const u = hash2(seed, i * 13);
        const g = hash2(seed, i * 13 + 1);
        const w = hash2(seed, i * 13 + 2);
        const ang = g * TAU + t * 0.00009 * (w - 0.5);
        const rad = R * (0.55 + 1.5 * Math.pow(u, 1.2));
        stamp(
          ctx,
          '#ffd166',
          p.sx + Math.cos(ang) * rad,
          p.sy + Math.sin(ang) * rad * 0.95,
          1.5 * (1 - u * 0.6),
          base * (0.2 + 0.3 * (1 - u)),
        );
      }
    } else {
      // 事实：碎光随重要度定数（8–20），亮度随重要度
      if (st.orbitMode && v.gist > 0.5) {
        // 清晰记忆（留存 ≥50%）亮起一圈留存粒子，沉睡的无环——状态一眼可读
        const GN = 10;
        for (let i = 0; i < GN; i++) {
          const ang = (TAU / GN) * i - t * 0.00022 + seed;
          stamp(ctx, "#4de8c2", p.sx + Math.cos(ang) * R * 1.9, p.sy + Math.sin(ang) * R * 1.9 * 0.96, 0.85, (0.07 + v.gist * 0.11) * (0.75 + 0.25 * Math.sin(t * 0.0028 + i)));
        }
      }
      const CNT = Math.max(4, Math.round((8 + v.imp * 12) * (0.35 + 0.65 * v.detail)));
      for (let i = 0; i < CNT; i++) {
        const u = hash2(seed, i * 11);
        const g = hash2(seed, i * 11 + 1);
        const w = hash2(seed, i * 11 + 2);
        const ang = g * TAU + t * 0.00011 * (w - 0.5);
        const rad = R * (0.8 + 1.6 * u);
        stamp(
          ctx,
          col,
          p.sx + Math.cos(ang) * rad,
          p.sy + Math.sin(ang) * rad * 0.95,
          0.9 + 1.5 * (1 - u),
          base * (0.13 + 0.22 * (1 - u)) * (0.7 + 0.3 * v.imp),
        );
      }
    }

    // 近七天新增 / 改动的记忆：一圈向外扩散的光环，球上唯一会「动」的信号
    if (p.fresh && !st.reduceMotion) {
      const ph = (((t % 2800) + 2800) % 2800) / 2800;
      ctx.strokeStyle = `rgba(255,236,208,${(0.34 * (1 - ph)).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, p.r + ph * 22, 0, TAU);
      ctx.stroke();
    }

    // ── 拖拽固定：金色闪粒（2026-11-03 改纯粒子：不再绕圆轨道公转。
    // 位置由节点种子固定、随时间明暗轻闪，只有「光」，没有「环」） ──
    if (st.pinnedSet.has(p.id)) {
      for (let i = 0; i < 5; i++) {
        const u = hash2(seed, 500 + i * 3);
        const g = hash2(seed, 500 + i * 3 + 1);
        const h3 = hash2(seed, 500 + i * 3 + 2);
        const tw = 0.5 + 0.5 * Math.sin(t * 0.004 + i * 1.9);
        const rad = (p.r + 4) * (0.6 + 0.9 * u);
        stamp(
          ctx,
          '#ffd166',
          p.sx + (g - 0.5) * rad * 2.6,
          p.sy + (h3 - 0.5) * rad * 2.3,
          1.1 + tw * 0.7,
          (0.3 + 0.35 * tw) * v.boost,
        );
      }
    }
  }
  // ── 第 2 遍：核。正常混合（不是加性）——叠在一起不累加，20 个人挤成一团也不会烧成白块 ──
  ctx.globalCompositeOperation = 'source-over';
  for (const v of view) {
    const { p, col } = v;
    const a = (0.34 + v.near * 0.56) * v.amul * v.boost * v.dim;
    if (p.cat === 0) {
      stamp(ctx, col, p.sx, p.sy, Math.min(13, p.r * v.pul * 0.95), a * 1.0, true); // 人的核（球面上要压得住一片网格）
      // 外圈一道细光环：人和「会发光的事实」一眼分得开
      stamp(ctx, col, p.sx, p.sy, p.r * v.pul * 2.0, a * 0.22);
      // 近晕：大小=亲密度，亮度补上情绪浓度（带情绪的人整体更亮）
      stamp(ctx, col, p.sx, p.sy, p.r * v.pul * (1.55 + 0.85 * v.aff), a * (0.26 + 0.16 * v.aff + 0.3 * v.emo));
    } else if (p.isEnt) {
      stamp(ctx, '#ffd166', p.sx, p.sy, 3.2, a * 0.8, true);
    } else {
      stamp(ctx, col, p.sx, p.sy, p.r * v.pul * 1.25, a * (0.78 + 0.14 * v.imp), true); // 事实的核（发光星型）
    }
  }

}

/**
 * 聚焦脉冲：点了谁，光就从谁身上一圈圈荡开去。
 * 只做「谁被选中了」这一个信号——邻域的压暗交给 dimIds，两层各管一件事。
 */
function drawFocusPulse(ctx: CanvasRenderingContext2D, st: SceneState, P: ProjNode[], t: number): void {
  if (!st.focusId) return;
  const p = P.find((x) => x.id === st.focusId);
  if (!p) return;
  const base = p.r + 6;
  for (let k = 0; k < 2; k++) {
    const ph = st.reduceMotion ? 0.35 : ((((t % 2400) + 2400) % 2400) / 2400 + k * 0.5) % 1;
    const r = base + ph * 46;
    ctx.strokeStyle = `rgba(255,236,208,${(0.5 * (1 - ph)).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,246,232,0.9)';
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 球心字幕：整颗球是她的记忆，球心应该是「此刻的她」。
 * 不做头像（球里一张脸会把人拉回个人主页），只给一句按心境浮出来的话 + 一道细线。
 */
function drawCoreMood(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  const v = Number(st.mood) || 0;
  const line = v >= 0.3 ? '今天偏暖' : v >= 0.08 ? '还算平静' : v > -0.08 ? '平静' : v > -0.3 ? '有点沉' : '不太好';
  const cx = GEO.W / 2;
  const cy = GEO.H / 2;
  // 有心像时字幕让到脚下，别糊在她身上
  const dy = st.avatar ? 52 : 20;
  const ph = st.reduceMotion ? 0.6 : 0.55 + 0.25 * Math.sin(t * 0.0006);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '11px "Microsoft YaHei", system-ui, sans-serif';
  const w = ctx.measureText(line).width;
  // 一道细线：像她随手划的一横，不是装饰框
  ctx.strokeStyle = `rgba(255,224,184,${(ph * 0.45).toFixed(3)})`;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 - 8, cy + dy);
  ctx.lineTo(cx + w / 2 + 8, cy + dy);
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(6,12,20,0.55)';
  ctx.strokeText(line, cx, cy + dy + 15);
  ctx.fillStyle = `rgba(255,232,196,${(ph * 0.95).toFixed(3)})`;
  ctx.fillText(line, cx, cy + dy + 15);
  ctx.restore();
}

/** 脑叶标签：跟随各扇区节点团质心，向外推 44px；空扇区不显示 */
function drawSectorLabels(ctx: CanvasRenderingContext2D, P: ProjNode[]): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  const acc = new Map<number, { x: number; y: number; n: number }>();
  for (const p of P) {
    if (p.cat < 1 || p.cat > SEC_NAMES.length) continue;
    const a = acc.get(p.cat) ?? { x: 0, y: 0, n: 0 };
    a.x += p.sx;
    a.y += p.sy;
    a.n++;
    acc.set(p.cat, a);
  }
  ctx.save();
  ctx.fillStyle = '#5f7f9d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '2px';
  ctx.font = '11px "Microsoft YaHei"';
  const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (const [cat, a] of acc) {
    const mx = a.x / a.n;
    const my = a.y / a.n;
    const dx = mx - GEO.W / 2;
    const dy = my - GEO.H / 2;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    // 标签沿「旋臂切向」外推，不再朝正外方向甩：弧形布局里径向会把标签甩到臂外的空处。
    // 切向 = 角度随半径增大的方向（与 swirl 同向，屏幕 y 向下 → (-uy, ux)）。
    const tx = -uy;
    const ty = ux;
    const lx = Math.max(40, Math.min(GEO.W - 40, mx + ux * 16 + tx * 40));
    const ly = Math.max(16, Math.min(GEO.H - 16, my + uy * 16 + ty * 40));
    const label = SECT_LBL[SEC_NAMES[cat - 1]] || SEC_NAMES[cat - 1];
    const w = ctx.measureText(label).width + 8;
    // 扇区之间也要互相避让：原来只把框交给后面的名字去躲，两个扇区自己会叠在一起。
    // 策略是沿切向左右挪（0 → ±30 → ±62），都撞就整条丢掉——宁可少一个标签，不要叠字。
    let spot: { x: number; y: number; b: LabelBox } | null = null;
    for (const shift of [0, 30, -30, 62, -62]) {
      const cx = lx + tx * shift;
      const cy = ly + ty * shift;
      if (cx < 40 || cx > GEO.W - 40 || cy < 16 || cy > GEO.H - 16) continue;
      const b = { x1: cx - w / 2, y1: cy - 12, x2: cx + w / 2, y2: cy + 3 };
      if (boxes.some((o) => !(b.x2 < o.x1 - 4 || b.x1 > o.x2 + 4 || b.y2 < o.y1 - 4 || b.y1 > o.y2 + 4))) continue;
      spot = { x: cx, y: cy, b };
      break;
    }
    if (!spot) continue;
    // 星云底噪很花，加一层深色描边才读得出来（名字标签早就有，扇区标签漏了）
    ctx.strokeStyle = '#07131f';
    ctx.lineWidth = 3;
    ctx.strokeText(label, spot.x, spot.y);
    ctx.fillText(label, spot.x, spot.y);
    boxes.push(spot.b);
  }
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '0px';
  ctx.restore();
  return boxes;
}

/**
 * 标签（2026-11-02 用户反馈「记忆少所以显得单薄」后的补强）：
 *   人 → 全标名字；事实 → 标 top-N 的日期（参考图就是「每条事实挂一行小字」，密度靠这个撑）；
 *   放不下就跳过——先按重要度排，贪心避让，绝不叠字。全部确定性，不影响命中检测。
 */
interface LabelBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const hitBox = (a: LabelBox, b: LabelBox, pad = 3) => !(a.x2 < b.x1 - pad || a.x1 > b.x2 + pad || a.y2 < b.y1 - pad || a.y1 > b.y2 + pad);

function drawLabels(ctx: CanvasRenderingContext2D, st: SceneState, P: ProjNode[], use3d: boolean, seed: LabelBox[] = []): void {
  const world = new Map(st.nodes.map((n: any) => [n.id, n]));
  const zOf = new Map(st.nodes.map((n: any) => [n.id, n.z ?? 0]));
  const nearOfId = (id: string) => (use3d ? clamp01(1 - ((zOf.get(id) ?? 0) + 300) / 600) : 1);
  const placed: LabelBox[] = seed.slice(); // 扇区标签先占位

  // 人：只标「周围有空位」的那些。中心 20 个人挤在 100px 内，谁都标 = 谁都看不清
  const minGap = (p: ProjNode) => {
    let m = Infinity;
    for (const q of P) {
      if (q.id === p.id) continue;
      const d = Math.hypot(q.sx - p.sx, q.sy - p.sy);
      if (d < m) m = d;
    }
    return m;
  };
  // 只给「记得多 + 好感高」的人挂名字：10 个人挤在 96px 核心盘里，全标必然叠字。
  // 其余节点仍可悬停看到 tooltip，不算丢信息。
  const scoreOf = (p: ProjNode) => {
    const n: any = world.get(p.id);
    return (Number(n?.v) || 0) + Math.max(0, Number(n?.raw?.affinity) || 0) / 10;
  };
  // 2026-11-06 用户「为啥显示的人就一个」：人物名字全部标注（星轨上人沿环分布，空间够）
  // 球面比盘面更挤：只给记得最多的 6 个人挂名字，其余靠 hover
  const persons = P.filter((p) => p.cat === 0)
    .sort((a, b) => scoreOf(b) - scoreOf(a))
    .slice(0, st.orbitMode ? 6 : 99);
  // 星球模式：事实不挂标签（球面上一挤就糊），只留人和实体
  const facts = (st.orbitMode ? [] : P.filter((p) => p.cat > 0 && !p.isEnt))
    .sort((a, b) => ((world.get(b.id) as any)?.v ?? 0) - ((world.get(a.id) as any)?.v ?? 0))
    .slice(0, 20);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';

  // 人：全标（记得最多的先占位）
  for (const p of persons) {
    const n: any = world.get(p.id);
    const near = nearOfId(p.id);
    const rawNm = String(n?.name ?? '').replace(/\s+/g, ' ').trim();
    // 中文 8 字够用，英文/数字名（Brunhild、wxid）8 个字符就断成 "Brunhild…" 了
    const lim = /^[\x00-\x7F]+$/.test(rawNm) ? 14 : 8;
    const nm = rawNm.length > lim ? `${rawNm.slice(0, lim)}…` : rawNm;
    if (!nm) continue;
    // 人也要看留存：很久没互动的名字没必要抢位置（人节点 gist 恒 1，这里只挡 raw 有 at 的情况）
    const at0 = n?.raw?.at;
    if (at0 && retentionOf(n?.raw?.k ?? '人', at0, st.simNow ?? st.now).gist < 0.15) continue;
    // 盘面上人挤在中心，26px 内必叠；球面上人散在赤道带，交给下面的方框避让就够了
    if (!st.orbitMode && minGap(p) < 26) continue;
    const size = 10.5 + near * 1.6;
    ctx.font = `${size.toFixed(1)}px "Microsoft YaHei"`;
    const w = ctx.measureText(nm).width;
    const ly = p.sy - p.r - 7;
    const box = { x1: p.sx - w / 2, y1: ly - size, x2: p.sx + w / 2, y2: ly + 3 };
    if (placed.some((b) => hitBox(b, box))) continue;
    placed.push(box);
    ctx.globalAlpha = (0.18 + near * 0.82) * (p.dimmed ? 0.25 : 1);
    ctx.strokeStyle = '#07131f';
    ctx.lineWidth = 3.2;
    ctx.strokeText(nm, p.sx, ly);
    ctx.fillStyle = '#cfe4f5';
    ctx.fillText(nm, p.sx, ly);
  }

  // 事实：日期小字（10-26 这种），暗一档，放不下就丢
  ctx.font = '9.5px "Microsoft YaHei"';
  for (const p of facts) {
    const n: any = world.get(p.id);
    const at = n?.raw?.at;
    let txt = '';
    if (at) {
      const d2 = new Date(at);
      txt = `${String(d2.getMonth() + 1).padStart(2, '0')}-${String(d2.getDate()).padStart(2, '0')}`;
    }
    if (!txt) continue;
    // 要点留存 <0.12 的已「沉睡」：不再挂日期，避免给模糊记忆配精确时间
    const kindName = st.categories[p.cat] ?? '';
    if (retentionOf(n?.raw?.k ?? kindName, n?.raw?.at, st.simNow ?? st.now).gist < 0.15) continue;
    const w = ctx.measureText(txt).width;
    const ly = p.sy - p.r - 4;
    const box = { x1: p.sx - w / 2, y1: ly - 8, x2: p.sx + w / 2, y2: ly + 2 };
    if (placed.some((b) => hitBox(b, box))) continue;
    placed.push(box);
    ctx.globalAlpha = (p.dimmed ? 0.12 : 0.5) * (0.5 + nearOfId(p.id) * 0.5);
    ctx.strokeStyle = '#060c16';
    ctx.lineWidth = 2.4;
    ctx.strokeText(txt, p.sx, ly);
    ctx.fillStyle = '#8fb0cf';
    ctx.fillText(txt, p.sx, ly);
  }
  ctx.restore();
}


/* ============ 特效层（2026-11-06「真正带特效的星图」）：全部是 (t, hash) 纯函数，reduceMotion 自动静态 ============ */

/** 银河核心辉光：14s 周期呼吸，像整个星系在吐纳 */
function drawCorePulse(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  if (st.reduceMotion) return;
  const cx = GEO.W / 2;
  const cy = GEO.H / 2;
  const ph = (((t % 14000) + 14000) % 14000) / 14000;
  const k = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
  const R = st.orbitMode ? 96 + k * 40 : 120 + k * 46;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, `rgba(242, 201, 184, ${(0.10 + k * 0.08).toFixed(3)})`);
  g.addColorStop(0.45, `rgba(201, 226, 255, ${(0.05 + k * 0.05).toFixed(3)})`);
  g.addColorStop(1, 'rgba(143,192,245,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  if (st.orbitMode) {
    // 恒星射线：12 根缓旋光芒
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 12; i++) {
      const ang = (TAU / 12) * i + t * 0.00008;
      const r1 = 26 + k * 6;
      const r2 = r1 + 30 + 14 * Math.sin(t * 0.001 + i);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 * 0.62);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2 * 0.62);
      ctx.stroke();
    }
  }
}

/** 流星：9s 一班两颗错峰；渐变轨迹 + 双点拖尾 */
function drawMeteors(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  if (st.reduceMotion) return;
  const LIFE = 1100;
  const PERIOD = 9000;
  for (let k = 0; k < 2; k++) {
    const spawn = Math.floor(t / PERIOD) * PERIOD + k * (PERIOD / 2);
    const u = ((((t - spawn) % PERIOD) + PERIOD) % PERIOD) / LIFE;
    if (u > 1) continue;
    const seed = Math.floor(spawn / PERIOD) * 31 + k * 7;
    const sx = GEO.W * (0.08 + hash2(seed, 1) * 0.6);
    const sy = GEO.H * (0.04 + hash2(seed, 2) * 0.35);
    const ang = Math.PI * (0.62 + hash2(seed, 3) * 0.3);
    const speed = ((0.5 + hash2(seed, 4) * 0.5) * GEO.W * 0.28) / LIFE;
    const fade = Math.sin(u * Math.PI);
    const headX = sx + Math.cos(ang) * speed * (t - spawn);
    const headY = sy + Math.sin(ang) * speed * (t - spawn);
    const tail = 150 * (0.7 + hash2(seed, 5) * 0.5);
    const tx = headX - Math.cos(ang) * tail;
    const ty = headY - Math.sin(ang) * tail;
    const g = ctx.createLinearGradient(tx, ty, headX, headY);
    g.addColorStop(0, 'rgba(143,192,245,0)');
    g.addColorStop(0.7, `rgba(201,226,255,${(0.36 * fade).toFixed(3)})`);
    g.addColorStop(1, `rgba(255,255,255,${(0.9 * fade).toFixed(3)})`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(headX, headY);
    ctx.stroke();
    stamp(ctx, "#c9e2ff", headX, headY, 2.2, 0.9 * fade);
    stamp(ctx, "#4de8c2", headX - Math.cos(ang) * 14, headY - Math.sin(ang) * 14, 1.4, 0.5 * fade);
  }
}

/** 超新星：13s 一颗随机记忆星爆发（四芒闪光 + 扩散环） */
function drawFlare(ctx: CanvasRenderingContext2D, st: SceneState, P: ProjNode[], t: number): void {
  if (st.reduceMotion || !P.length) return;
  const PERIOD = 13000;
  const LIFE = 900;
  const q = Math.floor(t / PERIOD);
  const u = ((t - q * PERIOD) % PERIOD) / LIFE;
  if (u > 1) return;
  const idx = Math.floor(hash2(q, 99) * P.length) % P.length;
  const p = P[idx];
  if (!p || p.dimmed) return;
  const fade = Math.sin(u * Math.PI);
  const R = p.r + 8 + u * 26;
  ctx.strokeStyle = `rgba(255, 224, 178, ${(0.55 * fade).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const ang = (Math.PI / 2) * i + u * 0.5;
    ctx.beginPath();
    ctx.moveTo(p.sx + Math.cos(ang) * (p.r + 3), p.sy + Math.sin(ang) * (p.r + 3));
    ctx.lineTo(p.sx + Math.cos(ang) * (p.r + 3 + (1 - u) * 26), p.sy + Math.sin(ang) * (p.r + 3 + (1 - u) * 26));
    ctx.stroke();
  }
  ctx.strokeStyle = `rgba(201, 226, 255, ${(0.4 * fade).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, R, 0, TAU);
  ctx.stroke();
  stamp(ctx, "#ffe0b2", p.sx, p.sy, p.r * (1 + fade), 0.5 * fade);
}

/** 科技网格：银河核心为圆心的极坐标刻度（淡到只剩质感） */
function drawTechGrid(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  const cx = GEO.W / 2;
  const cy = GEO.H / 2;
  ctx.strokeStyle = 'rgba(120, 150, 200, 0.05)';
  ctx.lineWidth = 1;
  for (let r = 70; r <= 310; r += 80) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(120, 150, 200, 0.04)';
  for (let i = 0; i < 12; i++) {
    const ang = (TAU / 12) * i;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 70 * 0.62);
    ctx.lineTo(cx + Math.cos(ang) * 310, cy + Math.sin(ang) * 310 * 0.62);
    ctx.stroke();
  }
}

/** 扫描线：一条淡光带 7s 自上而下扫一遍 */
function drawScanline(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  if (st.reduceMotion) return;
  const PERIOD = 7000;
  const y = ((((t % PERIOD) + PERIOD) % PERIOD) / PERIOD) * (GEO.H + 160) - 80;
  const g = ctx.createLinearGradient(0, y - 70, 0, y + 70);
  g.addColorStop(0, 'rgba(77,232,194,0)');
  g.addColorStop(0.85, 'rgba(77,232,194,0.05)');
  g.addColorStop(1, 'rgba(77,232,194,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 70, GEO.W, 140);
}

/* ---- 星轨模式：环 = 扇区，节点坐在环上 ---- */
const ORBIT_BANDS = [
  { a: 118, label: '关系', hex: '#f2c9b8' },
  { a: 178, label: '话题', hex: '#ffd166' },
  { a: 240, label: '重要', hex: '#4de8c2' },
  { a: 292, label: '记忆', hex: '#8fc0f5' },
  { a: 336, label: '沉淀', hex: '#8fc0f5' },
];

/** 投影深度 → 近端系数：z<0 离镜头近。近端≈1、远端≈0（±244 的盘面刚好铺满 0..1） */
const nearByZ = (z: number) => clamp01(0.5 - z / 520);

/**
 * 星轨：五条**真三维**的环 + 盘辐 + 盘心光柱。
 *
 * 2026-11-07「立体一点」：以前环是屏幕空间的椭圆、节点走另一套投影，两张皮；
 * 现在环从世界坐标采样后投影（和节点同一套相机），并且**逐段按深度改明暗和粗细**——
 * 远段几乎断掉、近段又亮又粗，一条环线因此有了前后，整张盘才读得出是躺着的而不是画的。
 * 另外加了 12 条盘辐和一根盘心光柱：只有同心椭圆永远像一张纸。
 */
function drawOrbitRings(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  const cx = GEO.W / 2;
  const cy = GEO.H / 2;
  const sx = st.spreadX || 1;
  const cam = st.cam;
  ctx.globalAlpha = 1;

  // ① 盘心光柱：核心不只是个亮点，是一根立在盘上的光轴（有高度，盘面才立得住）
  {
    const k = st.reduceMotion ? 0.5 : 0.5 - 0.5 * Math.cos(((((t % 14000) + 14000) % 14000) / 14000) * TAU);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.15, 1); // 把圆压成竖条
    const beam = ctx.createRadialGradient(0, 0, 0, 0, 0, 250);
    beam.addColorStop(0, `rgba(255,238,214,${(0.15 + k * 0.07).toFixed(3)})`);
    beam.addColorStop(0.42, `rgba(196,220,255,${(0.07 + k * 0.03).toFixed(3)})`);
    beam.addColorStop(1, 'rgba(143,192,245,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(-250, -250, 500, 500);
    ctx.restore();
  }

  // ② 盘辐：12 条从核到外缘的光丝。只有同心环永远像一张纸，加了辐条才读成「躺着的面」。
  // 用细描边而不是粒子：粒子在这个亮度下会糊进星云里，完全看不见（白花 180 次盖章）。
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * TAU + 0.11;
    const p0 = project(orbitPoint(120, ang, sx), cam, true);
    const p1 = project(orbitPoint(352, ang, sx), cam, true);
    const near = nearByZ((p0.z + p1.z) / 2);
    ctx.strokeStyle = `rgba(127,168,232,${(0.028 + near * 0.05).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }

  // ③ 环体：逐段投影 + 逐段明暗
  const SEG = 64;
  for (let bi = 0; bi < ORBIT_BANDS.length; bi++) {
    const b = ORBIT_BANDS[bi];
    const breathe = 0.72 + 0.28 * Math.sin(t * 0.0008 + b.a);
    const fade = 1 - bi * 0.11; // 外圈更淡：大气透视
    const [r, g, bl] = hexRgb(b.hex);
    let prev = project(orbitPoint(b.a, 0, sx), cam, true);
    ctx.globalAlpha = 1;
    for (let i = 1; i <= SEG; i++) {
      const p = project(orbitPoint(b.a, (i / SEG) * TAU, sx), cam, true);
      const near = nearByZ((prev.z + p.z) / 2);
      // 远端几乎断掉、近端又亮又粗——一条环线因此有了前后
      ctx.strokeStyle = `rgba(${r},${g},${bl},${((0.055 + 0.5 * Math.pow(near, 1.5)) * breathe * fade).toFixed(3)})`;
      ctx.lineWidth = 0.9 + 1.8 * near;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      // 近端叠一层柔光（只在中前段，整圈都亮就又不分了）
      if (near > 0.58) {
        const gl = (near - 0.58) / 0.42;
        ctx.strokeStyle = `rgba(${r},${g},${bl},${(0.1 * gl * breathe * fade).toFixed(3)})`;
        ctx.lineWidth = 3.4 + 4.2 * gl;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      prev = p;
    }

    // 流动粒子：内环快、外环慢，记忆沿轨道流转（亮度同样吃深度）
    if (!st.reduceMotion) {
      const n = 16;
      const speed = 0.00022 * (400 / b.a);
      for (let i = 0; i < n; i++) {
        const u = ((i / n + t * speed) % 1 + 1) % 1;
        const p = project(orbitPoint(b.a, u * TAU, sx), cam, true);
        const near = nearByZ(p.z);
        stamp(ctx, b.hex, p.x, p.y, 1.15 + 1.35 * near, (0.16 + 0.5 * near) * breathe);
      }
      // 领头彗星：亮头 + 4 颗渐隐尾珠
      const cu = ((t * speed * 1.6) % 1 + 1) % 1;
      const ca = cu * TAU;
      const hp = project(orbitPoint(b.a, ca, sx), cam, true);
      const hn = nearByZ(hp.z);
      stamp(ctx, '#ffffff', hp.x, hp.y, 2.1 + 1.5 * hn, (0.3 + 0.55 * hn) * breathe);
      for (let k2 = 1; k2 <= 4; k2++) {
        const tp = project(orbitPoint(b.a, ca - 0.032 * k2, sx), cam, true);
        stamp(ctx, b.hex, tp.x, tp.y, 1.9 - k2 * 0.26, (0.55 - k2 * 0.1) * (0.25 + hn * 0.75));
      }
    }

    // 环名：贴在环上（跟着投影走），远端自动变淡
    const lp = project(orbitPoint(b.a, 0.34, sx), cam, true);
    const ln = nearByZ(lp.z);
    const ly = lp.y + Math.sin(t * 0.0011 + b.a) * 2;
    ctx.font = '11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(6,12,22,.9)';
    ctx.lineWidth = 2.6;
    ctx.strokeText(b.label, lp.x + 7, ly);
    ctx.fillStyle = `rgba(${r},${g},${bl},${(0.32 + 0.52 * ln).toFixed(2)})`;
    ctx.fillText(b.label, lp.x + 7, ly);
  }
}

/**
 * 立柱与落点：抬起来的星脚下都有一根很淡的光柱，人再多一小片投影。
 * 这是整张图最直接的高度读数——没有它，所有的星都只是「画在盘上」。
 * 高度越大柱越亮：浮得高的星在盘上投得更明显，盘面才有「厚度」。
 */
function drawOrbitStems(ctx: CanvasRenderingContext2D, st: SceneState, P: ProjNode[]): void {
  if (!st.orbitMode) return;
  const world = new Map(st.nodes.map((n: any) => [n.id, n]));
  ctx.globalAlpha = 1;
  for (const p of P) {
    const n: any = world.get(p.id);
    if (!n || !(n.y < -0.5)) continue; // 只有抬起来的才画
    const base = project({ x: n.x, y: 0, z: n.z }, st.cam, st.use3d);
    const col = COLOR[st.categories[p.cat]] || '#8fa3bf';
    const fade = p.dimmed ? 0.2 : 1;
    // 光柱不用描边（1px 直线像冰锥），改成几粒向下渐隐的光：读起来是「光落下来」，不是针
    for (let k = 0; k < 7; k++) {
      const u = k / 6; // 0 = 盘面，1 = 星
      const x = base.x + (p.sx - base.x) * u;
      const y = base.y + (p.sy - base.y) * u;
      stamp(ctx, col, x, y, 1.5 - u * 0.7, (0.3 * (1 - u) + 0.03) * fade);
    }
    // 落点：一小片压扁的光斑（人给大一点，实体小一点）
    stamp(ctx, col, base.x, base.y, p.cat === 0 ? p.r * 0.8 : 3.2, (p.cat === 0 ? 0.24 : 0.3) * fade);
  }
}

/** hover 目标指示：四角粒子括号 + 粒子弧 + 数据读出（名字 · 类别） */
function drawHoverHalo(ctx: CanvasRenderingContext2D, st: SceneState, P: ProjNode[], t: number): void {
  if (!st.hoverId || st.reduceMotion) return;
  const p = P.find((x) => x.id === st.hoverId);
  if (!p) return;
  const n: any = st.nodes.find((x) => x.id === st.hoverId);
  const R = p.r + 13;
  for (let q = 0; q < 4; q++) {
    const sxn = q % 2 ? 1 : -1;
    const syn = q < 2 ? -1 : 1;
    for (let k2 = 0; k2 < 4; k2++) {
      const t2 = k2 / 4;
      stamp(ctx, "#4de8c2", p.sx + sxn * R * (1 - t2 * 0.55), p.sy + syn * R, 1.5 - k2 * 0.22, 0.5 - k2 * 0.08);
      stamp(ctx, "#4de8c2", p.sx + sxn * R, p.sy + syn * R * (1 - t2 * 0.55), 1.5 - k2 * 0.22, 0.5 - k2 * 0.08);
    }
  }
  const ph = (((t % 3000) + 3000) % 3000) / 3000;
  for (let i = 0; i < 10; i++) {
    const ang = ph * TAU + (i / 10) * TAU * 0.62;
    stamp(ctx, "#c9e2ff", p.sx + Math.cos(ang) * (R + 5), p.sy + Math.sin(ang) * (R + 5), 1.1, 0.4);
  }
  const label = String(n?.name || st.hoverId).slice(0, 12);
  const cat = st.categories[p.cat] || '';
  ctx.font = '11px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.strokeStyle = '#060c16';
  ctx.lineWidth = 2.4;
  const tx = p.sx + R + 10;
  const ty = p.sy - R;
  ctx.strokeText(`${label} · ${cat}`, tx, ty);
  ctx.fillStyle = '#9ff3e2';
  ctx.fillText(`${label} · ${cat}`, tx, ty);
  ctx.textAlign = 'start';
}


/** 球面上的真实关联：两点之间走大圆，按深度决定明暗 */
function drawSphereLinks(ctx: CanvasRenderingContext2D, st: SceneState, t: number): void {
  if (!st.links || !st.links.length) return;
  const byId = new Map<string, any>();
  for (const n of st.nodes as any[]) byId.set(n.id, n);
  const norm = (v: any) => {
    const L = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / L, y: v.y / L, z: v.z / L };
  };
  const lerpS = (a: any, b: any, u: number) => {
    const d = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
    const om = Math.acos(d);
    if (om < 1e-4) return a;
    const s = Math.sin(om);
    const w0 = Math.sin((1 - u) * om) / s;
    const w1 = Math.sin(u * om) / s;
    return { x: a.x * w0 + b.x * w1, y: a.y * w0 + b.y * w1, z: a.z * w0 + b.z * w1 };
  };
  const breathe = st.reduceMotion ? 1 : 0.86 + 0.14 * Math.sin(t * 0.0011);
  for (const l of st.links as any[]) {
    const A = byId.get(l.source);
    const B = byId.get(l.target);
    if (!A || !B) continue;
    const a = norm(A);
    const b = norm(B);
    const R = (Math.hypot(A.x, A.y, A.z) + Math.hypot(B.x, B.y, B.z)) / 2;
    const steps = 26;
    let px = 0;
    let py = 0;
    let zsum = 0;
    const pts: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const v = lerpS(a, b, i / steps);
      const p = project({ x: v.x * R, y: v.y * R, z: v.z * R }, st.cam, true);
      pts.push(p);
      zsum += p.z;
    }
    const zAvg = zsum / (steps + 1);
    if (zAvg < -0.15) continue; // 全在背面就不画
    const near = Math.max(0, Math.min(1, 0.5 - zAvg / (R * 2.4)));
    const isTopic = l.kind === 'topic';
    const isChain = l.kind === 'chain';
    const col = isChain ? '255,217,160' : isTopic ? '120,236,224' : '196,226,244';
    const base = isChain ? 0.5 : isTopic ? 0.34 : 0.14;
    const lit = !st.dimIds || (st.dimIds.has(l.source) && st.dimIds.has(l.target));
    const alpha = base * breathe * (0.25 + near * 0.85) * (lit ? 1 : 0.16);
    const width = (isChain ? 1.0 : isTopic ? 0.9 : 0.5) + near * 0.5;
    ctx.strokeStyle = `rgba(${col},${alpha.toFixed(3)})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
      px = p.x;
      py = p.y;
    }
    ctx.stroke();
    // 星座边加一颗沿线游动的光点，读起来是「这条线上有事发生」
    if (isChain && !st.reduceMotion) {
      const u = ((t * 0.00016) % 1 + 1) % 1;
      const v = lerpS(a, b, u);
      const p = project({ x: v.x * R, y: v.y * R, z: v.z * R }, st.cam, true);
      ctx.fillStyle = `rgba(255,232,190,${(0.5 * (0.4 + near)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** 场景主绘制。坐标系：调用方已 setTransform 到 viewBox 坐标（0 0 GW GH）。 */
export function drawScene(ctx: CanvasRenderingContext2D, st: SceneState, P: ProjNode[]): void {
  const use3d = st.use3d;
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  // 静态帧：reduced-motion 下所有相位归零，一帧即终态（门禁确定性靠这条）
  const t = st.reduceMotion ? 0 : st.now;

  // 全场漂浮：每个记忆带着自己的相位缓缓漂移（星图「活着」的底层动效）。
  // 连线 / 标签 / 特效全部跟随漂移后的位置；点击热区半径 ≥9px，漂移 ±2.4px 不影响命中。
  // 全场漂浮：P 由调用方每帧 projectNodes 新建，这里原位漂移零分配
  if (!st.reduceMotion) {
    for (const p of P) {
      const ph = hashStr(p.id);
      p.sx += Math.sin(t * 0.00045 + ph * 9) * 2.4;
      p.sy += Math.cos(t * 0.00038 + ph * 5) * 2.0;
    }
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; // 加性叠加：光点相遇变亮，才像星云不像贴纸
  if (st.orbitMode) {
    // 星球模式：球面网就是关系本身，不再叠盘面的环、光柱、穿球心的连线
    drawStardust(ctx, st, t);
    drawGlobe(ctx, { cam: st.cam, radius: st.globeR ?? 170, reduceMotion: st.reduceMotion, now: t });
    // 球心的她：不做成一张贴图，做成一颗「地核」——小球的明暗 + 暖光外溢
    if (st.avatar) {
      const cx0 = GEO.W / 2;
      const cy0 = GEO.H / 2 - 8;
      const D = 62;
      const R0 = D / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      // ① 球体：只取脸那一段铺满，圆裁剪
      ctx.beginPath();
      ctx.arc(cx0, cy0, R0, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.96;
      const im: any = st.avatar;
      const iw = im.naturalWidth || im.width || 420;
      const ih = im.naturalHeight || im.height || 420;
      const side = Math.min(iw, ih) * 0.62;
      ctx.drawImage(im, (iw - side) / 2, ih * 0.30, side, side, cx0 - R0, cy0 - R0, D, D);
      // ② 球面明暗：左上受光、右下入暗，圆才读成球
      const sg = ctx.createRadialGradient(cx0 - R0 * 0.35, cy0 - R0 * 0.4, R0 * 0.1, cx0, cy0, R0 * 1.05);
      sg.addColorStop(0, 'rgba(255,250,240,0.34)');
      sg.addColorStop(0.42, 'rgba(255,255,255,0)');
      sg.addColorStop(0.78, 'rgba(4,8,14,0.42)');
      sg.addColorStop(1, 'rgba(2,5,10,0.78)');
      ctx.fillStyle = sg;
      ctx.fillRect(cx0 - D, cy0 - D, D * 2, D * 2);
      ctx.restore();
      // ③ 地核的光：外溢的暖辉 + 一圈细环（这才是「核心」的读法）
      const halo = ctx.createRadialGradient(cx0, cy0, R0 * 0.8, cx0, cy0, R0 * 3.4);
      halo.addColorStop(0, 'rgba(255,224,184,0.30)');
      halo.addColorStop(0.35, 'rgba(255,224,184,0.12)');
      halo.addColorStop(1, 'rgba(255,224,184,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx0, cy0, R0 * 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,236,208,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx0, cy0, R0 + 1.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawCoreMood(ctx, st, t);
    drawSphereLinks(ctx, st, t);
    drawMeteors(ctx, st, t);
  } else {
    drawCorePulse(ctx, st, t);
    drawTechGrid(ctx, st, t);
    drawNeuralContours(ctx, st, t);
    drawStardust(ctx, st, t);
    drawMeteors(ctx, st, t);
    const flows = buildFlows(st, P);
    drawEdgeStreams(ctx, st, flows, t);
    drawSynapsePulses(ctx, st, flows, t);
  }
  drawNodeClouds(ctx, st, P, t);
  drawFocusPulse(ctx, st, P, t);
  drawFlare(ctx, st, P, t);
  drawHoverHalo(ctx, st, P, t);
  ctx.restore();

  // 文字是唯一的非粒子元素（纯粒子渲染不出可读中文）
  const sectorBoxes = st.orbitMode ? [] : drawSectorLabels(ctx, P);
  drawLabels(ctx, st, P, use3d, sectorBoxes);

  if (t0 && typeof globalThis !== 'undefined') (globalThis as any).__STAR_DRAW_MS = performance.now() - t0;
}

/**
 * minimap：右下角小地图。
 * 画的是「zoom=1、无平移」的基准画面（视口框才有意义），同一相机角度。
 * 视口框 = viewRect(cam)（基准画面里当前看得见的范围）。
 */
export function drawMini(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: SceneState,
): void {
  ctx.clearRect(0, 0, w, h);
  const s = Math.min(w / GEO.W, h / GEO.H);
  const ox = (w - GEO.W * s) / 2;
  const oy = (h - GEO.H * s) / 2;
  const baseCam: Cam = { ry: st.cam.ry, rx: st.cam.rx, zoom: 1, panX: 0, panY: 0 };
  const P = projectNodes({ ...st, cam: baseCam, dimIds: null, hoverId: '' });

  // 点画在 mini 像素空间(半径不随 s 缩):跟着 s 缩的话 3px 会变 0.7px,弱化态下直接隐形
  for (const p of P) {
    const col = COLOR[st.categories[p.cat]] || '#8fa3bf';
    ctx.globalAlpha = p.clickable ? 1 : 0.7;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(ox + p.sx * s, oy + p.sy * s, p.cat === 0 ? 2.8 : 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 视口框(基准画面坐标 → mini 像素)
  const r = viewRect(st.cam, st.use3d);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#8fd0ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + r.x * s, oy + r.y * s, r.w * s, r.h * s);
}
