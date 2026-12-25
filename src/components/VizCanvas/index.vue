<template>
  <div ref="host" class="viz" :style="{ height }">
    <img v-if="failed && fallback" class="viz__fallback" :src="fallback" alt="" />
  </div>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { getViz } from '/@/design/viz/registry';
  import { attachViz, currentQuality } from '/@/design/viz/scheduler';
  import type { VizInstance } from '/@/design/viz/types';
  import { useRootSetting } from '/@/hooks/setting/useRootSetting';
  import { ThemeEnum } from '/@/enums/appEnum';

  /**
   * 可视化挂载器：尺寸 / DPR / 可见性 / 降质 / 降级 / 销毁，一处写好全站共享。
   * 用法：<VizCanvas viz="flow-particles" :data="{ msg, tokens }" fallback="..." />
   */
  const props = withDefaults(
    defineProps<{
      viz: string;
      data?: any;
      /** webgl/canvas 不可用时的静态兜底图 */
      fallback?: string;
      height?: string;
    }>(),
    { height: '100%' },
  );

  const host = ref<HTMLDivElement | null>(null);
  const failed = ref(false);
  let inst: VizInstance | null = null;
  let handle: ReturnType<typeof attachViz> | null = null;
  let ro: ResizeObserver | null = null;
  let io: IntersectionObserver | null = null;

  const { getDarkMode } = useRootSetting();
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

  function ctxOf(w: number, h: number) {
    return {
      el: host.value as HTMLElement,
      width: Math.max(1, w),
      height: Math.max(1, h),
      dpr: Math.min(2, window.devicePixelRatio || 1),
      theme: getDarkMode.value === ThemeEnum.DARK ? 'dark' : 'light',
      reducedMotion,
      quality: currentQuality(),
    } as const;
  }

  onMounted(() => {
    const mod = getViz(props.viz);
    if (!mod || !host.value) {
      failed.value = true;
      return;
    }
    try {
      const rect = host.value.getBoundingClientRect();
      inst = mod.create(ctxOf(rect.width, rect.height));
      handle = attachViz(inst);
      if (props.data) inst.update?.(props.data);

      // 尺寸变化（卡片伸缩、窗口缩放）
      ro = new ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        if (box) inst?.resize?.(box.width, box.height);
      });
      ro.observe(host.value);

      // 移出视口就暂停，省 CPU/GPU
      io = new IntersectionObserver((entries) => {
        handle?.setVisible(!!entries[0]?.isIntersecting);
      });
      io.observe(host.value);
    } catch (e) {
      console.error('[viz] create failed', e);
      failed.value = true;
    }
  });

  watch(
    () => props.data,
    (d) => {
      if (d && inst) inst.update?.(d);
    },
    { deep: true },
  );

  onBeforeUnmount(() => {
    io?.disconnect();
    ro?.disconnect();
    handle?.detach();
    try {
      inst?.dispose();
    } catch {
      /* 忽略销毁异常 */
    }
    inst = null;
    handle = null;
  });
</script>

<style scoped lang="less">
  .viz {
    position: relative;
    width: 100%;
    overflow: hidden;
  }
  .viz__fallback {
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.85;
  }
</style>
