<!--
  记忆与好感的四个区块（index.vue 拆分之十三）：事实卡 / 未完的事 / 最近对话 / 每日用量。
  只吃 stats 数据 + fmtTime/gm，usageRows 等派生量随组件搬入。
  多根组件（三段兄弟节点），父级用 v-if 挂载——v-show 挂不上 fragment。
-->
<template>
  <div class="db-grid db-grid--6-6">
    <section class="g-card">
      <div class="gm-panel__head">
        <div class="gm-panel__title">
          <i><Icon :icon="gm('memory')" :size="13" /></i>
          事实卡
          <span class="gm-panel__extra" style="margin-left: 8px">{{ stats?.cards.length ?? 0 }} 份</span>
        </div>
        <span class="gm-panel__extra">📌 为长期记住的条目</span>
      </div>
      <GEmpty v-if="!stats?.cards.length" title="她还没记住谁" desc="抽取出的事实会按人归档，重要的会被钉住" height="180px" />
      <div v-else class="lm-cards">
        <div v-for="c in stats.cards" :key="c.peer" class="lm-factcard">
          <div class="lm-factcard__head">
            <b>{{ c.name }}</b>
            <span class="lm-sub g-mono">{{ c.peer }}</span>
          </div>
          <ul>
            <li v-for="(f, i) in c.items" :key="i">
              <span class="lm-pin" :class="{ 'is-on': f.pinned }">{{ f.pinned ? '📌' : '·' }}</span>
              <span class="lm-k">{{ f.k }}</span>
              <span class="lm-v">{{ f.v }}</span>
              <span class="lm-mute">{{ f.t }}</span>
              <span class="lm-imp">{{ f.importance.toFixed(1) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="g-card">
      <div class="gm-panel__head">
        <div class="gm-panel__title">
          <i><Icon :icon="gm('clock')" :size="13" /></i>
          未完的事
          <span class="gm-panel__extra" style="margin-left: 8px">{{ stats?.loops.length ?? 0 }} 件</span>
        </div>
      </div>
      <GEmpty v-if="!stats?.loops.length" title="没有悬着的事" desc="她答应过、但还没收尾的事会留在这里" height="180px" />
      <ul v-else class="lm-loops">
        <li v-for="(l, i) in stats.loops" :key="i">
          <span class="lm-name">{{ l.name }}</span>
          <span class="lm-v">{{ l.v }}</span>
          <span v-if="l.due" class="lm-sub">{{ l.due }}</span>
        </li>
      </ul>
    </section>
  </div>

  <section class="g-card">
    <div class="gm-panel__head">
      <div class="gm-panel__title">
        <i><Icon :icon="gm('chat')" :size="13" /></i>
        最近对话
        <span class="gm-panel__extra" style="margin-left: 8px">每个会话最后 6 条</span>
      </div>
    </div>
    <GEmpty v-if="!stats?.recent.length" title="还没有聊天记录" desc="聊过之后，这里的滚动区会显示每个会话的末尾几条" height="180px" />
    <div v-else class="lm-recent">
      <div v-for="r in stats.recent" :key="r.peer" class="lm-recent__group">
        <div class="lm-recent__head">
          <b>{{ r.name }}</b>
          <span class="lm-sub g-mono">{{ r.peer }}</span>
        </div>
        <div
          v-for="(row, i) in r.rows"
          :key="i"
          class="lm-msg"
          :class="row.role === 'assistant' ? 'is-bot' : 'is-user'"
        >
          <span class="lm-msg__who">{{ row.who }}</span>
          <span class="lm-msg__text">{{ row.text }}</span>
          <span class="lm-msg__t">{{ row.t ? fmtTime(row.t) : '' }}</span>
        </div>
      </div>
    </div>
  </section>

  <section class="g-card">
    <div class="gm-panel__head">
      <div class="gm-panel__title">
        <i><Icon :icon="gm('zap')" :size="13" /></i>
        每日用量
        <span class="gm-panel__extra" style="margin-left: 8px">最近 7 天</span>
      </div>
    </div>
    <GEmpty v-if="!usageRows.length" title="还没有调用记录" desc="荧每次调模型都会记一笔，这里按天汇总 token 与次数" height="160px" />
    <ul v-else class="lm-usage">
      <li v-for="u in usageRows" :key="u.day">
        <span class="lm-usage__day">{{ u.day }}</span>
        <div class="g-bar">
          <div class="g-bar__inner" :style="{ width: usageWidth(u.tokens) }" />
        </div>
        <span class="lm-usage__num">{{ u.tokens }}<span class="lm-mute"> · {{ u.calls }} 次</span></span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { Icon } from '/@/components/Icon';
  import GEmpty from '../_shared/GEmpty.vue';

  const props = defineProps({
    stats: { type: Object, default: null },
    fmtTime: { type: Function, required: true },
    gm: { type: Function, required: true },
  });

  const usageRows = computed(() => (props.stats?.usage ?? []).slice().reverse());
  const usageMax = computed(() => Math.max(1, ...usageRows.value.map((u) => u.tokens)));

  function usageWidth(tokens: number) {
    return `${Math.max(2, Math.round((tokens / usageMax.value) * 100))}%`;
  }
</script>

<style lang="less" scoped>
  .lm-cards {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: 460px;
    overflow: auto;
  }

  .lm-factcard {
    padding: 10px 12px;
    background: var(--g-card-bg-soft);
    border: 1px dashed var(--g-card-border);
    border-radius: var(--ui-r-s);
  }

  .lm-factcard__head {
    display: flex;
    gap: 8px;
    align-items: baseline;
    margin-bottom: 6px;

    b {
      font-size: var(--ui-fs-3);
      color: var(--g-text);
    }
  }

  .lm-factcard ul {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lm-factcard li {
    display: grid;
    grid-template-columns: 18px 60px minmax(0, 1fr) auto 34px;
    gap: 8px;
    align-items: baseline;
    font-size: var(--ui-fs-2);
  }

  .lm-loops {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 460px;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;

    li {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: baseline;
      padding-bottom: 8px;
      font-size: var(--ui-fs-2);
      border-bottom: 1px dashed var(--g-card-border);

      &:last-child {
        border-bottom: none;
      }
    }
  }

  .lm-recent {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-height: 520px;
    overflow: auto;
  }

  .lm-recent__head {
    display: flex;
    gap: 8px;
    align-items: baseline;
    margin-bottom: 8px;

    b {
      font-size: var(--ui-fs-3);
      color: var(--g-text);
    }
  }

  .lm-msg {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr) 44px;
    gap: 8px;
    align-items: baseline;
    padding: 4px 0;
    font-size: var(--ui-fs-2);
  }

  .lm-msg__who {
    overflow: hidden;
    color: var(--g-text-mute);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lm-msg__text {
    color: var(--g-text-sub);
    word-break: break-all;
    white-space: pre-wrap;
  }

  .lm-msg.is-bot .lm-msg__text {
    color: var(--g-text);
  }

  .lm-msg__t {
    color: var(--g-text-mute);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .lm-usage {
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: grid;
      grid-template-columns: 92px minmax(0, 1fr) auto;
      gap: 10px;
      align-items: center;
      font-size: var(--ui-fs-2);
    }
  }

  .lm-usage__day {
    color: var(--g-text-mute);
    font-variant-numeric: tabular-nums;
  }

  .lm-usage__num {
    color: var(--g-text-sub);
    font-variant-numeric: tabular-nums;
  }
</style>
