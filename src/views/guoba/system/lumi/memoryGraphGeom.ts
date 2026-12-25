/**
 * 记忆星图的几何计算（纯函数，不碰 DOM）
 *
 * 从 MemoryTab.vue 里抽出来的原因很实在：视图里最难验的其实是这几个函数——
 * 角度变一点位置该不该跟着动、缩放会不会改变相对关系、刷新时哪些点该保留。
 * 它们和 Vue 无关，抽出来就能用 `node --experimental-strip-types` 直接测，
 * 不需要装 jest，也不需要浏览器。
 *
 *   node --experimental-strip-types memoryGraphGeom.spec.mjs
 */

export interface GNode {
  id: string;
  name: string;
  category: number;
  value: number;
  symbolSize: number;
  raw?: { peer: string; k: string; v: string; importance: number; pinned: boolean; at?: number };
  vit?: number;
}

export interface GLink {
  source: string;
  target: string;
  value: number;
  kind: 'owns' | 'topic' | 'chain';
}

export interface GGraph {
  nodes: GNode[];
  links: GLink[];
  categories: string[];
}

/** 摆好位置的节点：cat/size 是渲染用的派生值，x/y/z 是三维坐标 */
export interface Placed extends GNode {
  cat: number;
  size: number;
  v: number;
  x: number;
  y: number;
  z: number;
}

export interface Cam {
  ry: number;
  rx: number;
  /** 缩放倍数，1 = 初始视野 */
  zoom?: number;
  /** 平移（像素），缩放围绕画布中心 */
  panX?: number;
  panY?: number;
  /**
   * 相机距离（透视强度）。默认 GEO.CAM = 900（近距广角，前后差得凶）；
   * 星轨模式要的是「一张盘」而不是「隧道」，所以拉到 2600 做近正交——
   * 前后只差 ±10%，环还是那个环，但依然有近大远小。
   */
  dist?: number;
}

/** 画布与相机常数。改这里必须同时看 spec 里的断言。 */
export const COLOR: Record<string, string> = {
  '人': '#f6e3d0', // 荧的肤色／暖白：人 = 唯一暖色，冰蓝的球上一点人味
  '称呼': '#ffd166',
  '爱好': '#5ee7e0',
  '口味': '#ff9f7a',
  '其他': '#8fa3bf',
  '未完的事': '#a78bfa',
};

export const GEO = { W: 760, H: 430, CAM: 900, ZOOM: 1.12, SEED: 20261101 };

/** 人的点按"名下多少条"放大，事实按重要度放大；两者不能互相套用 */
export function nodeSize(n: { category: number; value?: number }): number {
  const v = n.value ?? 0.3;
  // 人的 value 现在是事实条数（2026-11-07 星图改版：星的大小=事实条数），
  // 动态范围拉开——记得多的人必须是明显更大的恒星，1 条和 6 条不能只差 3px
  return n.category === 0 ? 9 + Math.min(14, (v || 1) * 2.2) : 3.2 + v * 4.4;
}

/**
 * 三维力导向。同一份输入必须得到同一份坐标（测试靠这个判稳定性），
 * 所以随机数用固定种子，不用 Math.random。
 */
