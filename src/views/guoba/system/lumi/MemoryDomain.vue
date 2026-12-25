<!--
  记忆域 —— 荧后台「记忆」页（原「记忆体检」+「记忆与好感」+「日记」合并）

  三个子视图，内部分段控制器切换（v-show 保持挂载，像素基线稳定）：
    · 体检 —— MemoryTab（总览 / 实时流 / 生长 / 花费 / 日记摘要 / 情报，自拉取；大星图已独立到顶层「星图」页签）
    · 好感 —— 存量带 + AffinityTable + PeerTable + StatsBlocks
    · 日记 —— DiaryPanel + LongtermPanel（编辑弹窗留在 index.vue 作为浮层）

  MemoryTab 通过 @goto-diary / @goto-star 分别跳「日记」子视图和顶层「星图」页签。
-->
<template>
  <section class="mem">
    <GSegmented v-model="sub" :options="SUB" label="记忆子页" />

    <!-- 好感：统计读取失败提示 -->
    <div v-if="sub === 'affinity' && loadErrors.stats" class="lm-note is-warn">
      <Icon :icon="gm('warning')" :size="13" />
      <span>统计数据读取失败</span>
      <button type="button" class="lm-retry" @click="pullStats">重试</button>
    </div>

    <!-- 体检：MemoryTab 自拉取；点「星图」跳顶层「星图」页签 -->
    <MemoryTab v-show="sub === 'health'" @goto-diary="sub = 'diary'" @goto-star="emit('goto-star')" />

    <!-- 说法演化：她自己养成的说话习惯（批准才生效） -->
    <DriftCard v-show="sub === 'health'" />

    <!-- 好感 -->
    <div v-show="sub === 'affinity'">
      <section class="lm-stock">
        <div v-for="s in stockBand" :key="s.label" class="lm-stock__item">
          <span class="lm-stock__label">{{ s.label }}</span>
          <b class="lm-stock__value">{{ s.value }}</b>
          <span class="lm-stock__foot">{{ s.foot }}</span>
        </div>
      </section>

      <AffinityTable
        :rows="stats?.affinity ?? []"
        :columns="affinityColumns"
        :loading="loading"
        :gm="gm"
      />

      <PeerTable
        :rows="stats?.peers ?? []"
        :columns="peerColumns"
        :loading="loading"
        :gm="gm"
        :open="openChat"
        :fmt-stamp="fmtStamp"
      />

      <StatsBlocks :stats="stats" :fmt-time="fmtTime" :gm="gm" />
    </div>

    <!-- 日记：读取失败提示 -->
    <div v-if="sub === 'diary' && loadErrors.memory" class="lm-note is-warn">
      <Icon :icon="gm('warning')" :size="13" />
      <span>副库读取失败</span>
      <button type="button" class="lm-retry" @click="pullMemory">重试</button>
    </div>

    <div v-show="sub === 'diary'">
      <DiaryPanel
        :diary-data="diaryData"
        :diary-cards="diaryCards"
        :diary-rows="diaryRows"
        :fmt-stamp="fmtStamp"
        :gm="gm"
        @edit="openDiaryEdit"
      />

      <LongtermPanel
        :longterm-data="longtermData"
        :longterm-cards="longtermCards"
        :longterm-files="longtermFiles"
        :gm="gm"
        :fmt-stamp="fmtStamp"
      />
    </div>

    <!-- 记忆域外挂子页：iframe 嵌入 lumi-memory 独立页，token 由外挂页自读 localStorage（同源） -->
    <iframe v-show="sub === 'groups'" src="/guoba/lumi-memory/groups.html" class="lm-frame" />
    <iframe v-show="sub === 'recall'" src="/guoba/lumi-memory/recall.html" class="lm-frame" />
    <iframe v-show="sub === 'styles'" src="/guoba/lumi-memory/styles.html" class="lm-frame" />
    <iframe v-show="sub === 'who'" src="/guoba/lumi-memory/who.html" class="lm-frame" />
    <iframe v-show="sub === 'forget'" src="/guoba/lumi-memory/forget.html" class="lm-frame" />
    <iframe v-show="sub === 'rp'" src="/guoba/lumi-memory/rp.html" class="lm-frame" />
  </section>
</template>

<script setup lang="ts">
  import { ref } from 'vue';
  import { Icon } from '/@/components/Icon';
  import GSegmented from '../_shared/form/GSegmented.vue';
  import MemoryTab from './MemoryTab.vue';
  import DriftCard from './DriftCard.vue';
  import AffinityTable from './AffinityTable.vue';
  import PeerTable from './PeerTable.vue';
  import StatsBlocks from './StatsBlocks.vue';
  import DiaryPanel from './DiaryPanel.vue';
  import LongtermPanel from './LongtermPanel.vue';

  const emit = defineEmits<{ (e: 'goto-star'): void }>();

  defineProps<{
    gm: (k: string) => string;
    stockBand: any[];
    stats: any;
    affinityColumns: any[];
    peerColumns: any[];
    loading: boolean;
    fmtTime: (ts: any) => string;
    diaryData: any;
    diaryCards: any[];
    diaryRows: any[];
    fmtStamp: (ts: any) => string;
    longtermData: any;
    longtermCards: any[];
    longtermFiles: any[];
    loadErrors: { overview: string; info: string; stats: string; memory: string };
    pullStats: () => void;
    pullMemory: () => void;
    openDiaryEdit: (d: any) => void;
    openChat: (peer: string, name?: string) => void;
  }>();

  const SUB = [
    { value: 'health', label: '体检' },
    { value: 'affinity', label: '好感' },
    { value: 'diary', label: '日记' },
    { value: 'groups', label: '群记忆' },
    { value: 'recall', label: '召回' },
    { value: 'styles', label: '口吻相处' },
    { value: 'who', label: '在场人物' },
    { value: 'forget', label: '禁记词' },
    { value: 'rp', label: '角色扮演' },
  ];

  const sub = ref<'health' | 'affinity' | 'diary' | 'groups' | 'recall' | 'styles' | 'who' | 'forget' | 'rp'>('health');
</script>

<style lang="less" scoped>
  .lm-stock {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    padding: 12px 18px;
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-m);
  }

  .lm-stock__item {
    display: flex;
    gap: 8px;
    align-items: baseline;
    min-width: 0;
  }

  .lm-stock__label {
    flex: none;
    font-size: var(--ui-fs-2);
    color: var(--g-text-mute);
  }

  .lm-stock__value {
    font-size: 18px;
    font-weight: 650;
    color: var(--g-text);
    font-variant-numeric: tabular-nums;
  }

  .lm-stock__foot {
    overflow: hidden;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 900px) {
    .lm-stock {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .lm-frame {
    display: block;
    width: 100%;
    height: calc(100vh - 230px);
    min-height: 480px;
    border: 0;
    background: transparent;
    border-radius: var(--ui-r-m);
  }
</style>

