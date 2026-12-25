<!--
  「记忆与素材」卡的内层（index.vue 拆分第一例）。
  index.vue 的 style 是 lang="less" scoped，拆出来的元素拿不到父组件的 scope，
  所以样式必须跟着走——这条在拆 MemoryTab 时已经踩过一次。
-->
<template>
  <div class="lm-metrics">
    <div v-for="m in cards" :key="m.label" class="lm-metric">
      <span>{{ m.label }}</span>
      <b>{{ m.value }}</b>
      <em>{{ m.foot }}</em>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  cards: any[];
}>();
</script>

<!-- .lm-metrics / .lm-metric 已提到 tokens.css 全局：日记 tab 里还有两处在用 -->
