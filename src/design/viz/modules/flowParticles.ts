import { registerViz } from '../registry';
import type { VizContext, VizInstance } from '../types';

/**
 * 数据流粒子带（canvas2d）
 *
 * 视觉：一串光点自左向右流动，速度与密度由"今日消息量 / token 消耗"驱动。
 * 兜底：减弱动效偏好下只画静态点；低质档减半粒子、去掉连线。
 * 用途：状态大屏底部的"系统活性带"——不抢信息，只表达"系统在呼吸"。
 */
interface FlowData {
  msg?: number;
  tokens?: number;
  __quality?: 'high' | 'medium' | 'low';
}

function create(ctx: VizContext): VizInstance {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  ctx.el.appendChild(canvas);

  const g = canvas.getContext('2d');
  let width = ctx.width;
  let height = ctx.height;
  let quality = ctx.quality;
  let data: FlowData = {};

  const dots: { x: number; y: number; v: number; r: number; a: number }[] = [];

  function particleCount() {
    if (ctx.reducedMotion) return 24;
    const base = quality === 'low' ? 26 : quality === 'medium' ? 44 : 64;
    return base;
  }

  function speed() {
    // 今日消息越多，流得越快（上限收敛，避免失控）
    const m = Math.max(0, data.msg || 0);
    return ctx.reducedMotion ? 0 : Math.min(1.6, 0.25 + Math.log10(m + 1) * 0.35);
  }

  function seed() {
    dots.length = 0;
    const n = particleCount();
    for (let i = 0; i < n; i++) {
      dots.push({
        x: Math.random() * width,
        y: Math.random() * height,
        v: 0.35 + Math.random() * 0.9,
        r: 0.6 + Math.random() * 1.5,
        a: 0.25 + Math.random() * 0.5,
      });
    }
  }

  function resize(w: number, h: number) {
    width = w;
    height = h;
    const dpr = Math.min(2, ctx.dpr);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext('2d');
    c?.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    draw(0);
  }

  function draw(dt: number) {
    if (!g) return;
    g.clearRect(0, 0, width, height);

    const sp = speed();
    const k = ctx.reducedMotion ? 0 : sp;

    for (const d of dots) {
      d.x += d.v * k * (dt / 16.7) * 3.2;
      if (d.x > width + 8) d.x = -8;

      // 光点本体（冰蓝渐变核心）
      const grad = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r * 3.2);
      grad.addColorStop(0, `rgba(201,226,255,${d.a})`);
      grad.addColorStop(0.4, `rgba(143,192,245,${d.a * 0.55})`);
      grad.addColorStop(1, 'rgba(143,192,245,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(d.x, d.y, d.r * 3.2, 0, Math.PI * 2);
      g.fill();
    }

    // 高质档才画横向细线，低质档省掉（省 fill 次数）
    if (quality === 'high' && !ctx.reducedMotion) {
      g.strokeStyle = 'rgba(143,192,245,0.06)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, height * 0.5);
      g.lineTo(width, height * 0.5);
      g.stroke();
    }
  }

  resize(width, height);

  return {
    update(d: FlowData) {
      if (d?.__quality) {
        quality = d.__quality;
        seed();
        return;
      }
      data = { ...data, ...d };
      if (ctx.reducedMotion) draw(0);
    },
    resize,
    tick(dt) {
      draw(dt);
    },
    dispose() {
      canvas.remove();
    },
  };
}

registerViz({ id: 'flow-particles', layer: 'canvas2d', accepts: ['today'], create });
