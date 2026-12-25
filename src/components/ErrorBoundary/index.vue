<template>
  <div v-if="err" class="eb">
    <div class="eb__card">
      <div class="eb__icon">!</div>
      <div class="eb__body">
        <div class="eb__title">这个区块加载失败了</div>
        <div class="eb__desc">{{ err }}</div>
        <div class="eb__acts">
          <a-button size="small" type="primary" @click="retry">重试</a-button>
          <a-button size="small" @click="reloadPage">刷新整页</a-button>
        </div>
      </div>
    </div>
  </div>
  <slot v-else />
</template>

<script lang="ts" setup>
  import { onErrorCaptured, ref } from 'vue';
  import { Button as AButton } from 'ant-design-vue';

  /**
   * 错误边界：捕获子树渲染错误，显示可重试的兜底卡片，而不是整页白屏。
   * 用法：<ErrorBoundary><RouterView /></ErrorBoundary>
   */
  const err = ref('');
  const key = ref(0);

  onErrorCaptured((e: any) => {
    const msg = String(e?.message || e || '未知错误');
    console.error('[error-boundary]', e);
    err.value = msg.slice(0, 160);
    // 阻止继续向上冒泡（避免整页被卸载成空白）
    return false;
  });

  function retry() {
    err.value = '';
    key.value += 1;
  }
  function reloadPage() {
    location.reload();
  }
</script>

<style scoped lang="less">
  .eb {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 60vh;
    padding: 24px;
  }
  .eb__card {
    display: flex;
    gap: 14px;
    max-width: 520px;
    padding: 18px 20px;
    border-radius: 12px;
    background: var(--ui-card, rgba(18, 26, 46, 0.9));
    border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.14));
  }
  .eb__icon {
    flex: 0 0 26px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 15px;
    color: #e89aa8;
    background: rgba(232, 154, 168, 0.14);
    border: 1px solid rgba(232, 154, 168, 0.4);
  }
  .eb__body {
    min-width: 0;
  }
  .eb__title {
    font-size: 14px;
    font-weight: 600;
    color: var(--ui-text, #eaf1ff);
  }
  .eb__desc {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--ui-dim, #9db0ce);
    word-break: break-all;
  }
  .eb__acts {
    margin-top: 10px;
    display: flex;
    gap: 8px;
  }
</style>
