<!--
  详情弹窗右列（index.vue 详情弹窗拆分之四）。关系进度 / 成员 / 迷你柱 /
  事实卡 / 未完的事 / 每日摘要 六区块 + 共用的 ChatDrawer。
  派生量（curFacts/curLoops/curDigest/spark*/relWidth）只依赖 friend/group，
  随组件搬进来；dlg 与取数仍留父级。
-->
<template>
  <div class="dm__main">
    <!-- 关系进度（仅好友） -->
    <section v-if="friend" class="dm-block">
      <header class="dm-block__head">
        <span class="dm-block__title">关系进度</span>
        <span class="dm-block__meta">
          {{ friend.affinity.recorded ? `${friend.affinity.score} / 100 · ${friend.affinity.label}` : '还没建立' }}
        </span>
      </header>
      <div class="lm-rel">
        <div class="g-bar lm-rel__bar">
          <div class="g-bar__inner g-bar__inner--green" :style="{ width: relWidth }" />
        </div>
        <div class="lm-rel__scale">
          <span v-for="s in AFF_STEPS" :key="s">{{ s }}</span>
        </div>
      </div>
    </section>

    <!-- 成员（仅群） -->
    <section v-if="group" class="dm-block">
      <header class="dm-block__head">
        <span class="dm-block__title">成员</span>
        <span class="dm-block__meta">
          {{ group.memberTotal }} 人<span v-if="group.memberTotal > 200">（展示前 200）</span>
        </span>
      </header>
      <div v-if="group.members.length" class="lm-members lm-members--scroll">
        <span v-for="m in group.members" :key="m.id" class="lm-member" :class="{ 'is-owner': m.isOwner }">
          <b>{{ (m.name || '?').slice(0, 1) }}</b>
          {{ m.name }}<em v-if="m.isOwner">主人</em>
        </span>
      </div>
      <p v-else class="dm-hint">适配器还没拉这个群的成员列表。</p>
    </section>

    <!-- 近 N 天消息量：用摘要里的每日条数画迷你柱，不额外开图表实例 -->
    <section v-if="sparkRows.length" class="dm-block">
      <header class="dm-block__head">
        <span class="dm-block__title">近 {{ sparkRows.length }} 天消息量</span>
        <span class="dm-block__meta">共 {{ thousands(sparkTotal) }} 条 · 峰值 {{ sparkPeak }}</span>
      </header>
      <div class="dm-spark">
        <div v-for="d in sparkRows" :key="d.day" class="dm-spark__col" :title="`${d.label || d.day}：${d.n} 条`">
          <i :style="{ height: sparkH(d.n) }" :class="{ 'is-peak': d.n === sparkPeak && d.n > 0 }" />
          <span>{{ d.label || d.day }}</span>
        </div>
      </div>
    </section>

    <!-- 事实卡 -->
    <section v-if="curFacts.length" class="dm-block">
      <header class="dm-block__head">
        <span class="dm-block__title">事实卡</span>
        <span class="dm-block__meta">{{ curFacts.length }} 条 · 📌 为长期记住</span>
      </header>
      <ul class="lm-facts lm-facts--scroll">
        <li v-for="(f, i) in curFacts" :key="i">
          <span class="lm-pin" :class="{ 'is-on': f.pinned }">{{ f.pinned ? '📌' : '·' }}</span>
          <span class="lm-k">{{ f.k }}</span>
          <span class="lm-v">{{ f.v }}</span>
          <span v-if="f.t" class="lm-mute">{{ f.t }}</span>
          <span class="lm-imp">{{ f.importance.toFixed(1) }}</span>
        </li>
      </ul>
    </section>

    <!-- 未完的事 -->
    <section v-if="curLoops.length" class="dm-block">
      <header class="dm-block__head">
        <span class="dm-block__title">未完的事</span>
        <span class="dm-block__meta">{{ curLoops.length }} 件</span>
      </header>
      <ul class="lm-facts">
        <li v-for="(l, i) in curLoops" :key="i">
          <span class="lm-v">{{ l.v }}</span>
          <span v-if="l.due" class="lm-mute">{{ l.due }}</span>
        </li>
      </ul>
    </section>

    <!-- 每日摘要 -->
    <section v-if="curDigest.length" class="dm-block">
      <header class="dm-block__head">
        <span class="dm-block__title">每日摘要</span>
        <span class="dm-block__meta">最近 {{ Math.min(curDigest.length, 5) }} 天</span>
      </header>
      <div class="lm-digest-list">
        <div v-for="d in curDigest.slice(-5)" :key="d.day" class="lm-digest">
          <span class="lm-mute">{{ d.label || d.day }}</span>
          <span class="lm-v">{{ d.text }}</span>
        </div>
      </div>
    </section>

    <!-- 对话（三种模式共用，拆入 ChatDrawer.vue） -->
    <ChatDrawer :chat="chat" :fmt-time="fmtTime" :load-more="loadMore" />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import ChatDrawer from './ChatDrawer.vue';
  import { thousands } from '../_shared/stats';

  const props = defineProps({
    friend: { type: Object, default: null },
    group: { type: Object, default: null },
    /** 父级的聊天状态（reactive 对象，传引用保持响应） */
    chat: { type: Object, required: true },
    fmtTime: { type: Function, required: true },
    loadMore: { type: Function, required: true },
  });

  const AFF_STEPS = ['陌路', '认识', '熟络', '亲近', '依恋', '羁绊'];

  const relWidth = computed(() => {
    const a = props.friend?.affinity;
    if (!a?.recorded) return '0%';
    return `${Math.min(100, Math.max(0, a.score))}%`;
  });

  /* ---------- 弹窗内容：好友 / 群 二选一，字段名一样好复用 ---------- */

  const curFacts = computed(() => props.friend?.facts ?? props.group?.facts ?? []);
  const curLoops = computed(() => props.friend?.loops ?? props.group?.loops ?? []);
  const curDigest = computed(() => props.friend?.digest ?? props.group?.digest ?? []);

  /** 每日消息量：摘要里就带 n（当天条数），直接拿来做迷你柱，不用再开一个图表实例 */
  const sparkRows = computed(() => {
    const days = curDigest.value.slice(-10);
    return days.length >= 2 ? days : [];
  });
  const sparkTotal = computed(() => sparkRows.value.reduce((n, d) => n + (Number(d.n) || 0), 0));
  const sparkPeak = computed(() => Math.max(0, ...sparkRows.value.map((d) => Number(d.n) || 0)));

  function sparkH(n: number) {
    const peak = sparkPeak.value || 1;
    // 留 16% 给下方日期标签，不然最高的那根会顶出去
    return `${Math.max(6, Math.round(((Number(n) || 0) / peak) * 84))}%`;
  }
