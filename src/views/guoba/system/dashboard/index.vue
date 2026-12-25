<template>
  <div class="g-page db-redirect">
    <div class="db-redirect__box">
      <b>数据总览已并入首页</b>
      <span>趋势区间、群 / 用户排行、缓存分布与插件体量都挪到首页了。</span>
      <em>正在跳转…</em>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted } from 'vue';
  import { useRouter } from 'vue-router';

  /**
   * 2026-11-05：数据总览与首页合并（用户要求「合并 + 重新排版 + 用上可视化底座」）。
   * 这里只保留一个软跳转，老书签 / 直接输 URL / 旧的面包屑入口都不会落到 404。
   * 原页面完整备份在 index.vue.bak-merged，需要回退时复制回来即可。
   */
  defineOptions({ name: 'Dashboard' });

  const router = useRouter();
  onMounted(() => {
    const t = setTimeout(() => router.replace('/home'), 600);
    setTimeout(() => clearTimeout(t), 5000);
  });
</script>

<style scoped lang="less">
  .db-redirect {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 40vh;
  }
  .db-redirect__box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 18px 22px;
    border-radius: 12px;
    border: 1px solid rgba(150, 180, 235, 0.14);
    background: var(--ui-card, rgba(18, 26, 46, 0.8));
    b {
      font-size: 15px;
      color: var(--ui-text, #eaf1ff);
    }
    span {
      font-size: 12px;
      color: var(--ui-dim, #9db0ce);
    }
    em {
      font-style: normal;
      font-size: 11px;
      color: var(--ui-accent, #8fc0f5);
    }
  }
</style>