// 脑叶扇区：五类记忆各占一个 72° 扇区（人在中心）
const BRAIN_SECTORS = ['称呼', '爱好', '口味', '其他', '未完的事'];
const brainAngle = (k: string) => {
  const i = BRAIN_SECTORS.indexOf(k);
  return ((i < 0 ? BRAIN_SECTORS.length - 1 : i) / BRAIN_SECTORS.length) * Math.PI * 2 - Math.PI / 2;
};
/** 节点的脑叶目标位：角度=扇区（按 category，id 哈希做确定性抖动），半径=生命力（重要度×30 天半衰） */
function brainTarget(n: any, now: number) {
  const cat = n.category ?? 0;
  const k = BRAIN_SECTORS[Math.max(0, Math.min(BRAIN_SECTORS.length - 1, cat - 1))];
  const imp = Math.max(0.05, Math.min(1, Number(n.value) || 0.3));
  const ageDays = n.raw?.at ? Math.max(0, (now - n.raw.at) / 86400000) : 15;
  const vit = imp * Math.pow(0.5, ageDays / 30);
  const r = 78 + (1 - vit) * 128;
  // 旋臂：同一半径上的所有扇区整体扭转同样角度（扇区跨度不变），越往外扭得越多。
  // 系数按背景银河的螺旋定（GAL k=0.335 → 螺距角 ≈71°）：1.6 让外缘累计约 92°，
  // 既明显同向，又不至于把扇区卷到一起。
  const swirl = 1.6 * Math.max(0, (r - 78) / 128);
  const a = brainAngle(k) + swirl + (((n.id?.charCodeAt?.(0) ?? 7) % 23) / 23 - 0.5) * 0.5;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0 };
}

