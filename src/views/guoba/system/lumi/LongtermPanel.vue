<!--
  长期记忆副库（index.vue 拆分第六例）。日记 tab 的第二张卡：
  副库只追加不删，所以这里展示的是「被顶掉 / 弃用 / 钉住」的账。
-->
<template>
<section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('database')" :size="13" /></i>
      长期记忆
      <span class="gm-panel__extra" style="margin-left: 8px">{{ longtermData?.total ?? 0 }} 条 · {{ longtermData?.peers ?? 0 }} 个会话</span>
    </div>
    <span class="gm-panel__extra">
      副库只追加不删<span v-if="longtermData?.sampled"> · 原因按尾部 {{ longtermData.counted }} 条取样</span>
    </span>
  </div>

  <div v-if="longtermData" class="lm-metrics">
    <div v-for="m in longtermCards" :key="m.label" class="lm-metric">
      <span>{{ m.label }}</span>
      <b>{{ m.value }}</b>
      <em>{{ m.foot }}</em>
    </div>
  </div>

  <div v-if="longtermFiles.length" class="lm-lt">
    <div v-for="f in longtermFiles" :key="f.file" class="lm-lt__row">
      <div class="lm-lt__head">
        <div class="lm-lt__who">
          <b>{{ f.name }}</b>
          <span class="lm-tag" :class="f.scene === 'group' ? 'is-blue' : 'is-violet'">{{ f.scene === 'group' ? '群成员' : '私聊' }}</span>
          <em v-if="f.group" class="lm-mute">{{ f.group }}</em>
          <span class="g-mono lm-mute lm-lt__peer">{{ f.peer }}</span>
        </div>
        <div class="lm-lt__num">
          <b>{{ f.rows }}</b>
          <span>条</span>
          <em v-if="f.sampled">（原因统计 {{ f.counted }} 条）</em>
        </div>
      </div>
      <div class="lm-lt__bar">
        <span class="lm-rsn is-evicted">顶掉 {{ f.reasons.evicted }}</span>
        <span class="lm-rsn is-dropped">弃用 {{ f.reasons.dropped }}</span>
        <span class="lm-rsn is-pinned">钉住 {{ f.reasons.pinned }}</span>
        <span v-if="f.reasons.other" class="lm-rsn">其他 {{ f.reasons.other }}</span>
        <span class="lm-mute lm-lt__time">{{ f.lastAt ? fmtStamp(f.lastAt) : '—' }}</span>
      </div>
      <ul v-if="f.sample.length" class="lm-lt__sample">
        <li v-for="(s, i) in f.sample" :key="i">
          <span class="lm-mute">{{ s.day }}</span>
          <span class="lm-k">{{ s.k }}</span>
          <span class="lm-v">{{ s.v }}</span>
          <span class="lm-rsn" :class="`is-${s.reason}`">{{ reasonLabel(s.reason) }}</span>
        </li>
      </ul>
    </div>
  </div>
  <GEmpty
    v-else
    title="副库还是空的"
    desc="事实卡上的条目被顶掉、被荧丢掉，或主人手动钉住时才会归档；这里只追加，不删"
    height="200px"
  />
</section>
</template>

<script setup lang="ts">
import { Icon } from '/@/components/Icon';
import GEmpty from '../_shared/GEmpty.vue';

defineProps<{
  longtermData: any;
  longtermCards: any[];
  longtermFiles: any[];
  gm: (k: string) => string;
  fmtStamp: (ts: any) => string;
}>();

/* 归档原因 → 中文标签（模板直接引用过但此前未定义，一渲染就崩） */
const REASON_LB: Record<string, string> = {
  evicted: '顶掉',
  dropped: '弃用',
  pinned: '钉住',
};
const reasonLabel = (r: any) => REASON_LB[String(r || '')] ?? String(r || '归档');
</script>

<style lang="less" scoped>
  .lm-lt {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 14px;
  }
  .lm-lt__row {
    padding: 12px 14px;
    background: var(--g-hover);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-m);
  }
  .lm-lt__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .lm-lt__who {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;

    b {
      font-size: var(--ui-fs-3);
      color: var(--g-text);
    }
  }
  .lm-lt__peer {
    font-size: var(--ui-fs-1);
  }
  .lm-lt__num {
    display: flex;
    flex: 0 0 auto;
    align-items: baseline;
    gap: 4px;

    b {
      font-size: 18px;
      font-variant-numeric: tabular-nums;
      color: var(--g-text);
    }

    span {
      font-size: var(--ui-fs-1);
      color: var(--g-text-sub);
    }

    em {
      font-size: var(--ui-fs-1);
      font-style: normal;
      color: var(--g-text-mute);
    }
  }
  .lm-lt__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
    font-size: var(--ui-fs-1);
  }
  .lm-lt__time {
    margin-left: auto;
  }
  .lm-lt__sample {
    margin: 8px 0 0;
    padding: 8px 0 0;
    list-style: none;
    border-top: 1px dashed var(--g-card-border);

    li {
      display: flex;
      gap: 8px;
      padding: 3px 0;
      font-size: var(--ui-fs-2);
      line-height: 1.6;

      .lm-v {
        flex: 1;
        min-width: 0;
        color: var(--g-text);
        word-break: break-word;
      }
    }
  }
</style>
