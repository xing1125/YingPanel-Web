<!--
  好友表（index.vue 拆分第三例）。刻意做成「只吃数据 + 回调」的透传组件：
  搜索词、开关忙碌态、行点击全都由父级持有，这里不重复实现任何业务判断——
  check 那次重写 levelIcon 差了 1093 像素，教训就是「只搬运不重写」。
-->
<template>
<section class="g-card">
  <div class="gm-panel__head">
    <div class="gm-panel__title">
      <i><Icon :icon="gm('users')" :size="13" /></i>
      好友
      <span class="gm-panel__extra" style="margin-left: 8px">
        {{ rows.length }} / {{ total }} 人
      </span>
    </div>
    <div class="toolbar">
      <GSearch :model-value="keyword" @update:model-value="$emit('update:keyword', $event)" size="small" width="200px" placeholder="搜索昵称 / 备注 / id" />
      <span class="lm-batch">
        <button type="button" class="lm-retry" :disabled="batchBusy" @click="$emit('batch-ai', true)">全部开启 AI</button>
        <button type="button" class="lm-retry" :disabled="batchBusy" @click="$emit('batch-ai', false)">全部关闭 AI</button>
      </span>
      <span class="gm-panel__extra">主人：{{ owner || '未设置' }}</span>
    </div>
  </div>

  <div v-if="missingText" class="lm-note is-warn">
    <Icon :icon="gm('warning')" :size="13" />
    <span>{{ missingText }}</span>
  </div>

  <Table
    :columns="columns"
    :data-source="rows"
    :loading="loading"
    :pagination="{ pageSize: 20, hideOnSinglePage: true, size: 'small' }"
    :scroll="{ x: 900 }"
    :custom-row="(record) => ({ style: 'cursor: pointer', onClick: () => open(record.id) })"
    row-key="id"
    size="middle"
  >
    <template #emptyText>
      <GEmpty title="没有好友" :desc="keyword ? '没有匹配的联系人，换个关键字试试' : 'bot 还没同步好友列表'" />
    </template>
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'name'">
        <span class="lm-person">
          <b class="lm-person__ava">{{ (record.name || '?').slice(0, 1) }}</b>
          <span class="lm-person__text">
            <em>
              <template v-for="(seg, si) in kwSegs(record.name)" :key="si">
                <mark v-if="seg.hit" class="lm-mark">{{ seg.t }}</mark>
                <template v-else>{{ seg.t }}</template>
              </template>
            </em>
            <i v-if="record.remark && record.remark !== record.name">
              备注
              <template v-for="(seg, si) in kwSegs(record.remark)" :key="si">
                <mark v-if="seg.hit" class="lm-mark">{{ seg.t }}</mark>
                <template v-else>{{ seg.t }}</template>
              </template>
            </i>
            <i v-if="record.notInFriendList" class="lm-mute">不在好友表</i>
          </span>
        </span>
      </template>
      <template v-else-if="column.key === 'id'">
        <span class="g-mono lm-mute">{{ record.id }}</span>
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
            @change="(v) => toggleProactive(record, !!v)"
          />
        </span>
      </template>
      <template v-else-if="column.key === 'gate'">
        <Tag v-if="record.isOwner" color="gold">主人</Tag>
        <Tag v-if="record.inWhitelist" color="green">白名单</Tag>
        <span v-if="!record.isOwner && !record.inWhitelist" class="lm-mute">—</span>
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

const props = defineProps<{
  rows: any[];
  columns: any[];
  keyword: string;
  loading: boolean;
  aiBusy: string;
  proactiveBusy: string;
  owner: string;
  total: number;
  missingText: string;
  gm: (k: string) => string;
  batchBusy: boolean;
  open: (id: string) => void;
  toggleAi: (record: any, v: boolean) => void;
  toggleProactive: (record: any, v: boolean) => void;
}>();

defineEmits<{
  (e: 'update:keyword', v: string): void;
  (e: 'batch-ai', next: boolean): void;
}>();

/** 搜索高亮：按关键字切段（大小写不敏感），命中段渲染成 mark */
function kwSegs(text: unknown): Array<{ t: string; hit: boolean }> {
  const kw = String(props.keyword || '').trim();
  const str = String(text ?? '');
  if (!kw) return [{ t: str, hit: false }];
  const safe = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return str
    .split(new RegExp(`(${safe})`, 'gi'))
    .filter((t) => t !== '')
    .map((t) => ({ t, hit: t.toLowerCase() === kw.toLowerCase() }));
}
</script>