export function baseLayout(graph: GGraph, opts: Partial<typeof GEO> = {}): Placed[] {
  let seed = opts.SEED ?? GEO.SEED;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const now = opts.now ?? Date.now();

  const ns: Placed[] = (graph.nodes ?? []).map((n) => {
    const cat = n.category ?? 0;
    const imp = Math.max(0.05, Math.min(1, Number(n.value) || 0.3));
    const ageDays = n.raw?.at ? Math.max(0, (now - n.raw.at) / 86400000) : 15;
    const vit = imp * Math.pow(0.5, ageDays / 30);
    let x: number, y: number, z: number;
    if (cat === 0) {
      // 人节点：中心恒星（home 硬钉，弹簧斥力都拖不走）
      const t = rnd() * Math.PI * 2;
      const r = 10 + rnd() * 46;
      x = Math.cos(t) * r; y = Math.sin(t) * r; z = (rnd() * 2 - 1) * 14;
      (n as any)._home = { x, y, z };
    } else {
      const t = brainTarget(n, now);
      x = t.x + (rnd() * 2 - 1) * 10; y = t.y + (rnd() * 2 - 1) * 10; z = (rnd() * 2 - 1) * 20;
    }
    return {
      ...n,
      cat,
      v: n.value || 0.3,
      size: nodeSize(n),
      vit,
      x, y, z,
      vx: 0, vy: 0, vz: 0,
    } as Placed & { vx: number; vy: number; vz: number; vit: number };
  });

  const byId = new Map(ns.map((n) => [n.id, n]));
  const links = (graph.links ?? []).filter((l) => byId.has(l.source) && byId.has(l.target));

  for (let step = 0; step < 420; step++) {
    for (const n of ns as any[]) {
      n.vx = 0;
      n.vy = 0;
      n.vz = 0;
    }
    for (let i = 0; i < ns.length; i++) {
      for (let j = i + 1; j < ns.length; j++) {
        const a: any = ns[i];
        const b: any = ns[j];
        if ((a as any)._home && (b as any)._home) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const d2 = dx * dx + dy * dy + dz * dz || 0.01;
        const d = Math.sqrt(d2);
        const f = 9000 / d2;
        a.vx -= (dx / d) * f;
        a.vy -= (dy / d) * f;
        a.vz -= (dz / d) * f;
        b.vx += (dx / d) * f;
        b.vy += (dy / d) * f;
        b.vz += (dz / d) * f;
      }
    }
    for (const l of links) {
      const a: any = byId.get(l.source);
      const b: any = byId.get(l.target);
      if ((a as any)._home && (b as any)._home) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dy, dz) || 0.01;
      // owns 弹簧削弱：连线是视觉关系，就近聚合不再主导脑叶结构
      const f = (d - (l.kind === 'owns' ? 68 : 120)) * (l.kind === 'owns' ? 0 : 0.07);
      a.vx += (dx / d) * f;
      a.vy += (dy / d) * f;
      a.vz += (dz / d) * f;
      b.vx -= (dx / d) * f;
      b.vy -= (dy / d) * f;
      b.vz -= (dz / d) * f;
    }
    for (const n of ns as any[]) {
      // 人节点是中心恒星：每步硬钉回 home
      if ((n as any)._home) {
        n.x = (n as any)._home.x; n.y = (n as any)._home.y; n.z = (n as any)._home.z;
        continue;
      }
      // 每步往自己的脑叶收 15%：扇区结构贯穿整个松弛
      const t = brainTarget(n, now);
      n.x += (t.x - n.x) * 0.15;
      n.y += (t.y - n.y) * 0.15;
      n.z += (t.z - n.z) * 0.3;
    }
  }

  // 收尾：再拉 60%，清掉残余漂移；人钉回 home
  for (const n of ns as any[]) {
    if ((n as any)._home) {
      n.x = (n as any)._home.x; n.y = (n as any)._home.y; n.z = (n as any)._home.z;
      continue;
    }
    const t = brainTarget(n, now);
    n.x += (t.x - n.x) * 0.6;
    n.y += (t.y - n.y) * 0.6;
    n.z = t.z;
  }

  // D1 构图居中:锚点 = 人节点恒星团的加权质心(设计语义:人是中心恒星)——
  // 包围盒归一化只保证「不出画布」,团会挤一角;以人为锚,脑叶环绕,画面重心稳定。
  // 必须在归一化之前做:平移后再统一缩放,锚点仍精确落在原点(缩放围绕原点)。
  // 没有人节点的纯事实图退化为全体质心。
  {
    let wsum = 0, sx = 0, sy = 0, sz = 0;
    for (const n of ns) {
      const cat = (n as any).cat ?? n.category ?? 0;
      if (cat === 0) {
        const w = Math.max(0.2, (n as any).size ?? 1);
        wsum += w;
        sx += n.x * w;
        sy += n.y * w;
        sz += n.z * w;
      }
    }
    if (wsum === 0) {
      for (const n of ns) {
        const w = Math.max(0.2, (n as any).size ?? 1);
        wsum += w;
        sx += n.x * w;
        sy += n.y * w;
        sz += n.z * w;
      }
    }
    if (wsum > 0) {
      const cx = sx / wsum;
      const cy = sy / wsum;
      const cz = sz / wsum;
      for (const n of ns) {
        n.x -= cx;
        n.y -= cy;
        n.z -= cz;
      }
    }
  }

  // 归一化:整团缩进画面,避免贴边裁切
  let mx = 1;
  for (const n of ns) mx = Math.max(mx, Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
  const k = 176 / mx;
  for (const n of ns) {
    n.x *= k;
    n.y *= k;
    n.z *= k;
  }
  // 宽卡片适配（2026-11-02）：脑叶布局是圆形的，塞进 760x430 的宽画布会左右各空一大块，
  // 看着就「单薄」。星系盘本来就是扁的——沿 x 拉开、y 略压，构图撑满，也更像斜视的盘。
  for (const n of ns) {
    n.x *= 1.3;
    n.y *= 0.9;
  }

  // 人节点去重叠（2026-11-02）：人是 hard pin 在中心 10–56px 的，20 个人必然互相压成一团，
  // 渲染层怎么调都是糊的。这里做确定性的两两推开（无随机、顺序固定），再收进核心盘半径内。
  const people = ns.filter((n) => n.cat === 0);
  for (let it = 0; it < 48; it++) {
    for (let i = 0; i < people.length; i++) {
      for (let j = i + 1; j < people.length; j++) {
        const a = people[i];
        const b = people[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const minD = 26;
        if (d >= minD) continue;
        dx /= d;
        dy /= d;
        const push = (minD - d) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
    // 收边：核心盘半径上限，别把「中心」推散成一片
    for (const p of people) {
      const r = Math.hypot(p.x, p.y);
      const cap = 96;
      if (r > cap) {
        p.x *= cap / r;
        p.y *= cap / r;
      }
    }
  }
  return ns.map(({ ...n }: any) => n as Placed);
}

/**
 * 拖拽固定：把「屏幕上的位移」换算成「世界坐标的新位置」。
 *
 * 关键约束：节点必须贴着光标走——投影后位移要恰好等于 (dvx, dvy)。
 * 3D 做法：保持节点投影深度 z2 不变（k 就不变），沿相机平面平移
 * (x1 + dvx/k, y1 + dvy/k)，再用旋转矩阵的逆变换回世界坐标。
 * 2D 是它的退化情形（k = 1.55×zoom，没有旋转）。
 */
export function dragNodeWorld(
  n: { x: number; y: number; z: number },
  dvx: number,
  dvy: number,
  cam: Cam,
  use3d = true,
): { x: number; y: number; z: number } {
  if (!use3d) {
    const k = 1.55 * (cam.zoom ?? 1);
    return { x: n.x + dvx / k, y: n.y + dvy / k, z: n.z };
  }
  const cy = Math.cos(cam.ry);
  const sy = Math.sin(cam.ry);
  const cx = Math.cos(cam.rx);
  const sx = Math.sin(cam.rx);
  // 正向投影（与 project 一致）
  const x1 = n.x * cy - n.z * sy;
  const z1 = n.x * sy + n.z * cy;
  const y1 = n.y * cx - z1 * sx;
  const z2 = n.y * sx + z1 * cx;
  const D = cam.dist ?? GEO.CAM;
  const k = (D / (D + z2)) * GEO.ZOOM * (cam.zoom ?? 1);
  if (!Number.isFinite(k) || Math.abs(k) < 1e-6) return { x: n.x, y: n.y, z: n.z };
  const x1p = x1 + dvx / k;
  const y1p = y1 + dvy / k;
  // 逆 Rx：y = y1·cx + z2·sx；z1 = -y1·sx + z2·cx
  const z1p = -y1p * sx + z2 * cx;
  const yp = y1p * cx + z2 * sx;
  // 逆 Ry：x = x1·cy + z1·sy；z = -x1·sy + z1·cy
  const xp = x1p * cy + z1p * sy;
  const zp = -x1p * sy + z1p * cy;
  return { x: xp, y: yp, z: zp };
}

/** 拖拽固定表：节点 id → 相对「未钉布局」的世界偏移。 */
export type Pins = Record<string, [number, number, number]>;

/** 把固定偏移贴到布局结果上（build 之后、draw 之前调用）。 */
export function applyPins(nodes: Placed[], pins: Pins | null | undefined): void {
  if (!pins) return;
  for (const n of nodes as any[]) {
    const p = pins[n.id];
    if (!p) continue;
    n.x += p[0];
    n.y += p[1];
    n.z += p[2];
  }
}

/**
 * 当前视口在「zoom=1 基准画面」里占的矩形（minimap 画视口框用）。
 * 推导：x' = W/2 + (x0 − W/2)·zoom + panX（x0 是 zoom=1 时的画布坐标），
 * 令 x' ∈ [0, W] 解出 x0 的范围。y 向多一个 3D 投影的 -4 常量，同样解进去。
 */
export function viewRect(
  cam: Cam,
  use3d = true,
): { x: number; y: number; w: number; h: number } {
  const zoom = cam.zoom ?? 1;
  const panX = cam.panX ?? 0;
  const panY = cam.panY ?? 0;
  const oy = use3d ? 4 : 0; // 3D 投影的垂直常量偏移
  return {
    x: GEO.W / 2 - (panX + GEO.W / 2) / zoom,
    y: GEO.H / 2 - oy + (oy - GEO.H / 2 - panY) / zoom,
    w: GEO.W / zoom,
    h: GEO.H / zoom,
  };
}

/** 让基准画面上的点 (x0,y0) 落到视口正中所需的平移（minimap 点按/拖动跳转用）。 */
export function panToCenter(
  x0: number,
  y0: number,
  zoom: number,
  use3d = true,
): { panX: number; panY: number } {
  const oy = use3d ? 4 : 0;
  return {
    panX: -(x0 - GEO.W / 2) * zoom,
    panY: oy - (y0 - (GEO.H / 2 - oy)) * zoom,
  };
}

/**
 * 投影。use3d=false 走正投影（2D 阅读模式），只缩放不平移透视。
 * 缩放围绕画布中心，先乘 zoom 再乘透视系数——顺序反了会让远近关系失真。
 */
export function project(
  p: { x: number; y: number; z: number },
  cam: Cam,
  use3d = true,
  size: { W: number; H: number } = { W: GEO.W, H: GEO.H },
): { x: number; y: number; k: number; z: number } {
  const zoom = cam.zoom ?? 1;
  const panX = cam.panX ?? 0;
  const panY = cam.panY ?? 0;

  if (!use3d) {
    const k = 1.55 * zoom;
    return { x: size.W / 2 + p.x * k + panX, y: size.H / 2 + p.y * k + panY, k, z: 0 };
  }

  const cy = Math.cos(cam.ry);
  const sy = Math.sin(cam.ry);
  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;
  const cx = Math.cos(cam.rx);
  const sx = Math.sin(cam.rx);
  const y1 = p.y * cx - z1 * sx;
  const z2 = p.y * sx + z1 * cx;
  const D = cam.dist ?? GEO.CAM;
  const k = (D / (D + z2)) * GEO.ZOOM * zoom;
  return { x: size.W / 2 + x1 * k + panX, y: size.H / 2 + y1 * k - 4 + panY, k, z: z2 };
}

/**
 * 星轨平面上的一个点（世界坐标）。
 *
 * 环和节点必须共用这一份：以前环面直接在屏幕空间画成椭圆（y=sin*0.45, z=0），
 * 节点走的是另一套投影——相机一动，节点就从环上滑走，看着像两张图叠在一起。
 * 现在圆是真的躺在 XZ 平面上，y 是高度，谁抬起来谁有影子。
 *
 * r 是「希望它落在屏幕上的半径」（viewBox 单位）：project 在 z2=0 处的比例是
 * GEO.ZOOM，所以先除回去。
 */
export const ORBIT_R = 1 / GEO.ZOOM;
export function orbitPoint(r: number, a: number, spreadX = 1): { x: number; y: number; z: number } {
  const R = r * ORBIT_R;
  return { x: Math.cos(a) * R * spreadX, y: 0, z: Math.sin(a) * R };
}

/** 轨道环：XZ 平面上的一个圆，跟着相机一起转 */
export function ringPath(r: number, cam: Cam, size: { W: number; H: number } = { W: GEO.W, H: GEO.H }): string {
  let d = '';
  for (let i = 0; i <= 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const p = project({ x: Math.cos(t) * r, y: 0, z: Math.sin(t) * r }, cam, true, size);
    d += `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }
  return `${d}Z`;
}

/**
 * 内容指纹：只比事实本身（文案 + 重要度），比位置和大小。
 * 轮询靠它判断"要不要重画"——变了才画，没变就别动画布。
 */
export function signature(graph: GGraph): string {
  return (graph?.nodes ?? [])
    .map((n) => `${n.id}:${n.raw?.v ?? n.name}:${n.raw?.importance ?? n.value}`)
    .join('|');
}

/** 节点集合是否完全一致（决定要不要重排） */
export function sameShape(a: Array<{ id: string }>, b: Array<{ id: string }>): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a.map((x) => x.id));
  return b.every((x) => set.has(x.id));
}

/**
 * 同构更新：节点没增删时，只把新值贴到旧位置上。
 * 不重排是刻意的——每 10 秒力导向重跑一次，图会一直跳。
 */
export function applyValues(placed: Placed[], graph: GGraph): Placed[] {
  const byId = new Map(placed.map((n) => [n.id, n]));
  for (const n of graph?.nodes ?? []) {
    const cur = byId.get(n.id);
    if (!cur) continue;
    cur.name = n.name;
    cur.value = n.value ?? 0.3;
    cur.v = n.value ?? 0.3;
    cur.size = nodeSize(n);
    cur.raw = n.raw;
  }
  return placed;
}
