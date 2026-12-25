<!--
  自检（index.vue 拆分第二例）。与「#荧 自检」同一套判断：
  上方是 ok/warn/err 三段汇总，中间是逐项检查，下面才是元信息。
  纯展示组件——只吃 overview，不自己发请求。
-->
<template>
  <section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('pulse')" :size="13" /></i>
      自检
      <span class="gm-panel__extra" style="margin-left: 8px">与「#荧 自检」同一套判断</span>
    </div>
    <div class="lm-sum">
      <span class="g-chip lm-sum__item is-ok">{{ okCount }} 正常</span>
      <span v-if="warnCount" class="g-chip lm-sum__item is-warn">{{ warnCount }} 待处理</span>
      <span v-if="errCount" class="g-chip lm-sum__item is-error">{{ errCount }} 异常</span>
    </div>
  </div>

  <div v-if="loading && !overview" class="lm-skel">
    <div v-for="i in 6" :key="i" class="g-skeleton g-skeleton--text" />
  </div>
  <ul v-else-if="overview" class="lm-checks">
    <li v-for="c in overview.checks" :key="c.key" class="lm-check" :class="`is-${c.level}`">
      <span class="lm-check__icon"><Icon :icon="gm(levelIcon(c.level))" :size="13" /></span>
      <span class="lm-check__label">{{ c.label }}</span>
      <span class="lm-check__detail">{{ c.detail }}</span>
    </li>
  </ul>
  <GEmpty v-else title="还没读到数据" desc="检查 bot 是否在运行，或点右上角「刷新」重试" />

  <!-- 告状发不出去时留的底（reports.json），有积压才出现 -->
  <div v-if="overview?.notify?.pending" class="lm-reports">
    <div class="lm-reports__head">
      <span class="lm-reports__title">未送达的告状</span>
      <span class="lm-reports__meta">
        {{ overview.notify.pending }} 条 · 留 {{ overview.notify.ttlDays }} 天 / 最多 {{ overview.notify.max }} 条
      </span>
    </div>
    <ul class="lm-reports__list">
      <li v-for="(r, i) in overview.notify.items.slice(0, 6)" :key="i" class="lm-reports__row">
        <span class="lm-reports__where">
          {{ r.scene === 'group' ? r.groupName || r.peerId || '群里' : '私聊' }}
        </span>
        <span class="lm-reports__quote" :title="r.quote">「{{ r.quote }}」</span>
        <span class="lm-reports__at">{{ fmtStamp(r.at) }}</span>
      </li>
    </ul>
    <p class="lm-reports__hint">
      这些是当时没发出去的。等主人下次私聊，她会自己提一句，提完就从这里消失。
    </p>
  </div>

  <div v-if="overview" class="lm-meta">
    <div class="lm-meta__row"><span>数据目录</span><b class="g-mono">{{ overview.cfg.dataDir }}</b></div>
    <div class="lm-meta__row"><span>群内唤醒</span><b>{{ overview.cfg.groupWake }}（翻牌率 {{ pct(overview.cfg.wakeProbability) }}）</b></div>
    <div class="lm-meta__row"><span>投递方式</span><b>{{ overview.cfg.delivery }}</b></div>
    <div class="lm-meta__row"><span>上下文</span><b>{{ overview.cfg.historyLimit }} 轮 · 单条上限 {{ overview.cfg.maxChars }} 字</b></div>
    <div class="lm-meta__row"><span>主动开口</span><b>{{ proactiveText }}</b></div>
    <div class="lm-meta__row">
      <span>群动静</span>
      <b v-if="overview.notify?.ambient.enabled">
        {{ overview.notify.ambient.hours }} 小时内 · 最多 {{ overview.notify.ambient.groups }} 群 × {{ overview.notify.ambient.lines }} 行
      </b>
      <b v-else>关着（私聊时她看不到群里在聊什么）</b>
    </div>
    <div class="lm-meta__row"><span>模型链</span><b class="g-mono">{{ chainText }}</b></div>
  </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Icon } from '/@/components/Icon';
import GEmpty from '../_shared/GEmpty.vue';

const props = defineProps<{
  overview: any;
  loading: boolean;
  fmtStamp: (ts: any) => string;
  pct: (n: any) => string;
  gm: (k: string) => string;
  levelIcon: (level: string) => string;
  proactiveText: string;
  chainText: string;
}>();

const okCount = computed(() => (props.overview?.checks ?? []).filter((c: any) => c.level === 'ok').length);
const warnCount = computed(() => (props.overview?.checks ?? []).filter((c: any) => c.level === 'warn').length);
const errCount = computed(() => (props.overview?.checks ?? []).filter((c: any) => c.level === 'error').length);

</script>

<style lang="less" scoped>
  .lm-reports {
    margin-top: 12px;
    padding: 10px 12px;
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-s);

    &__head {
      display: flex;
      gap: 10px;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    &__title {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--g-amber);
    }

    &__meta {
      font-size: 11.5px;
      color: var(--g-text-mute);
    }

    &__list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    &__row {
      display: flex;
      gap: 8px;
      align-items: baseline;
      font-size: var(--ui-fs-2);
      line-height: 1.6;
      color: var(--g-text-sub);
    }

    &__where {
      flex: 0 0 auto;
      padding: 0 6px;
      font-size: var(--ui-fs-1);
      color: var(--g-text-mute);
      background: var(--g-hover);
      border-radius: var(--ui-r-s);
    }

    &__quote {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      color: var(--g-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__at {
      flex: 0 0 auto;
      font-size: var(--ui-fs-1);
      color: var(--g-text-mute);
    }

    &__hint {
      margin: 8px 0 0;
      font-size: 11.5px;
      line-height: 1.6;
      color: var(--g-text-mute);
    }
  }
  .lm-sum {
    display: flex;
    gap: 8px;
  }
  .lm-sum__item {
    font-size: 11.5px;

    &.is-ok {
      color: var(--g-green);
      background: rgb(69 185 124 / 12%);
    }

    &.is-warn {
      color: var(--g-amber);
      background: rgb(211 188 141 / 18%);
    }

    &.is-error {
      color: var(--g-red);
      background: rgb(224 86 86 / 12%);
    }
  }
  .lm-skel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 6px 0 10px;
  }
  .lm-checks {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lm-check {
    display: grid;
    grid-template-columns: 22px 132px minmax(0, 1fr);
    gap: 10px;
    align-items: baseline;
    padding: 9px 0;
    border-bottom: 1px dashed var(--g-card-border);

    &:last-child {
      border-bottom: none;
    }

    &.is-ok .lm-check__icon {
      color: var(--g-green);
    }

    &.is-warn .lm-check__icon {
      color: var(--g-amber);
    }

    &.is-error .lm-check__icon {
      color: var(--g-red);
    }
  }
  .lm-check__icon {
    display: inline-flex;
    align-items: center;
  }
  .lm-check__label {
    font-size: var(--ui-fs-3);
    font-weight: 600;
    color: var(--g-text);
  }
  .lm-check__detail {
    font-size: var(--ui-fs-2);
    color: var(--g-text-sub);
    word-break: break-all;
  }
  .lm-meta {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--g-card-border);
  }
  .lm-meta__row {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr);
    gap: 10px;
    font-size: var(--ui-fs-2);

    span {
      color: var(--g-text-mute);
    }

    b {
      font-weight: 500;
      color: var(--g-text-sub);
      word-break: break-all;
    }
  }
</style>
