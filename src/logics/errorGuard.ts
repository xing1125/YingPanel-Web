/**
 * 全局错误兜底
 *
 * 目的：不再"白屏 + 只能看控制台"。
 * - window error / unhandledrejection：顶部出现一条中文提示条（含"重新加载"），
 *   即便 Vue 整个崩了也能显示——因为它不依赖 Vue。
 * - chunk 加载失败交给部署自愈脚本（index.html 里），这里跳过避免重复提示。
 */
let bannerShown = false;

function showBanner(message: string) {
  if (bannerShown || typeof document === 'undefined') return;
  bannerShown = true;
  try {
    const box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = [
      'position:fixed',
      'left:50%',
      'top:14px',
      'transform:translateX(-50%)',
      'z-index:2147483000',
      'display:flex',
      'align-items:center',
      'gap:12px',
      'max-width:min(680px, calc(100vw - 32px))',
      'padding:10px 14px',
      'border-radius:10px',
      'background:#2a1d24',
      'border:1px solid rgba(232,154,168,.55)',
      'box-shadow:0 10px 30px rgba(0,0,0,.35)',
      'font:12.5px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif',
      'color:#f4dde2',
    ].join(';');
    const text = document.createElement('span');
    text.textContent = `页面出了点问题：${message}（已记录）`;
    text.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    const retry = document.createElement('a');
    retry.textContent = '重新加载';
    retry.style.cssText = 'color:#8fc0f5;cursor:pointer;white-space:nowrap;text-decoration:none';
    retry.addEventListener('click', () => location.reload());
    const close = document.createElement('span');
    close.textContent = '×';
    close.style.cssText = 'margin-left:2px;cursor:pointer;opacity:.6;font-size:15px;line-height:1';
    close.addEventListener('click', () => box.remove());
    box.append(text, retry, close);
    document.body.appendChild(box);
  } catch {
    /* 兜底本身失败就放弃，绝不二次抛出 */
  }
}

/** 噪声过滤：这些不是真故障，静默 */
function isNoise(msg: string) {
  return /ResizeObserver|Script error|webkitExitFullscreen|请求被取消|aborted/i.test(msg);
}

export function setupErrorGuard() {
  if (typeof window === 'undefined') return;

  window.addEventListener('error', (e: ErrorEvent) => {
    const msg = String(e?.message || '未知错误');
    if (isNoise(msg)) return;
    // chunk 404 由部署自愈脚本负责刷新，这里不重复打扰
    if (/Loading chunk|dynamically imported|Failed to fetch dynamically/i.test(msg)) return;
    // 资源加载失败（img/script 404）不弹条，避免噪音
    const target = e?.target as HTMLElement | null;
    if (target && target !== (window as any) && (target as any).tagName) return;
    console.error('[error-guard]', e?.error || msg);
    showBanner(msg.slice(0, 90));
  });

  window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
    const reason: any = (e as any)?.reason;
    const msg = String(reason?.message || reason || '异步任务失败');
    if (isNoise(msg)) return;
    if (/Loading chunk|dynamically imported|Failed to fetch dynamically/i.test(msg)) return;
    console.error('[error-guard]', reason);
    showBanner(msg.slice(0, 90));
  });
}
