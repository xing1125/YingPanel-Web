/**
 * 可视化模块契约（I0 底座）
 *
 * 加一个新效果 = 写一个 VizModule + registerViz()，页面里 <VizCanvas viz="id" /> 即可。
 * 每个模块只关心"怎么画"——尺寸、DPR、可见性、降级、销毁由 VizCanvas + 调度器统一处理。
 */
export type VizLayer = 'css' | 'canvas2d' | 'echarts' | 'webgl';

export type VizQuality = 'high' | 'medium' | 'low';

export interface VizContext {
  /** 挂载容器（已按 DPR 设置好宽高） */
  el: HTMLElement;
  width: number;
  height: number;
  /** 已按性能预算裁剪（≤2） */
  dpr: number;
  theme: 'dark' | 'light';
  /** 系统"减弱动效"偏好：为 true 时模块必须画静态帧 */
  reducedMotion: boolean;
  quality: VizQuality;
}

export interface VizInstance {
  /** 数据更新（节流后调用，不必每帧处理） */
  update?(data: any): void;
  /** 容器尺寸变化 */
  resize?(width: number, height: number): void;
  /** 需要逐帧的模块实现这个（由调度器统一驱动） */
  tick?(dt: number): void;
  /** 卸载时释放 GPU/CPU 资源（3D 必须实现） */
  dispose(): void;
}

export interface VizModule<D = any> {
  id: string;
  layer: VizLayer;
  /** 声明数据依赖字段，便于以后统一取数时按需订阅 */
  accepts?: string[];
  create(ctx: VizContext): VizInstance;
}
