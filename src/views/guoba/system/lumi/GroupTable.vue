<!--
  群表（index.vue 拆分第四例）。与 FriendTable 同构：只吃数据 + 回调，
  不做任何业务判断。多了两个群特有的展示位：白名单计数和全局总闸提示。
-->
<template>
<section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('users')" :size="13" /></i>
      群
      <span class="gm-panel__extra" style="margin-left: 8px">
        {{ rows.length }} / {{ total }} 个
      </span>
    </div>
    <div class="toolbar">
      <GSearch :model-value="keyword" @update:model-value="$emit('update:keyword', $event)" size="small" width="200px" placeholder="搜索群名 / 群号" />
      <span class="gm-panel__extra">白名单 {{ gateCount }} 个</span>
      <span class="gm-panel__extra" :class="{ 'is-off': globalOff }">
        主动开口 {{ proactiveSummary }}
      </span>
    </div>
  </div>

  <div v-if="globalOff" class="lm-note is-warn">
    <Icon :icon="gm('warning')" :size="13" />
    <span>主动开口的全局总闸现在是关的（proactive.enabled = false），下面每个群的开关存了也不会生效。</span>
  </div>

  <Table
    :columns="columns"
    :data-source="rows"
    :loading="loading"
    :pagination="{ pageSize: 20, hideOnSinglePage: true, size: 'small' }"
    :scroll="{ x: 1020 }"
    :custom-row="(record) => ({ style: 'cursor: pointer', onClick: () => open(record.id) })"
    row-key="id"
    size="middle"
  >
    <template #emptyText>
      <GEmpty title="没有群" :desc="keyword ? '没有匹配的群，换个关键字试试' : 'bot 还没同步群列表'" />
    </template>
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'name'">
        <span class="lm-person">
          <b class="lm-person__ava is-group">{{ (record.name || '群').slice(0, 1) }}</b>
          <span class="lm-person__text"><em>{{ record.name }}</em></span>
        </span>
      </template>
      <template v-else-if="column.key === 'id'">
        <span class="g-mono lm-mute">{{ record.id }}</span>
      </template>
      <template v-else-if="column.key === 'memberCount'">
        <span class="lm-num">{{ record.memberCount || '—' }}</span>
      </template>
      <template v-else-if="column.key === 'ai'">
        <span class="lm-switch" @click.stop>
          <Switch
            size="small"
            :checked="record.aiOn"
            :loading="aiBusy === record.id"
            @change="(v) => toggleAi(record, !!v)"
          />
        </span>
      </template>
      <template v-else-if="column.key === 'proactive'">
        <span class="lm-switch" @click.stop>
          <Switch
            size="small"
            :checked="record.proactiveOn"
            :loading="proactiveBusy === record.id"
            :disabled="globalOff"
            @change="(v) => toggleProactive(record, !!v)"
          />
        </span>
      </template>
      <template v-else-if="column.key === 'gate'">
        <Tag v-if="record.inWhitelist" color="green">白名单</Tag>
        <span v-else class="lm-mute">—</span>
      </template>
      <template v-else-if="column.key === 'act'">
        <span class="g-link">详情</span>
      </template>
    </template>
  </Table>
</section>
</template>

<script setup lang="ts">
import { Table, Switch, Tag } from 'ant-design-vue';
import { Icon } from '/@/components/Icon';
import GEmpty from '../_shared/GEmpty.vue';
import GSearch from '../_shared/form/GSearch.vue';

defineProps<{
  rows: any[];
  columns: any[];
  keyword: string;
  loading: boolean;
  aiBusy: string;
  proactiveBusy: string;
  total: number;
  gateCount: number;
  proactiveSummary: string;
  globalOff: boolean;
  gm: (k: string) => string;
  open: (id: string) => void;
  toggleAi: (record: any, v: boolean) => void;
  toggleProactive: (record: any, v: boolean) => void;
}>();

defineEmits<{ (e: 'update:keyword', v: string): void }>();
</script>
