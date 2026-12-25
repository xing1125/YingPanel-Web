<template>
  <div class="g-page db-redirect">
    <div class="db-redirect__box">
      <b>状态大屏已并入总首页</b>
      <span>运行核心、系统与信号、波场 3D 活跃塔、在线账号都挪到首页了。</span>
      <em>正在跳转…</em>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted } from 'vue';
  import { useRouter } from 'vue-router';

  /**
   * 2026-11-06：状态大屏与总首页合并（数据重合度高，独有板块全部上位）。
   * 软跳转保底，老书签 / 菜单入口不落 404。
   * 原页面完整备份在 index.vue.bak-screen，需要回退时复制回来即可。
   */
  defineOptions({ name: 'ScreenRedirect' });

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
      color: var(--ui-accent, #4de8c2);
    }
  }
</style>
