import { registerViz } from '../registry';
import type { VizContext, VizInstance } from '../types';

/**
 * 记忆宇宙（webgl / three.js）
 *
 * 把记忆星图升维成一颗可旋转的"宇宙"：节点=记忆/人物，连线=共现。
 * - three 用 dynamic import，不进主包（只在切到「宇宙」模式时下载）
 * - 低质档：不画连线、节点减半、关闭抗锯齿
 * - 销毁：geometry / material / texture / renderer 全部释放（3D 最容易漏）
 */
interface MemNode {
  id: string;
  name: string;
  cat?: number;
  raw?: { v?: string; msgs?: number; facts?: number };
}
interface MemGraph {
  nodes?: MemNode[];
  links?: { source: string; target: string }[];
  categories?: string[];
}

const PALETTE = [0x8fc0f5, 0xf2c9b8, 0x37d6c8, 0xa9b8f0, 0xc9a9e8, 0xe89aa8];

/** 稳定的伪随机：同一个 id 永远落在同一位置，刷新不跳 */
function hash01(str: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** 球面均匀分布（Fibonacci sphere）：点不结团、看上去像星云 */
function fibSphere(i: number, n: number) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (i / Math.max(1, n - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = golden * i;
  return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r };
}

function glowTexture(THREE: any) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(201,226,255,0.75)');
  grad.addColorStop(1, 'rgba(143,192,245,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function create(ctx: VizContext): VizInstance {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;inset:0';
  ctx.el.appendChild(host);

  let width = ctx.width;
  let height = ctx.height;
  let quality = ctx.quality;

  let ready = false;
  let pending: MemGraph | null = null;
  let dead = false;

  let THREE: any = null;
  let renderer: any = null;
  let scene: any = null;
  let camera: any = null;
  let controls: any = null;
  let points: any = null;
  let lines: any = null;
  let tex: any = null;
  let radius = 230;

  function clearObjects() {
    [points, lines].forEach((obj) => {
      if (!obj) return;
      scene?.remove(obj);
      obj.geometry?.dispose?.();
      if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose?.());
      else obj.material?.dispose?.();
    });
    points = null;
    lines = null;
  }

  function build(graph: MemGraph) {
    if (!ready || !scene) return;
    clearObjects();

    const all = (graph.nodes ?? []).filter((n) => n?.id);
    const cap = quality === 'low' ? 420 : quality === 'medium' ? 800 : 1400;
    const nodes = all.slice(0, cap);
    if (!nodes.length) return;

    const pos = new Float32Array(nodes.length * 3);
    const col = new Float32Array(nodes.length * 3);
    const sizes = new Float32Array(nodes.length);
    const index = new Map<string, number>();

    nodes.forEach((n, i) => {
      const dir = fibSphere(i, nodes.length);
      // 体积分布：不是薄壳，而是"越重要的记忆越靠内"的球体填充
      // 人节点按名下事实条数定分量（与星轨视图「星的大小=事实条数」同口径）
      const mass = n.cat === 0 ? Number((n.raw as any)?.factCount ?? 1) : (n.raw?.msgs ?? n.raw?.facts ?? 1);
      const weight = Math.min(1, Math.log10(mass + 1) / 1.6);
      const r = radius * (0.38 + 0.62 * (1 - weight)) * (0.85 + hash01(n.id, 7) * 0.3);
      // 宽画布上横向铺开（记忆页是 1566×560 的超宽比例）
      const spreadX = Math.min(1.75, Math.max(0.9, (width / Math.max(1, height)) * 0.62));
      pos[i * 3] = dir.x * r * spreadX;
      pos[i * 3 + 1] = dir.y * r * 0.82;
      pos[i * 3 + 2] = dir.z * r;
      index.set(n.id, i);

      const c = new THREE.Color(PALETTE[(n.cat ?? Math.floor(hash01(n.id) * PALETTE.length)) % PALETTE.length]);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;

      // 消息多的点更大：有分量的记忆更亮
      const w = Math.min(3, Math.log10(mass + 1));
      sizes[i] = 5 + w * 3.2;
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.PointsMaterial({
      size: 12,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    // 每点尺寸差异（用 shader 改 size 属性更准，这里用简单方案：整体大小 + alpha 混合已够看）
    points = new THREE.Points(geo, mat);
    scene.add(points);

    // 连线：低质档直接跳过
    if (quality !== 'low' && Array.isArray(graph.links) && graph.links.length) {
      const seg: number[] = [];
      const maxLinks = quality === 'low' ? 0 : 2400;
      let used = 0;
      for (const l of graph.links) {
        const a = index.get(l.source);
        const b = index.get(l.target);
        if (a == null || b == null) continue;
        seg.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
        if (++used >= maxLinks) break;
      }
      if (seg.length) {
        const lgeo = new THREE.BufferGeometry();
        lgeo.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
        const lmat = new THREE.LineBasicMaterial({ color: 0x8fc0f5, transparent: true, opacity: 0.22 });
        lines = new THREE.LineSegments(lgeo, lmat);
        scene.add(lines);
      }
    }
  }

  (async () => {
    try {
      THREE = await import('three');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      if (dead) return;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(52, Math.max(0.2, width / height), 1, 4000);
      camera.position.set(0, 40, radius * 1.75);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: quality !== 'low',
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(2, ctx.dpr));
      renderer.setSize(width, height);
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
      host.appendChild(renderer.domElement);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 160;
      controls.maxDistance = radius * 5;
      controls.autoRotate = !ctx.reducedMotion;
      controls.autoRotateSpeed = 0.55;

      tex = glowTexture(THREE);

      ready = true;
      if (pending) build(pending);
    } catch (e) {
      console.error('[viz] memory-universe init failed', e);
    }
  })();

  return {
    update(d: MemGraph & { __quality?: string }) {
      if (d?.__quality) {
        quality = d.__quality as any;
        if (ready && pending) build(pending);
        return;
      }
      pending = d;
      if (ready) build(d);
    },
    resize(w: number, h: number) {
      width = w;
      height = h;
      if (!ready) return;
      camera.aspect = Math.max(0.2, w / h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    },
    tick() {
      if (!ready) return;
      controls.update();
      renderer.render(scene, camera);
    },
    dispose() {
      dead = true;
      clearObjects();
      try {
        controls?.dispose?.();
        tex?.dispose?.();
        renderer?.dispose?.();
        renderer?.domElement?.remove?.();
        scene?.clear?.();
      } catch {
        /* 忽略销毁异常 */
      }
      host.remove();
    },
  };
}

registerViz({ id: 'memory-universe', layer: 'webgl', accepts: ['memory'], create });
