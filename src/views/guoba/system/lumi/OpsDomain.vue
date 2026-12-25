<!--
  运维域 —— 荧后台「运维」页（原「自检」+「实时」合并）

  两个子视图共用一个内部分段控制器：
    · 自检 —— CheckTab（系统/链路/主动触达自检）
    · 实时 —— LiveTab（全指标实时可视化）

  本组件是「薄壳」：数据仍由 index.vue 统一拉取与编排，这里只负责
  子视图的组织与切换（v-show 保持已挂载、像素基线稳定，便于 gate 复拍）。
  失败时各自的重试提示也收拢到这里。
-->
<template>
  <section class="ops">
    <GSegmented v-if="!hideSeg" v-model="sub" :options="SUB" label="运维子页" />

    <!-- 实时读取失败提示（仅在该子视图激活且连续失败时出现） -->
    <div v-if="sub === 'live' && (metricsFails >= 2 || liveFails >= 2)" class="lm-note is-warn">
      <Icon :icon="gm('warning')" :size="13" />
      <span>实时数据读取失败，正在自动重试</span>
      <button type="button" class="lm-retry" @click="() => { pullMetrics(); pullLive(); }">重试</button>
    </div>

    <!-- 自检读取失败提示 -->
    <div v-if="sub === 'check' && loadErrors.overview" class="lm-note is-warn">
      <Icon :icon="gm('warning')" :size="13" />
      <span>概览读取失败，自检数据可能不完整</span>
      <button type="button" class="lm-retry" @click="pullOverview">重试</button>
    </div>

    <CheckTab
      v-show="sub === 'check'"
      :overview="overview"
      :loading="loading"
      :fmt-stamp="fmtStamp"
      :pct="pct"
      :gm="gm"
      :level-icon="levelIcon"
      :proactive-text="proactiveText"
      :chain-text="chainText"
    />

    <LiveTab
      v-show="sub === 'live'"
      :metrics="metrics"
      :today="today"
      :visible="sub === 'live'"
      :pct="pct"
      :gm="gm"
      :mem-cards="memCards"
    />
  </section>
</template>

<script setup lang="ts">
  import { ref } from 'vue';
  import { Icon } from '/@/components/Icon';
  import GSegmented from '../_shared/form/GSegmented.vue';
  import CheckTab from './CheckTab.vue';
  import LiveTab from './LiveTab.vue';

  const props = defineProps<{
    /** 打开时停在哪个子页（概览页只挂实时、设置页只挂自检） */
    initialSub?: 'check' | 'live';
    /** 由外层接管切换时，隐藏内部分段器 */
    hideSeg?: boolean;
    overview: any;
    loading: boolean;
    fmtStamp: (ts: any) => string;
    pct: (n: any) => string;
    gm: (k: string) => string;
    levelIcon: (level: string) => string;
    proactiveText: string;
    chainText: string;
    metrics: any;
    today: any;
    memCards: any[];
    loadErrors: { overview: string; info: string; stats: string; memory: string };
    metricsFails: number;
    liveFails: number;
    pullOverview: () => void;
    pullMetrics: () => void;
    pullLive: () => void;
  }>();

  const SUB = [
    { value: 'check', label: '自检' },
    { value: 'live', label: '实时' },
  ];

  const sub = ref<'check' | 'live'>(props.initialSub ?? 'check');
</script>
