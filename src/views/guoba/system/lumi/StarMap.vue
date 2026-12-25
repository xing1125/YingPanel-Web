<!--
  星图场景组件：Canvas 2D 渲染 + 全部画布交互（拖拽/滚轮/点击/悬停/聚焦/搜索压暗/
  节点拖拽固定/minimap 视口跳转）。

  为什么是 Canvas 而不是 SVG（已批 B 方案）：旧实现每帧把整个场景序列化成 HTML
  字符串再重新解析建树，自转/拖拽时每秒 60 次全量解析；且 minimap 视口框没有平价画法。
  Canvas 每帧只是重放绘制指令，命中检测改为几何最近点（绘制/命中/探针共用同一份
  投影缓存 projectNodes——三方看到的是同一个场景，不会各说各话）。

  状态边界：
    - 接 graph / searchKw / mode / spin 四个 props（mode、spin 由父级持有，按钮在父级头部）
    - 发 hits（搜索命中数）与 edit（点事实节点开编辑器）两个事件
    - 暴露 applyData / clearFocus / setFocus / resetView 给父级调用
  坐标与绘制本体在 memoryGraphGeom.ts / starRender.ts，这里只做状态与接线。

  节点拖拽固定（pin）：拖节点 = 沿相机平面移动并固定；存的是相对「未钉布局」的
  世界偏移（localStorage mt-starpins），数据重排/刷新后仍然成立；双击解除。
  钉的是世界位置而不是屏幕位置——转相机时钉住节点跟整图一起转。

  确定性纪律：呼吸光圈相位 = f(Date.now())，静止时脏标记不置位就不重绘——
  harness 钉死时钟后连续重绘也逐像素相同；prefers-reduced-motion 下画静态一帧。
-->
<template>
  <div class="mt-map__body">
    <canvas ref="sceneRef" class="mt-scene" />
    <canvas v-if="graph.nodes.length" ref="miniRef" class="mt-mini-map" title="小地图：点按/拖动跳转视野" />
    <div v-if="focusLabel" class="mt-focuschip">只看：<b>{{ focusLabel }}</b><button type="button" title="返回全景" @click="clearFocus">×</button></div>
    <Transition name="mt-hintfade">
      <div v-if="hintOn" class="mt-map-hint">{{ hintText }}</div>
    </Transition>
    <div v-if="tip.on" ref="tipRef" class="mt-tip2" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
      <b>{{ tip.name }}</b>
      <p v-if="tip.body">{{ tip.body }}</p>
      <span>{{ tip.meta }}</span>
    </div>
    <div v-if="!graph.nodes.length" class="mt-tip">还没有任何记忆，画不出图。</div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  GEO, ORBIT_R, baseLayout, applyValues, applyPins, dragNodeWorld, panToCenter,
  signature, sameShape, type Pins,
} from './memoryGraphGeom';
import { drawScene, drawMini, hitTest, makeNebula, projectNodes, type ProjNode, type SceneState } from './starRender';

const props = defineProps<{
  graph: any;
  searchKw: string;
  mode: '3d' | '2d' | 'orbit';
  spin: boolean;
  mood: number;
  simDays: number;
  /** 球心头像（她的立绘裁切图）；空则只画光核 */
  avatar?: string;
}>();

const emit = defineEmits<{
  (e: 'hits', n: number): void;
  (e: 'edit', node: any): void;
  (e: 'changed', changed: boolean): void;
  (e: 'update:spin', v: boolean): void;
}>();

const GW = GEO.W;
const GH = GEO.H;

/* ---------- 首次操作提示(D5):进页签显示 4 秒淡出,只此一次 ---------- */
const HINT_KEY = 'mt-starmaphint';
const hintText = computed(() =>
  props.mode === 'orbit'
    ? '拖空白转动星球 · 上下拖改角度 · 滚轮缩放 · 点光点可看'
    : props.mode === '3d'
      ? '悬停暂停 · 拖空白旋转 · 拖节点固定(右击解除) · 滚轮缩放 · 点圆点可改'
      : '拖空白平移 · 拖节点固定(右击解除) · 滚轮缩放 · 点圆点可改',
);
const hintOn = ref(false);

const sceneRef = ref<HTMLCanvasElement | null>(null);
const miniRef = ref<HTMLCanvasElement | null>(null);
const focusId = ref('');
const hoverPause = ref(false);
const view = ref({ zoom: 1, panX: 0, panY: 0 });

let nodes: any[] = [];
let links: any[] = [];
// 星轨模式：盘是圆的，偏航（ry）只会把它转成斜椭圆，所以锁 0；自转改由 orbitPhase 驱动。
let ry = 0;
// 球的仰角：0.14 ≈ 8°，正对镜头略低头；上下拖可调（-1.1 ~ 1.1）
let rx = 0.14;
// 公转相位：节点沿环走、盘面不动——这是「自转」在三维轨道里的正确含义
let orbitPhase = 0;
const GLOBE_R = 182; // 球的世界半径（屏幕半径 ≈ 190 viewBox）
const CAM_DIST_ORBIT = 2400; // 中度透视：前缘比后缘大 ~30%，盘才不是贴纸
let raf = 0;
let dirty = true;
/** 球心头像：加载好之前先画光核，加载完置脏重绘一次 */
let avatarImg: HTMLImageElement | null = null;
let drawCount = 0;
let nebulaCv: HTMLCanvasElement | null = null; // 星云底:生成一次反复盖章(D6)
const NEB = Math.round(Math.max(GW, GH) * 1.6); // 方形贴图边长
/** 最近一次绘制的投影缓存：绘制/命中检测/探针三方共用 */
let P: ProjNode[] = [];
let hasFresh = false;
const reduceMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- 拖拽固定（pin） ---------- */
const PIN_KEY = 'mt-starpins';
const pins = ref<Pins>((() => {
  try { return JSON.parse(localStorage.getItem(PIN_KEY) || '{}') || {}; } catch { return {}; }
})());
const pinnedSet = computed(() => new Set(Object.keys(pins.value)));
/** 未钉布局基准：pin 存的是相对它的偏移，重排/刷新后仍然成立 */
let basePos = new Map<string, { x: number; y: number; z: number }>();

