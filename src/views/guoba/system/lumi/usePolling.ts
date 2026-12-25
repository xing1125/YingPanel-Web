import { onUnmounted, ref } from 'vue';

/**
 * usePolling —— 可见性感知的轮询（阶段 2 数据层统一）
 *
 * - tab 隐藏时不发请求；回到可见立即补跑一轮并恢复节奏
 * - 连续失败按 ×1.5 退避（封顶 5 倍间隔），成功即复位
 * - fn 未返回前跳过下一轮，防并发堆积；组件卸载自动停止
 *
 * 用法：usePolling(pullMetrics, 60_000); usePolling(pullLive, 10_000);
 * 注意：fn 抛错才会计数退避，失败处理（提示/保留旧值）由 fn 自己做。
 */
export function usePolling(fn: () => Promise<void>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | 0 = 0;
  let running = false;
  let stopped = false;
  /** 连续失败次数（调用方可用来展示「降级中」横幅） */
  const fails = ref(0);

  function reschedule() {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(tick, Math.min(ms * Math.pow(1.5, fails.value), ms * 5));
  }

  async function tick() {
    if (stopped || running) return;
    if (document.hidden) return reschedule();
    running = true;
    try {
      await fn();
      fails.value = 0;
    } catch {
      fails.value += 1;
    }
    running = false;
    reschedule();
  }

  function onVisibility() {
    // 回到可见：立即补跑一轮（fn 在跑就跳过，由它在收尾时排下一轮）
    if (!stopped && !document.hidden) tick();
  }

  document.addEventListener('visibilitychange', onVisibility);
  reschedule();

  function stop() {
    stopped = true;
    if (timer) clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  }

  onUnmounted(stop);
  return { fails, stop };
}
