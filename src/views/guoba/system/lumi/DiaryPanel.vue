<!--
  日记（index.vue 拆分第五例）。纯展示：篇数/字数/规则说明 + 正文列表。
  长期记忆副库是同一 tab 的第二张卡，暂留父级。
-->
<template>
<section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('edit')" :size="13" /></i>
      日记
      <span class="gm-panel__extra" style="margin-left: 8px">{{ diaryData?.total ?? 0 }} 篇</span>
    </div>
    <span class="gm-panel__extra">第一人称 · 只写没说出口的那半句 · 次日第一次活动才补写 · 留 {{ diaryData?.keepDays ?? '—' }} 天</span>
  </div>

  <div v-if="diaryData" class="lm-metrics">
    <div v-for="m in diaryCards" :key="m.label" class="lm-metric">
      <span>{{ m.label }}</span>
      <b>{{ m.value }}</b>
      <em>{{ m.foot }}</em>
    </div>
  </div>

  <div v-if="diaryData && !diaryData.enabled" class="lm-note is-warn">
    <Icon :icon="gm('warning')" :size="13" />
    <span>日记已关闭（diary.enabled: false）：不写，也不注入上下文。</span>
  </div>

  <ul v-if="diaryRows.length" class="lm-diary">
    <li v-for="d in diaryRows" :key="d.day" class="lm-diary__item">
      <div class="lm-diary__date">
        <b>{{ d.label || d.day }}</b>
        <em>{{ d.day }}</em>
      </div>
      <div class="lm-diary__body">
        <p>{{ d.text }}</p>
        <div class="lm-diary__meta">
          {{ d.chars }} 字<template v-if="d.at"> · {{ fmtStamp(d.at) }}</template>
          <template v-if="d.quiet"> · <b class="lm-diary__quiet">安静的一天</b></template>
          <template v-if="d.editedBy === 'panel'"> · 已人工修订</template>
          <button type="button" class="lm-diary__edit" @click="$emit('edit', d)">改这一篇</button>
        </div>
      </div>
    </li>
  </ul>
  <GEmpty
    v-else
    title="还没写过日记"
    :desc="
      diaryData && diaryData.enabled === false
        ? '先在插件配置里把 diary.enabled 打开'
        : '次日她第一次说话时补写昨天；昨天不足 6 条消息就不写（写了也是流水账）'
    "
    height="200px"
  />
</section>
</template>

<script setup lang="ts">
import { Icon } from '/@/components/Icon';
import GEmpty from '../_shared/GEmpty.vue';

defineProps<{
  diaryData: any;
  diaryCards: any[];
  diaryRows: any[];
  fmtStamp: (ts: any) => string;
  gm: (k: string) => string;
}>();
</script>

<style lang="less" scoped>
  .lm-diary {
    display: flex;
    flex-direction: column;
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
  }
  .lm-diary__item {
    display: flex;
    gap: 16px;
    padding: 14px 2px;
    border-top: 1px solid var(--g-card-border);

    &:first-child {
      border-top: none;
    }
  }
  .lm-diary__date {
    display: flex;
    flex: 0 0 76px;
    flex-direction: column;
    gap: 2px;
    padding-top: 2px;

    b {
      font-size: var(--ui-fs-3);
      font-weight: 600;
      color: var(--g-text);
    }

    em {
      font-size: var(--ui-fs-1);
      font-style: normal;
      font-variant-numeric: tabular-nums;
      color: var(--g-text-mute);
    }
  }
  .lm-diary__body {
    flex: 1;
    min-width: 0;

    p {
      margin: 0;
      font-size: var(--ui-fs-3);
      line-height: 1.8;
      color: var(--g-text);
      white-space: pre-wrap;
      word-break: break-word;
    }
  }
  .lm-diary__meta {
    margin-top: 6px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }
  .lm-diary__quiet {
    color: #7fa3c2;
    font-weight: 600;
  }
  .lm-diary__edit {
    margin-left: 8px;
    border: 0;
    background: transparent;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    cursor: pointer;
    &:hover { color: #cfe4f5; text-decoration: underline; }
  }
</style>