function savePins() {
  try { localStorage.setItem(PIN_KEY, JSON.stringify(pins.value)); } catch { /* 隐私模式等：固定只活在本轮 */ }
}

function build3d() {
  nodes = baseLayout(props.graph);
  basePos = new Map(nodes.map((n: any) => [n.id, { x: n.x, y: n.y, z: n.z }]));
  applyPins(nodes, pins.value);
  const byId = new Set(nodes.map((n) => n.id));
  links = (props.graph.links ?? []).filter((l: any) => byId.has(l.source) && byId.has(l.target));
  graphRev++; // 投影输入变了：星轨缓存必须失效（否则只能等下一帧相位变化）
}

/* ---------- 视口变换：viewBox (0 0 GW GH) → 画布 css 像素（等比、居中，同旧 svg 的 meet） ---------- */
let vt = { s: 1, ox: 0, oy: 0 };
let spreadX = 1;
function fitTransform(cv: HTMLCanvasElement) {
  const r = cv.getBoundingClientRect();
  const cw = cv.width / (window.devicePixelRatio || 1);
  const ch = cv.height / (window.devicePixelRatio || 1);
  const s = Math.min(cw / GW, ch / GH) || 1;
  // 超宽画布：内容横向铺展系数（视框等比会浪费两侧空间，这里把银河横向铺满）
  spreadX = Math.min(2.3, Math.max(1, cw / (GW * s))) * (props.mode === 'orbit' ? 0.95 : 1); // 5% 余量给透视的前缘
  vt = { s, ox: (cw - GW * s) / 2, oy: (ch - GH * s) / 2 };
  return r;
}
function toView(e: { clientX: number; clientY: number }) {
  const cv = sceneRef.value;
  if (!cv) return { x: 0, y: 0 };
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left - vt.ox) / vt.s, y: (e.clientY - r.top - vt.oy) / vt.s };
}

function ensureSize(cv: HTMLCanvasElement): boolean {
  // 用 clientWidth/Height(内容盒,不含边框)建 backing——backing 映射的是内容区,
  // 用含边框的 rect 会差出一个边框宽,点击换算随之漂 2px(minimap 的 178≠176 就是它)
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return false;
  const dpr = window.devicePixelRatio || 1;
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (cv.width !== bw || cv.height !== bh) {
    cv.width = bw;
    cv.height = bh;
  }
  return true;
}

/**
 * 星轨布局：环 = 扇区，人最近、话题次之、事实按重要度入座（角度由 id 哈希定，刷新不跳）。
 *
 * 世界坐标落在 XZ 平面（y=0）：圆是真圆，由相机俯角压成椭圆——环与节点共用同一套坐标，
 * 拖相机时不会再「环归环、星归星」。人和实体再抬高一点（y 负 = 向上），
 * 它们悬在盘面上方，脚下有光柱和投影：这一层高度就是「立体」的读数来源。
 */
function orbitRemap(list: any[], phase: number): any[] {
  // 球面：纬度按类别分带（人靠赤道、实体偏北、事实铺满），经度由 id 哈希定——
  // 同一份数据每次刷新都落在同一批位置上，转起来才不会跳。
  const R = GLOBE_R;
  return list.map((n: any) => {
    const cat = n.category ?? 0;
    const isEnt = n.kind === 'entity';
    let h = 2166136261;
    for (let i = 0; i < String(n.id).length; i++) { h ^= String(n.id).charCodeAt(i); h = Math.imul(h, 16777619); }
    h = h >>> 0;
    const u = (h % 1000) / 1000;
    const latDeg = cat === 0 ? u * 44 - 22 : isEnt ? 12 + u * 42 : -62 + u * 124;
    const lon = (((h >>> 10) % 1000) / 1000) * Math.PI * 2 + phase;
    const la = (latDeg * Math.PI) / 180;
    return {
      ...n,
      x: Math.cos(la) * Math.sin(lon) * R,
      y: Math.sin(la) * R,
      z: Math.cos(la) * Math.cos(lon) * R,
    };
  });
}

/** 相位/铺展/数据版本没变就复用上一帧的投影输入（每帧 map 一遍 500 个对象没必要） */
let orbitCacheKey = '';
let orbitCacheList: any[] = [];
let graphRev = 0;
function orbitList(): any[] {
  const key = `${orbitPhase.toFixed(4)}|${spreadX.toFixed(3)}|${graphRev}`;
  if (key === orbitCacheKey) return orbitCacheList;
  orbitCacheKey = key;
  orbitCacheList = orbitRemap(nodes, orbitPhase);
  return orbitCacheList;
}

