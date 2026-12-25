<!--
  会话表（index.vue 拆分第八例）。stats tab 的第二张卡：点一行看完整聊天记录，
  行点击回调解给父级（openChat 里有抽屉逻辑，不属于展示层）。
-->
<template>
<section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('chat')" :size="13" /></i>
      会话
      <span class="gm-panel__extra" style="margin-left: 8px">{{ rows.length }} 个</span>
    </div>
    <span class="gm-panel__extra">点一行看完整聊天记录</span>
  </div>
  <Table
    :columns="columns"
    :data-source="rows"
    :loading="loading"
    :pagination="{ pageSize: 10, hideOnSinglePage: true, size: 'small' }"
    :scroll="{ x: 700 }"
    :custom-row="(record) => ({ style: 'cursor: pointer', onClick: () => open(record.peer, record.name) })"
    row-key="peer"
    size="middle"
  >
    <template #emptyText>
      <GEmpty title="还没有会话" desc="私聊或群聊里说过话之后，落盘的记录会出现在这里" />
    </template>
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'name'">
        <span class="lm-name">{{ record.name }}</span>
      </template>
      <template v-else-if="column.key === 'scene'">
        <span class="lm-tag" :class="record.scene === 'group' ? 'is-blue' : 'is-violet'">
          {{ record.scene === 'group' ? '群' : '私聊' }}
        </span>
      </template>
      <template v-else-if="column.key === 'lastAt'">
        <span class="lm-mute">{{ record.lastAt ? fmtStamp(record.lastAt) : '—' }}</span>
      </template>
    </template>
  </Table>
</section>
</template>

<script setup lang="ts">
import { Table } from 'ant-design-vue';
import { Icon } from '/@/components/Icon';
import GEmpty from '../_shared/GEmpty.vue';

defineProps<{
  rows: any[];
  columns: any[];
  loading: boolean;
  gm: (k: string) => string;
  open: (peer: string, name: string) => void;
  fmtStamp: (ts: any) => string;
}>();
</script>
