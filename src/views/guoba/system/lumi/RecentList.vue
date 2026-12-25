<!--
  「最近记下的」（阶段 1）：按时间倒序的事实流，纯展示，没有本地状态。
-->
<template>
  <section class="mt-card">
    <div class="mt-card__hd"><b>最近记下的</b><span>按时间倒序</span></div>
    <ul class="mt-rec">
      <li v-for="r in health.recent" :key="`${r.peer}-${r.at}-${r.v}`">
        <b>{{ r.name }}</b>
        <span>{{ r.k }}：{{ r.v }}</span>
        <em>{{ r.t }}</em>
      </li>
      <li v-if="!health.recent.length" class="mt-dim">还没有记下任何东西。</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  health: any;
}>();
</script>

<style scoped>
  /* ---------- 最近 ---------- */
  .mt-rec {
    display: flex;
    flex-direction: column;
    gap: 9px;
    list-style: none;
  }
  .mt-rec li {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 11.5px;
    line-height: 1.5;
  }
  .mt-rec b {
    flex: 0 0 auto;
    font-size: var(--ui-fs-1);
    font-weight: 600;
    color: var(--ui-accent);
  }
  .mt-rec span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--g-text-sub, #31465c);
  }
  .mt-rec em {
    flex: 0 0 auto;
    font-style: normal;
    font-size: var(--ui-fs-1);
    font-family: Consolas, monospace;
    color: var(--g-text-mute, var(--ui-dim-2));
  }
</style>
