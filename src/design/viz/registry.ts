import type { VizModule } from './types';

/**
 * 可视化模块注册表
 *
 * 模块文件顶部调用 registerViz()（副作用注册），页面只写 viz id：
 *   import '/@/design/viz/modules/flow-particles';
 *   <VizCanvas viz="flow-particles" />
 */
const pool = new Map<string, VizModule>();

export function registerViz(mod: VizModule) {
  if (!mod?.id) throw new Error('[viz] module requires an id');
  pool.set(mod.id, mod);
}

export function getViz(id: string): VizModule | undefined {
  return pool.get(id);
}

export function listViz(): string[] {
  return [...pool.keys()];
}
