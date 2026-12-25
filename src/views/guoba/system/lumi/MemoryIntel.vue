<!--
  「她记得谁」（阶段 1）：每人一枚 chip，带事实数与未完的事。
  最多露 14 个，剩下的压成一句「另有 N 人 · 一条都没有」。
-->
<template>
  <section class="mt-card">
    <div class="mt-card__hd">
      <b>她记得谁</b>
      <span>{{ health.peers.withMemory }} 人有记忆 / {{ health.peers.total }} 人出现过</span>
    </div>
    <div class="mt-chips">
      <span v-for="r in health.rows.slice(0, 14)" :key="r.peer" class="mt-chip">
        <b>{{ r.name }}</b>
        <em>{{ r.facts }}条<template v-if="r.loops"> · {{ r.loops }}事</template></em>
      </span>
      <span v-if="health.peers.empty" class="mt-chip is-dim">
        <em>另有 {{ health.peers.empty }} 人 · 一条都没有</em>
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  health: any;
}>();
</script>

<style scoped>
  /* ---------- 人 ---------- */
  .mt-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  .mt-chip {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 10px 6px 9px;
    border-radius: var(--ui-r-s);
    background: var(--mt-faint);
    border: 1px solid var(--mt-line-soft);
    font-size: var(--ui-fs-2);
    color: var(--g-text-sub, #31465c);
  }
  .mt-chip b {
    font-weight: 600;
    color: var(--ui-accent);
  }
  .mt-chip em {
    font-style: normal;
    font-size: var(--ui-fs-1);
    font-family: Consolas, monospace;
    color: var(--g-text-mute, #93a4b6);
  }
  .mt-chip.is-dim {
    opacity: 0.55;
  }
</style>
