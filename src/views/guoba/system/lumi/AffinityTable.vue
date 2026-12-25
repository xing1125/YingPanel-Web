<!--
  好感榜（index.vue 拆分第七例）。stats tab 的第一张卡：纯表格 + 分数条。
  和 FriendTable 一样只吃数据与列定义，不持有任何业务状态。
-->
<template>
<section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('heart')" :size="13" /></i>
      好感榜
      <span class="gm-panel__extra" style="margin-left: 8px">{{ rows.length }} 人</span>
    </div>
    <span class="gm-panel__extra">满分 100 · 今日涨幅按天清零</span>
  </div>
  <Table
    :columns="columns"
    :data-source="rows"
    :loading="loading"
    :pagination="{ pageSize: 10, hideOnSinglePage: true, size: 'small' }"
    :scroll="{ x: 660 }"
    row-key="id"
    size="middle"
  >
    <template #emptyText>
      <GEmpty title="她还没记住谁" desc="聊过几轮之后，这里会按好感分排出她记得的人" />
    </template>
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'name'">
        <span class="lm-name">{{ record.name }}</span>
        <Tag v-if="record.isOwner" color="gold" style="margin-left: 8px">主人</Tag>
      </template>
      <template v-else-if="column.key === 'id'">
        <span class="g-mono lm-mute">{{ record.id }}</span>
      </template>
      <template v-else-if="column.key === 'score'">
        <div class="lm-score">
          <b>{{ record.score }}</b>
          <div class="g-bar">
            <div class="g-bar__inner g-bar__inner--green" :style="{ width: Math.min(100, Math.max(0, record.score)) + '%' }" />
          </div>
        </div>
      </template>
      <template v-else-if="column.key === 'level'">
        <span>{{ record.label }}</span>
        <span class="lm-sub">{{ record.level }}/36</span>
      </template>
      <template v-else-if="column.key === 'today'">
        <span :class="record.todayGain > 0 ? 'lm-up' : 'lm-mute'">
          {{ record.todayGain > 0 ? `+${record.todayGain}` : '—' }}
        </span>
      </template>
    </template>
  </Table>
</section>
</template>

<script setup lang="ts">
import { Table, Tag } from 'ant-design-vue';
import { Icon } from '/@/components/Icon';
import GEmpty from '../_shared/GEmpty.vue';

defineProps<{
  rows: any[];
  columns: any[];
  loading: boolean;
  gm: (k: string) => string;
}>();
</script>
