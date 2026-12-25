import type { VizInstance, VizQuality } from './types';

/**
 * 单 RAF 调度器：全站所有可视化共用一个 requestAnimationFrame
 *
 * 为什么必须集中：
 * - 每张卡各开 RAF，页面一多就互相抢主线程（现有记忆星图、驾驶舱动画都是各开各的）
 * - 集中后才能做两件全局策略：看不见就不算、卡了自动降质
 */
interface Entry {
  inst: VizInstance;
  visible: boolean;
}

const entries = new Set<Entry>();
const fpsWindow: number[] = [];
let raf = 0;
let last = 0;
let quality: VizQuality = 'high';

function loop(now: number) {
  const dt = Math.min(64, now - last || 16);
  last = now;

  // 性能采样（保留最近 90 帧 ≈ 1.5s）
  fpsWindow.push(1000 / Math.max(1, dt));
  if (fpsWindow.length > 90) fpsWindow.shift();
  if (fpsWindow.length >= 60) {
    const avg = fpsWindow.reduce((a, b) => a + b, 0) / fpsWindow.length;
    if (avg < 45 && quality !== 'low') {
      quality = quality === 'high' ? 'medium' : 'low';
      // 通知所有实例降质（模块自行决定减粒子/降分辨率）
      entries.forEach((e) => {
        try {
          e.inst.update?.({ __quality: quality });
        } catch {
          /* 单实例异常不影响其它场景 */
        }
      });
    }
  }

  entries.forEach((e) => {
    if (!e.visible) return;
    try {
      e.inst.tick?.(dt);
    } catch (err) {
      // 一个场景炸了不能拖垮整页：摘掉它并记录
      console.error('[viz] scene tick failed, detached', err);
      entries.delete(e);
    }
  });

  raf = entries.size ? requestAnimationFrame(loop) : 0;
}

function ensureRunning() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(loop);
}

/** 挂入调度器；返回句柄用于控制可见性与摘除 */
export function attachViz(inst: VizInstance) {
  const entry: Entry = { inst, visible: true };
  entries.add(entry);
  ensureRunning();
  return {
    setVisible(v: boolean) {
      entry.visible = v;
    },
    detach() {
      entries.delete(entry);
      if (!entries.size && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
  };
}

/** 当前质量档（模块创建时读取，运行中通过 update({__quality}) 收到变更） */
export function currentQuality() {
  return quality;
}