function buildState(): SceneState {
  return {
    nodes: props.mode === 'orbit' ? orbitList() : nodes,
    links,
    categories: props.graph.categories ?? [],
    cam: buildCam(),
    use3d: props.mode === '3d' || props.mode === 'orbit',
    orbitMode: props.mode === 'orbit',
    globeR: GLOBE_R,
    spreadX,
    dimIds: computeDim().ids,
    hoverId,
    focusId: focusId.value,
    mood: Number(props.mood) || 0,
    avatar: avatarImg,
    pinnedSet: pinnedSet.value,
    now: Date.now(),
    simNow: Date.now() + (Number(props.simDays) || 0) * 86400000,
    reduceMotion,
  };
}

/* ---------- 绘制 ---------- */
let miniVt = { s: 1, ox: 0, oy: 0 };
let spaceCv: HTMLCanvasElement | null = null;
let spaceKey = '';

/**
 * 星球模式的深空底：渐变 + 三团极淡星云 + 星场。
 * 为什么要有：球只有屏幕高度那么大，两侧是纯黑的话整页像没加载完。
 * 全是静态装饰、按尺寸缓存一次，不参与逐帧绘制。
 */
function makeSpace(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !w || !h) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  const sg = g.createRadialGradient(w / 2, h * 0.46, 20, w / 2, h * 0.46, Math.max(w, h) * 0.72);
  sg.addColorStop(0, '#0a1728');
  sg.addColorStop(0.55, '#060d18');
  sg.addColorStop(1, '#03060c');
  g.fillStyle = sg;
  g.fillRect(0, 0, w, h);
  // 星云：她的冰蓝 / 冷白 / 一点暖，压得很低，只做氛围
  const blobs: Array<[number, number, number, string]> = [
    [0.16, 0.28, 0.46, '169,207,230'],
    [0.85, 0.7, 0.5, '196,226,244'],
    [0.52, 0.04, 0.34, '242,214,190'],
  ];
  for (const [nx, ny, nr, col] of blobs) {
    const rg = g.createRadialGradient(w * nx, h * ny, 0, w * nx, h * ny, Math.max(w, h) * nr);
    rg.addColorStop(0, `rgba(${col},0.055)`);
    rg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
  }
  // 星场：密度靠平方分布，近处几颗大一点
  let sd = 20261108;
  const rnd = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  for (let i = 0; i < 340; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 0.35 + rnd() * rnd() * 1.7;
    const a = 0.10 + rnd() * 0.72;
    const warm = rnd() < 0.22;
    g.fillStyle = warm ? `rgba(246,227,208,${a.toFixed(2)})` : `rgba(206,232,247,${a.toFixed(2)})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}
function draw() {
  const cv = sceneRef.value;
  if (!cv || !ensureSize(cv)) return;
  fitTransform(cv);
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  // 星云垫底:铺满整个画布 css 面(不是只铺 viewBox,letterbox 区会露出接缝)
  // 正方形星云贴图（边长 = 长边 × 1.6）：旋转任意角度都不会露出画布边
  // 星球模式不铺银河底图：球后面再兜一个漩涡星系，两层天体互相打架
  if (props.mode !== 'orbit' && !nebulaCv) nebulaCv = makeNebula(NEB, NEB);
  const moodAbs = Math.abs(Number(props.mood) || 0);
  if (!nebulaCv && props.mode === 'orbit' && ctx) {
    // 深空底：渐变 + 星场 + 星云，把球两侧空出来的地方填上（静态，按尺寸缓存）
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw0 = cv.clientWidth;
    const ch0 = cv.clientHeight;
    const key = `${cw0}x${ch0}`;
    if (!spaceCv || spaceKey !== key) {
      spaceCv = makeSpace(cw0, ch0);
      spaceKey = key;
    }
    if (spaceCv) ctx.drawImage(spaceCv, 0, 0, cw0, ch0);
  }
  if (nebulaCv) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = cv.clientWidth;
    const ch = cv.clientHeight;
    // 银河缓慢自转（约 105 秒一圈）+ 轻微呼吸。
    // 画在屏幕空间、只转背景不转节点 = 「天球在转」的观感；放大 1.45 倍是为了转起来四角不露黑边。
    const motion = reduceMotion ? 0 : Date.now();
    // 固定斜角：背景旋臂必须与前景节点螺旋永远对齐（此前自转 200s/圈，转着转着背景就「偏」了）
    const ang = 0.06;
    // 覆盖整个画布所需的正方形边长 = 对角线（旋转任意角度都盖得住）
    const side = Math.hypot(cw, ch) * 1.03 * (1 + 0.015 * Math.sin(motion * 0.00004));
    const sideW = side * Math.min(2.3, Math.max(1, spreadX * 1.08));
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(ang);
    ctx.drawImage(nebulaCv, -sideW / 2, -side / 2, sideW, side);
    ctx.restore();

    // 心境色调：valence 正→暖琥珀，负→冷紫。阿尔法压得很低（0.10 封顶），
    // 只改变氛围，不干扰节点的分类色。
    if (moodAbs > 0.02) {
      const v = Math.max(-1, Math.min(1, props.mood));
      const tint = v >= 0
        ? `rgba(255, 186, 112, ${(0.06 * v).toFixed(3)})`
        : `rgba(150, 128, 255, ${(0.06 * -v).toFixed(3)})`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, cw, ch);
    }
  }
  ctx.setTransform(dpr * vt.s, 0, 0, dpr * vt.s, dpr * vt.ox, dpr * vt.oy);

  const st = buildState();
  P = projectNodes(st);
  hasFresh = P.some((p) => p.fresh);
  drawScene(ctx, st, P);
  drawCount++;
  emitHitsIfChanged();

  // minimap：跟主画布同节奏重绘（脏标记驱动，静止时不动）
  const mini = miniRef.value;
  if (mini && ensureSize(mini)) {
    const mctx = mini.getContext('2d');
    if (mctx) {
      const d = window.devicePixelRatio || 1;
      const mw = mini.clientWidth;
      const mh = mini.clientHeight;
      const ms = Math.min(mw / GW, mh / GH);
      miniVt = { s: ms, ox: (mw - GW * ms) / 2, oy: (mh - GH * ms) / 2 };
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, mini.width, mini.height);
      mctx.setTransform(d, 0, 0, d, 0, 0);
      drawMini(mctx, mw, mh, st);
    }
  }
  dirty = false;
}

let lastIdle = 0;
function loop(ts = 0) {
  raf = requestAnimationFrame(loop);
  // 自转 / 呼吸光圈会让画面持续变化；除此之外脏标记不置位就不重绘（截图确定性 + 省电）
  if (props.spin && !hoverPause.value && (props.mode === '3d' || props.mode === 'orbit')) {
    if (props.mode === 'orbit') ry += 0.0026; // 球绕轴自转，一圈约 40 秒
    else ry += 0.0022;
    dirty = true;
  } else if (hasFresh && !reduceMotion) {
    dirty = true;
  } else if (!reduceMotion && ts - lastIdle > 80) {
    lastIdle = ts; // 低速重绘：银河呼吸/星尘缓慢转动
    dirty = true;
  }
  if (dirty) draw();
}

/* ---------- 压暗集合：搜索命中 / 聚焦邻域 ---------- */
/** 线索分词：中文按二字切、英文数字按词（借鉴 dafeiyu/memory_observatory 的 cue_score） */
function cueTokens(q: string): string[] {
  const words = q.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g) ?? [];
  const out = new Set<string>();
  for (const w of words) {
    if (/^[\u3400-\u9fff]+$/.test(w) && w.length > 2) {
      for (let i = 0; i < w.length - 1; i++) out.add(w.slice(i, i + 2));
    } else out.add(w);
  }
  return [...out];
}

function computeDim(): { ids: Set<string> | null; hits: number } {
  const kw = props.searchKw.trim().toLowerCase();
  if (kw) {
    const toks = cueTokens(kw);
    const seeds = new Set(
      nodes
        .filter((n) => {
          const hay = `${n.name} ${n.raw?.v ?? ''}`.toLowerCase();
          return toks.some((t) => hay.includes(t));
        })
        .map((n) => n.id),
    );
    // 一跳关联扩散：命中的记忆把最相关的几个邻居也点亮——想起一条，顺带想起相关的那几条。
    // 容量按 dafeiyu 的做法收紧（top-N 而不是全邻居），否则 4 条命中点亮 30 个，信号就稀释了
    const weightOf = (k?: string) => (k === 'topic' ? 1 : k === 'mentions' ? 0.6 : 0.35);
    const cand = new Map<string, number>();
    for (const l of props.graph.links ?? []) {
      const w = weightOf(l.kind);
      if (seeds.has(l.source) && !seeds.has(l.target)) cand.set(l.target, Math.max(cand.get(l.target) ?? 0, w));
      else if (seeds.has(l.target) && !seeds.has(l.source)) cand.set(l.source, Math.max(cand.get(l.source) ?? 0, w));
    }
    const lit = new Set(seeds);
    for (const id of [...cand.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id)) lit.add(id);
    // dimIds 的语义是「点亮的集合」（projectNodes 里 dimmed = !has(id)），别传反了
    return { ids: lit, hits: seeds.size };
  }
  if (focusId.value) {
    const ids = new Set([focusId.value]);
    for (const l of props.graph.links ?? []) {
      if (l.source === focusId.value) ids.add(l.target);
      if (l.target === focusId.value) ids.add(l.source);
    }
    return { ids, hits: -1 };
  }
  return { ids: null, hits: -1 };
}
let lastHits = -1;
/** 搜索命中数只在该变的时候 emit（每帧 draw 不会重复打扰父级） */
function emitHitsIfChanged() {
  const { hits } = computeDim();
  if (props.searchKw.trim() && hits !== lastHits) {
    lastHits = hits;
    emit('hits', hits);
  } else if (!props.searchKw.trim() && lastHits !== -1) {
    lastHits = -1;
    emit('hits', -1);
  }
}

/* ---------- 相机/节点拖拽 ---------- */
let dragCam = false;
let dragNodeId = '';
let dragMoved = false;
let lastX = 0;
let lastY = 0;
let lastV = { x: 0, y: 0 };

function onDown(e: PointerEvent) {
  const v = toView(e);
  const hit = P.length ? hitTest(P, v.x, v.y) : null;
  if (hit) {
    dragNodeId = hit.id;
  } else {
    dragCam = true;
    if (props.mode === '3d' || props.mode === 'orbit') emit('update:spin', false);
  }
  dragMoved = false;
  lastX = e.clientX;
  lastY = e.clientY;
  lastV = v;
  // 不用 setPointerCapture：它会劫持后续 click 的 target 到 canvas，
  // 而且命中检测自己就能在 window pointermove 里跟进，不需要劫持。
}
function onMove(e: PointerEvent) {
  if (dragNodeId) {
    if (Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY) > 2) dragMoved = true;
    if (dragMoved) {
      const v = toView(e);
      const n = nodes.find((x: any) => x.id === dragNodeId);
      const base = basePos.get(dragNodeId);
      if (n && base) {
        // 沿相机平面移动：投影位移恰好等于光标位移（几何层有 roundtrip 断言）
        const nw = dragNodeWorld(n, v.x - lastV.x, v.y - lastV.y, buildCam(), props.mode === '3d');
        n.x = nw.x;
        n.y = nw.y;
        n.z = nw.z;
        pins.value[dragNodeId] = [nw.x - base.x, nw.y - base.y, nw.z - base.z];
        dirty = true;
      }
      lastV = v;
    }
    lastX = e.clientX;
    lastY = e.clientY;
    return;
  }
  if (!dragCam) return;
  if (Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY) > 2) dragMoved = true;
  if (props.mode === '2d') {
    // 平面图转圈没意义：拖拽就是平移
    view.value.panX += e.clientX - lastX;
    view.value.panY += e.clientY - lastY;
  } else if (props.mode === 'orbit') {
    // 星轨：横向拖 = 转盘（节点沿环走），纵向拖 = 改俯角（盘面立起/躺平）——
    // 转相机会把拉伸过的盘转成斜椭圆，所以盘不动，动的是盘上的星和视线的俯角。
    ry += (e.clientX - lastX) * 0.006;
    rx = Math.max(-1.1, Math.min(1.1, rx - (e.clientY - lastY) * 0.004));
  } else {
    ry += (e.clientX - lastX) * 0.008;
    rx = Math.max(-1.2, Math.min(1.2, rx + (e.clientY - lastY) * 0.005));
  }
  lastX = e.clientX;
  lastY = e.clientY;
  dirty = true;
}
function onUp() {
  if (dragNodeId) savePins();
  dragCam = false;
  dragNodeId = '';
  miniDrag = false; // 小地图拖拽结束：不释放的话会一直跟着鼠标跑
}
function buildCam() {
  return {
    ry,
    rx,
    zoom: view.value.zoom,
    panX: view.value.panX,
    panY: view.value.panY,
    dist: props.mode === 'orbit' ? CAM_DIST_ORBIT : undefined,
  };
}

function onHoverIn() { hoverPause.value = true; }
function onHoverOut() { hoverPause.value = false; }

/* ---------- 悬停提示（自定义 tooltip）+ 悬停描边 ---------- */
const tip = ref({ on: false, x: 0, y: 0, name: '', body: '', meta: '' });
const tipRef = ref<HTMLElement | null>(null);
let tipNodeId = '';
let hoverId = '';
const focusLabel = computed(() => {
  if (!focusId.value) return '';
  const n = nodes.find((x: any) => x.id === focusId.value) ?? (props.graph.nodes ?? []).find((x: any) => x.id === focusId.value);
  return n?.name ?? '';
});
function clearFocus() { focusId.value = ''; dirty = true; }
function setFocus(id: string) { focusId.value = id; dirty = true; }
function tipOf(n: any) {
  const ls = props.graph.links ?? [];
  const cnt = ls.filter((l: any) => l.source === n.id || l.target === n.id).length;
  if (n.cat === 0) {
    const aff = Number(n.raw?.affinity ?? 0);
    const kind = n.raw?.isGroup ? '群' : '人';
    // 星图语义（2026-11-07 改版）：星的大小=事实条数，亮度=带情绪比例——tooltip 直接把这两个数读出来
    const fc = Number(n.raw?.factCount);
    const er = Number(n.raw?.emoRatio);
    const memo = Number.isFinite(fc) ? `${fc} 条事实` : `${cnt} 条记忆`;
    const emoTxt = Number.isFinite(er) ? ` · 带情绪 ${Math.round(er * 100)}%` : '';
    return { name: n.name, body: '', meta: `${memo}${emoTxt} · ${kind} · 好感 ${aff.toFixed(1)} · 点击只看 TA` };
  }
  if (n.kind === 'entity') return { name: n.name, body: '', meta: `关联 ${cnt} 条记忆 · 点击高亮` };
  // 受限记忆：星图是公共视图，不展示正文；要看得去编辑弹窗（master）
  if (n.raw?.say === 'never') {
    return { name: '（受限记忆）', body: '这条她不说。点开编辑可查看。', meta: '🔇 别说 · 点击编辑' };
  }
  const imp = Math.round((n.raw?.importance ?? 0.5) * 100);
  const pinnedHere = !!pins.value[n.id];
  // 来源：private=私聊，group:<room>=群聊。存在好几个月了，之前一直没画出来
  const sc = Array.isArray(n.raw?.scopes) ? n.raw.scopes : [];
  const scopes = sc.map((x: string) => (x === 'private' ? '私聊' : '群聊'));
  const where = scopes.length ? ` · 来自${[...new Set(scopes)].join('/')}` : '';
  // 情绪色彩（抽取时 LLM 打的 -1..1；旧数据没标则为 null，不硬造）
  const v = n.raw?.valence;
  const emoji = v == null ? '' : v > 0.15 ? '😊' : v < -0.15 ? '😟' : '😐';
  const mood = v == null ? '' : ` · 情绪 ${emoji}${Number(v).toFixed(2)}`;
  // 确定度：这条信息本身有多可靠（抽取时打的；旧数据没标则不显示）
  const c = n.raw?.confidence;
  const conf = c == null ? '' : ` · 确定度 ${Math.round(Number(c) * 100)}%`;
  // 出处原话（她说这话时的引用）
  const src = n.raw?.src ? `\n“${String(n.raw.src).slice(0, 50)}”` : '';
  // 改口：同一条事实的说法变过
  const cf = n.raw?.changedFrom ? `\n（改口前：${String(n.raw.changedFrom).slice(0, 30)}）` : '';
  // 披露级别 / 出处核实：memory-brain 的披露边界，公共星图也别漏
  const say = n.raw?.say === 'ask' ? ' · 🤫 问起才说' : '';
  const ok = n.raw?.srcOk === false ? ' · ✗ 出处没对上' : n.raw?.srcOk === true ? ' · ✓ 出处已核对' : '';
  return {
    name: n.name,
    body: `${String(n.raw?.v ?? '').slice(0, 140)}${src}${cf}`,
    meta: `重要度 ${imp}%${conf}${mood}${where}${say}${ok}${n.raw?.pinned ? ' · 📌 钉住' : pinnedHere ? ' · 🧷 已固定' : ''} · 拖动可固定${pinnedHere ? ' · 右击解除' : ''} · 点击编辑`,
  };
}
function onSceneMove(e: PointerEvent) {
  const cv = sceneRef.value;
  if (!cv) return;
  const v = toView(e);
  const hit = P.length ? hitTest(P, v.x, v.y) : null;
  const id = hit?.id ?? '';
  if (id !== hoverId) {
    hoverId = id;
    dirty = true; // 悬停描边要重绘
    cv.style.cursor = id ? 'pointer' : '';
  }
  const n = nodes.find((x: any) => x.id === id);
  if (!n) {
    if (tip.value.on) tip.value.on = false;
    tipNodeId = '';
    return;
  }
  if (tipNodeId !== n.id || !tip.value.on) {
    const t = tipOf(n);
    tip.value = { on: true, x: tip.value.x, y: tip.value.y, ...t };
    tipNodeId = n.id;
  }
  // 跟随鼠标：坐标相对 .mt-map__body（tooltip 的定位父级）。
  // 放不下就翻面（右侧→左侧、下方→上方），尺寸用渲染后的实测值。
  const bodyEl = cv.parentElement;
  if (!bodyEl) return;
  const br = bodyEl.getBoundingClientRect();
  if (!br.width) return;
  const lx = e.clientX - br.left;
  const ly = e.clientY - br.top;
  const el2 = tipRef.value;
  const W = el2?.offsetWidth ?? 250;
  const H = el2?.offsetHeight ?? 90;
  const GAP = 14, M = 6;
  let x = lx + GAP;
  let y = ly + GAP;
  if (x + W > br.width - M) x = lx - W - GAP; // 右侧放不下 → 翻到光标左边
  if (x < M) x = M; // 两边都放不下（窄卡）→ 贴左
  if (y + H > br.height - M) y = ly - H - GAP; // 下方放不下 → 翻到光标上方
  if (y < M) y = M;
  tip.value.x = Math.round(x);
  tip.value.y = Math.round(y);
}
function onSceneLeave() {
  tip.value.on = false;
  tipNodeId = '';
  if (hoverId) {
    hoverId = '';
    dirty = true;
  }
}

/** 滚轮缩放：以鼠标位置为锚点——光标指着哪个点，放大后那个点还在原地。 */
function onWheel(e: WheelEvent) {
  e.preventDefault();
  const cv = sceneRef.value;
  if (!cv) return;
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  // 客户端坐标 → viewBox 坐标（含 letterbox 偏移；旧 SVG 实现这里没扣偏移，锚点略偏）
  const v = toView(e);
  const z0 = view.value.zoom;
  const z1 = Math.max(0.5, Math.min(3, z0 * (e.deltaY > 0 ? 0.9 : 1.1)));
  if (z1 === z0) return;
  const ax = v.x - GW / 2 - view.value.panX; // = 世界投影量 × z0
  const ay = v.y - GH / 2 - view.value.panY;
  view.value.panX = v.x - GW / 2 - ax * (z1 / z0);
  view.value.panY = v.y - GH / 2 - ay * (z1 / z0);
  view.value.zoom = z1;
  if (window.__PROBE) window.__PROBE('wheel', { zoom: z1, panX: view.value.panX, panY: view.value.panY });
  dirty = true;
}

function resetView() {
  view.value = { zoom: 1, panX: 0, panY: 0 };
  dirty = true;
}

/* ---------- minimap 交互：点谁谁居中，可拖动连续跳 ---------- */
let miniDrag = false;
function miniToBase(e: { clientX: number; clientY: number }) {
  const mini = miniRef.value;
  if (!mini) return null;
  const r = mini.getBoundingClientRect();
  // 边框偏移:内容盒从 r.left+borderL 开始(见 ensureSize 的注释)
  const borderL = (r.width - mini.clientWidth) / 2;
  const borderT = (r.height - mini.clientHeight) / 2;
  const d = window.devicePixelRatio || 1;
  const mw = mini.clientWidth;
  const mh = mini.clientHeight;
  const s = Math.min(mw / GW, mh / GH);
  const ox = (mw - GW * s) / 2;
  const oy = (mh - GH * s) / 2;
  return {
    x: (e.clientX - r.left - borderL - ox) / s,
    y: (e.clientY - r.top - borderT - oy) / s,
  };
}
function onMiniDown(e: PointerEvent) {
  const b = miniToBase(e);
  if (!b) return;
  miniDrag = true;
  e.preventDefault();
  const pan = panToCenter(b.x, b.y, view.value.zoom, props.mode === '3d');
  view.value.panX = pan.panX;
  view.value.panY = pan.panY;
  dirty = true;
  e.stopPropagation();
}
function onMiniMove(e: PointerEvent) {
  if (!miniDrag) return;
  const b = miniToBase(e);
  if (!b) return;
  const pan = panToCenter(b.x, b.y, view.value.zoom, props.mode === '3d');
  view.value.panX = pan.panX;
  view.value.panY = pan.panY;
  dirty = true;
}

/* ---------- 点击 / 双击 ---------- */
function onClick(e: MouseEvent) {
  if (dragMoved) return;
  const v = toView(e);
  const hit = P.length ? hitTest(P, v.x, v.y) : null;
  const n = nodes.find((x: any) => x.id === hit?.id);
  if (window.__PROBE) window.__PROBE('onClick', { id: hit?.id ?? '', cat: n?.cat, hasRaw: !!n?.raw, kind: n?.kind });
  // 人节点和实体：聚焦 / 取消聚焦（高亮关联记忆，压暗其余）
  if (n && (n.cat === 0 || n.kind === 'entity')) {
    focusId.value = focusId.value === n.id ? '' : n.id;
    emit('pick', n);
    dirty = true;
    return;
  }
  // 点了空白：取消聚焦
  if (!n && focusId.value) {
    focusId.value = '';
    emit('pick', null);
    dirty = true;
    return;
  }
  if (n) {
    emit('pick', n);
    emit('edit', n);
  }
}
/** 右击解除固定（不用双击：双击事实节点会先触发 click 开编辑弹窗，副作用烦人） */
function onContextMenu(e: MouseEvent) {
  e.preventDefault();
  const v = toView(e);
  const hit = P.length ? hitTest(P, v.x, v.y) : null;
  if (!hit || !pins.value[hit.id]) return;
  delete pins.value[hit.id];
  savePins();
  // 回到未钉基准位（重排一遍太重，直接贴回基准坐标）
  const base = basePos.get(hit.id);
  const n = nodes.find((x: any) => x.id === hit.id);
  if (base && n) {
    n.x = base.x;
    n.y = base.y;
    n.z = base.z;
  }
  dirty = true;
}
function onKey(e: KeyboardEvent) {
  // 编辑框/搜索是父级状态，父级先处理；走到这里只剩聚焦可退
  if (e.key !== 'Escape') return;
  if (focusId.value) {
    focusId.value = '';
    dirty = true;
  }
}

/* ---------- 数据接入：父级 pull 后调用，sig 判断避免每 10 秒重排 ---------- */
let lastSig = '';
function applyData(nextGraph: any) {
  const sig = signature(nextGraph);
  const changed = sig !== lastSig;
  lastSig = sig;

  const structural = !sameShape(nodes, nextGraph.nodes ?? []);
  if (structural) {
    // 增删了节点：只能重排（pin 偏移按 id 重新贴上，不丢）
    build3d();
    dirty = true;
    draw();
  } else if (changed) {
    // 只是内容变了：贴新值，坐标一个都不动（否则每 10 秒跳一次）
    applyValues(nodes, nextGraph);
    graphRev++;
    dirty = true;
    draw();
  }
  return changed;
}

/* ---------- 探针专用（harness 才有 __PROBE）：canvas 无 DOM 可查，状态从这里出 ---------- */
function installDebug() {
  if (!(window as any).__PROBE) return;
  (window as any).__STAR_DEBUG = () => ({
    nodeCount: nodes.length,
    drawCount,
    hasFresh,
    simDays: props.simDays,
    simNow: Date.now() + (Number(props.simDays) || 0) * 86400000,
    focusId: focusId.value,
    mood: Number(props.mood) || 0,
    hoverId,
    zoom: view.value.zoom,
    simDays: props.simDays,
    mood: props.mood,
    panX: view.value.panX,
    panY: view.value.panY,
    pinnedIds: Object.keys(pins.value),
    pinnedCount: Object.keys(pins.value).length,
    dimmedCount: P.filter((p) => p.dimmed).length,
    clickableCount: P.filter((p) => p.clickable && !p.dimmed).length,
    mini: !!miniRef.value,
    vt: { ...vt },
    miniVt: { ...miniVt },
    nodes: P.map((p) => ({
      id: p.id,
      cat: p.cat,
      sx: Math.round(p.sx * 10) / 10,
      sy: Math.round(p.sy * 10) / 10,
      r: Math.round(p.r * 10) / 10,
      clickable: p.clickable,
      dimmed: p.dimmed,
    })),
  });
}

let ro: ResizeObserver | null = null;

onMounted(async () => {
  build3d();
  // 等 canvas 真正渲染出来再挂监听——不等 nextTick，监听器会挂在一个不存在的元素上
  await nextTick();
  const cv = sceneRef.value;
  if (cv) {
    cv.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    cv.addEventListener('click', onClick);
    cv.addEventListener('contextmenu', onContextMenu);
    cv.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    // 悬停暂停自转：目标停稳才点得中（pointerenter 对鼠标和触摸都成立）
    cv.addEventListener('pointerenter', onHoverIn);
    cv.addEventListener('pointerleave', onHoverOut);
    cv.addEventListener('pointermove', onSceneMove);
    cv.addEventListener('pointerleave', onSceneLeave);
    ro = new ResizeObserver(() => {
      dirty = true;
    });
    ro.observe(cv.parentElement ?? cv);
  }
  const mini = miniRef.value;
  if (mini) {
    mini.addEventListener('pointerdown', onMiniDown);
    window.addEventListener('pointermove', onMiniMove);
  }
  installDebug();
  dirty = true;
  draw();
  loop();
  // 首次进入才显示操作提示;探针环境(harness)跳过——截图时有时无会毁掉像素门禁
  let seen = true;
  try { seen = !!localStorage.getItem(HINT_KEY); } catch { seen = true; }
  if (!seen && !(window as any).__PROBE) {
    hintOn.value = true;
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* 隐私模式:每次都提示也就 4 秒 */ }
    setTimeout(() => (hintOn.value = false), 4000);
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  const cv = sceneRef.value;
  if (cv) {
    cv.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    cv.removeEventListener('wheel', onWheel);
    cv.removeEventListener('click', onClick);
    cv.removeEventListener('contextmenu', onContextMenu);
    cv.removeEventListener('pointerenter', onHoverIn);
    cv.removeEventListener('pointerleave', onHoverOut);
    cv.removeEventListener('pointermove', onSceneMove);
    cv.removeEventListener('pointerleave', onSceneLeave);
    ro?.disconnect();
    ro = null;
  }
  const mini = miniRef.value;
  if (mini) {
    mini.removeEventListener('pointerdown', onMiniDown);
    window.removeEventListener('pointermove', onMiniMove);
  }
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('keydown', onKey);
  if ((window as any).__STAR_DEBUG) delete (window as any).__STAR_DEBUG;
  window.removeEventListener('resize', onWinResize);
});

const onWinResize = () => { dirty = true; }; // 任何容器尺寸变化（全屏/分栏拖动）都要重排画布
onMounted(() => window.addEventListener('resize', onWinResize));

watch(() => props.mode, () => { dirty = true; });
watch(() => props.searchKw, () => { dirty = true; });
watch(() => props.spin, (v) => { if (v) dirty = true; });
watch(() => props.simDays, () => { dirty = true; }); // 遗忘推演：换天数必须重绘，否则只有统计变、画面不变
watch(() => props.mood, () => { dirty = true; });
watch(
  () => props.avatar,
  (u) => {
    if (!u) {
      avatarImg = null;
      dirty = true;
      return;
    }
    const img = new Image();
    img.onload = () => {
      avatarImg = img;
      dirty = true;
    };
    img.src = u;
  },
  { immediate: true },
);
watch(() => props.full, () => { dirty = true; }); // 全屏切换：容器尺寸变了，backing 与 fitTransform 都要重算

defineExpose({ applyData, clearFocus, setFocus, resetView });
</script>

<style scoped>
  .mt-map__body {
    position: relative;
    /* 整屏：不再写死 560，吃掉舞台剩下的全部高度（球才有地方长大） */
    flex: 1 1 auto;
    min-height: 320px;
    height: 100%;
  }
  .mt-scene {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: grab;
  }
  .mt-scene:active {
    cursor: grabbing;
  }
  /* minimap:右下角小地图(D4 常驻弱化——55% 透明无边框,悬停恢复) */
  .mt-mini-map {
    position: absolute;
    right: 12px;
    bottom: 12px;
    z-index: 10;
    width: 176px;
    height: 100px;
    border-radius: var(--ui-r-s);
    background: rgb(10 26 40 / 45%);
    border: 1px solid rgb(143 208 255 / 0%);
    box-shadow: none;
    opacity: 0.55;
    cursor: crosshair;
    touch-action: none;
    transition: opacity 0.2s ease, border-color 0.2s ease;
  }
  .mt-mini-map:hover {
    opacity: 1;
    border-color: rgb(143 208 255 / 22%);
  }
  .mt-tip2 { position: absolute; z-index: 20; pointer-events: none; max-width: 250px;
             background: var(--ui-card); border: 1px solid var(--ui-line); border-radius: var(--ui-r-s);
             padding: 9px 11px; box-shadow: 0 10px 28px rgb(0 0 0 / 28%); }
  .mt-tip2 b { display: block; font-size: var(--ui-fs-2); margin-bottom: 3px; }
  .mt-tip2 p { margin: 0 0 4px; font-size: 11.5px; line-height: 1.55; color: var(--ui-text);
               opacity: .9; word-break: break-all; }
  .mt-tip2 span { font-size: var(--ui-fs-1); color: var(--ui-dim); }
  .mt-focuschip { position: absolute; bottom: 10px; left: 10px; z-index: 15;
                  display: inline-flex; align-items: center; gap: 6px;
                  background: var(--ui-card); border: 1px solid var(--ui-line);
                  border-radius: var(--ui-radius-pill, 999px); padding: 4px 7px 4px 12px; font-size: 11.5px;
                  color: var(--ui-dim); }
  .mt-focuschip b { color: var(--ui-text); font-weight: 500; }
  .mt-focuschip button { border: none; background: var(--mt-chip-bg, transparent); color: inherit;
                         cursor: pointer; border-radius: var(--ui-radius-pill, 999px); padding: 1px 6px; font-size: var(--ui-fs-2);
                         line-height: 1; opacity: .8; }
  .mt-focuschip button:hover { opacity: 1; }
  .mt-tip { padding: 24px 2px 0; font-size: var(--ui-fs-2); color: var(--ui-dim); }
  /* 首次操作提示:画布中下方浮层,4 秒淡出(D5) */
  .mt-map-hint {
    position: absolute;
    bottom: 46px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 14;
    padding: 5px 14px;
    font-size: 11.5px;
    color: #a8c8df;
    background: rgb(10 26 40 / 82%);
    border: 1px solid rgb(143 208 255 / 20%);
    border-radius: var(--ui-r-pill);
    white-space: nowrap;
    pointer-events: none;
  }
  .mt-hintfade-leave-active { transition: opacity 0.6s ease; }
  .mt-hintfade-leave-to { opacity: 0; }
</style>
