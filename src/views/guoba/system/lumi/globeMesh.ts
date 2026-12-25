/**
 * 记忆星球：球面网格层（2026-11-08）
 *
 * 为什么单独一层：星图从「盘」改成「球」以后，骨架不再是环，而是一张经纬网。
 * 网格用二十面体细分（icosphere）生成——它是均匀的，不会在极点堆成一坨；
 * 每个顶点都有可能坐一个记忆点，网本身就是关系，不用再画一套「连线」。
 *
 * 纯函数，画完就走，不持有状态；确定性由固定细分表保证（同一帧逐像素相同）。
 */
import { project } from './memoryGraphGeom';

export interface GlobeCam {
  ry: number;
  rx: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  dist?: number;
}

type V3 = [number, number, number];

/** 二十面体细分：n=0 是 12 点 30 边（外笼），n=2 是 162 点 480 边（球面网） */
function buildIco(n: number): { verts: V3[]; edges: [number, number][] } {
  const t = (1 + Math.sqrt(5)) / 2;
  const raw: V3[] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const verts: V3[] = raw.map((v) => {
    const L = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / L, v[1] / L, v[2] / L] as V3;
  });
  let faces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4],
    [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8],
    [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let s = 0; s < n; s++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number): number => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      const hit = cache.get(k);
      if (hit !== undefined) return hit;
      const A = verts[a];
      const B = verts[b];
      const m: V3 = [A[0] + B[0], A[1] + B[1], A[2] + B[2]];
      const L = Math.hypot(m[0], m[1], m[2]);
      verts.push([m[0] / L, m[1] / L, m[2] / L]);
      const id = verts.length - 1;
      cache.set(k, id);
      return id;
    };
    const next: [number, number, number][] = [];
    for (const f of faces) {
      const ab = mid(f[0], f[1]);
      const bc = mid(f[1], f[2]);
      const ca = mid(f[2], f[0]);
      next.push([f[0], ab, ca], [f[1], bc, ab], [f[2], ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  for (const f of faces) {
    for (const e of [[f[0], f[1]], [f[1], f[2]], [f[2], f[0]]]) {
      const a = Math.min(e[0], e[1]);
      const b = Math.max(e[0], e[1]);
      const k = `${a}_${b}`;
      if (seen.has(k)) continue;
      seen.add(k);
      edges.push([a, b]);
    }
  }
  return { verts, edges };
}

const MESH = buildIco(2);
const CAGE = buildIco(0);

/** 轴倾：绕 Z 轴歪 12°，自转时才有「星球」的姿态，不是一张对称的网在抖 */
const TILT = 0.21;
const tiltV = (v: V3): V3 => {
  const c = Math.cos(TILT);
  const s = Math.sin(TILT);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]] as V3;
};
MESH.verts = MESH.verts.map(tiltV);
CAGE.verts = CAGE.verts.map(tiltV);

/** 球面散点（纹理用）：固定种子，逐帧一致 */
const SURF: V3[] = (() => {
  let s = 20261108;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const out: V3[] = [];
  for (let i = 0; i < 900; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    out.push([r * Math.cos(th), u, r * Math.sin(th)]);
  }
  return out.map(tiltV);
})();

const nearOfZ = (z: number) => Math.max(0, Math.min(1, 0.5 - z / 520));

/** 球外溢出的网（纯装饰）：宽屏里球只有屏幕高度那么大，两侧不填就是两片黑 */
const SPILL: { side: number; v: V3 }[] = (() => {
  let s = 20261108;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const out: { side: number; v: V3 }[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      const t = i / 59;
      const x = side * (1.12 + t * 2.2);
      const y = Math.sin(t * 6.2 + (side > 0 ? 1.9 : 0)) * 0.62 + (rnd() - 0.5) * 0.34;
      const z = Math.cos(t * 5.4) * 0.5 + (rnd() - 0.5) * 0.36;
      out.push({ side, v: [x, y, z] as V3 });
    }
  }
  return out;
})();

export interface GlobeScene {
  cam: GlobeCam;
  /** 球在世界坐标里的半径 */
  radius: number;
  /** 减少动态：不画呼吸，只画一帧 */
  reduceMotion: boolean;
  now: number;
}

/**
 * 画球：外笼 → 背面网 → 球面散点 → 正面网 → 顶点光点。
 * 明暗全靠深度（z）：越靠前越亮越粗，靠后几乎只剩一丝——球才有前后。
 */