</script>

<style lang="less" scoped>
  /* 区块排版（.dm-block*）与父级共用同一份设计层规范 */
  @import '../_shared/dialog/dm.less';

  .dm__main {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  /* 关系进度：一条条 + 六段刻度 */
  .lm-rel {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .lm-rel__bar {
    height: 8px;
    overflow: hidden;
    border-radius: var(--ui-r-pill);
  }

  .lm-rel__scale {
    display: flex;
    justify-content: space-between;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  /* 迷你柱：每日消息量，纯 div 不占图表实例 */
  .dm-spark {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    height: 112px;
    padding-top: 6px;
  }

  .dm-spark__col {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    height: 100%;
    min-width: 0;

    i {
      width: 100%;
      max-width: 30px;
      background: linear-gradient(180deg, rgb(98 168 234 / 92%), rgb(98 168 234 / 18%));
      border-radius: 4px 4px 2px 2px;

      &.is-peak {
        background: linear-gradient(180deg, rgb(240 174 78 / 95%), rgb(240 174 78 / 20%));
      }
    }

    span {
      overflow: hidden;
      font-size: var(--ui-fs-1);
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .lm-facts--scroll {
    max-height: 190px;
    overflow: auto;
    padding-right: 4px;
  }

  .lm-members--scroll {
    max-height: 180px;
  }

  .lm-digest-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .lm-facts {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      gap: 8px;
      align-items: baseline;
      font-size: var(--ui-fs-2);
    }
  }

  .lm-digest {
    display: flex;
    gap: 10px;
    padding: 3px 0;
    font-size: var(--ui-fs-2);

    > span:first-child {
      flex: none;
      width: 76px;
    }
  }

  .lm-members {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-height: 220px;
    overflow: auto;
  }

  .lm-member {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 3px 9px 3px 3px;
    font-size: var(--ui-fs-2);
    color: var(--g-text-sub);
    background: var(--g-chip-bg);
    border-radius: var(--ui-r-pill);

    b {
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      font-size: var(--ui-fs-1);
      font-weight: 600;
      color: var(--g-blue);
      background: rgb(98 168 234 / 16%);
      border-radius: 50%;
    }

    em {
      font-size: var(--ui-fs-1);
      font-style: normal;
      color: var(--g-amber);
    }

    &.is-owner {
      background: rgb(211 188 141 / 18%);
    }
  }

  @media (max-width: 900px) {
    .dm__main {
      gap: 16px;
    }
  }
</style>