export function drawGlobe(ctx: CanvasRenderingContext2D, st: GlobeScene): void {
  const R = st.radius;
  const cam = st.cam;
  const t = st.reduceMotion ? 0 : st.now;
  const p3 = (v: V3, scale = 1) => project({ x: v[0] * R * scale, y: v[1] * R * scale, z: v[2] * R * scale }, cam, true);

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter';

  // ① 外层大三角笼：比球大 13%，只做轮廓，不抢戏
  for (const [a, b] of CAGE.edges) {
    const A = p3(CAGE.verts[a], 1.13);
    const B = p3(CAGE.verts[b], 1.13);
    const z = (A.z + B.z) / 2;
    ctx.strokeStyle = `rgba(190,220,242,${(z > 0 ? 0.20 : 0.06).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
  }

  // ② 球面网：先背面（暗），再正面（亮）
  for (const pass of [0, 1]) {
    for (const [a, b] of MESH.edges) {
      const A = p3(MESH.verts[a]);
      const B = p3(MESH.verts[b]);
      const z = (A.z + B.z) / 2;
      if (pass === 0 ? z >= 0 : z < 0) continue;
      const near = nearOfZ(z);
      const breathe = st.reduceMotion ? 1 : 0.86 + 0.14 * Math.sin(t * 0.0006 + z * 3);
      ctx.strokeStyle = `rgba(206,232,247,${((0.045 + near * 0.26) * breathe).toFixed(3)})`;
      ctx.lineWidth = 0.45 + near * 0.85;
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
    }
  }

  // ③ 球面散点：给盘面一点「地形」，否则网格之间太空
  for (const v of SURF) {
    const p = p3(v);
    if (p.z < 0.02) continue;
    const near = nearOfZ(p.z);
    ctx.fillStyle = `rgba(169,207,230,${(0.09 + near * 0.30).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 0.6 + near * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // ④ 顶点光点：球面的「接点」
  for (const v of MESH.verts) {
    const p = p3(v);
    if (p.z < -0.12) continue;
    const near = nearOfZ(p.z);
    const r = 1.1 + near * 1.5;
    ctx.fillStyle = `rgba(196,226,244,${(0.07 * (0.3 + near)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${(0.30 + near * 0.65).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // ⑤ 星环：宽屏两侧本来是空的，用一圈赤道环把画幅撑满（同时也交代了球的姿态）
  {
    const RINGS: Array<[number, number, string]> = [
      [1.34, 0.12, '206,232,247'],
      [1.52, 0.09, '242,214,190'],
      [1.73, 0.06, '206,232,247'],
    ];
    for (const [k, baseAlpha, col] of RINGS) {
      const SEG = 96;
      let prev: { x: number; y: number; z: number } | null = null;
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const raw: V3 = [Math.cos(a) * k, 0, Math.sin(a) * k];
        const v = tiltV(raw);
        const p = project({ x: v[0] * R, y: v[1] * R, z: v[2] * R }, cam, true);
        if (prev) {
          const near = nearOfZ((prev.z + p.z) / 2);
          const alpha = baseAlpha * (0.25 + near * 1.1);
          ctx.strokeStyle = `rgba(${col},${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.7 + near * 1.1;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        prev = p;
      }
    }
  }

  // ⑥ 球心的荧：整颗球是她的记忆，中心得有一团恒定的暖光，不然球是空的
  {
    const c = project({ x: 0, y: 0, z: 0 }, cam, true);
    const pulse = st.reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.0011);
    const rg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, R * 0.42);
    rg.addColorStop(0, `rgba(255,242,222,${(0.16 + 0.08 * pulse).toFixed(3)})`);
    rg.addColorStop(0.38, `rgba(242,214,190,${(0.07 + 0.03 * pulse).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(242,214,190,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,250,244,${(0.55 + 0.3 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // ⑦ 边缘光：一眼认出这是个球
  const rim = project({ x: -R * 0.62, y: R * 0.66, z: -R * 0.42 }, cam, true);
  const g = ctx.createRadialGradient(rim.x, rim.y, R * 0.55, rim.x, rim.y, R * 1.25);
  g.addColorStop(0, 'rgba(207,231,243,0)');
  g.addColorStop(0.72, 'rgba(207,231,243,0.05)');
  g.addColorStop(1, 'rgba(207,231,243,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(rim.x, rim.y, R * 1.25, 0, Math.PI * 2);
  ctx.fill();
}
