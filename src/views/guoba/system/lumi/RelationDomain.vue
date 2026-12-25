<!--
  关系域 —— 荧后台「关系」页

  「她」（SelfTab）已按用户要求移出（"不要，表单拉满就行了"）：
  好友表 + 群表各自占满整行。SelfTab 组件保留在目录里，日后想挂回直接引用。
-->
<template>
  <section class="rel">
    <div v-if="loadErrors.info" class="lm-note is-warn">
      <Icon :icon="gm('warning')" :size="13" />
      <span>好友/群列表读取失败</span>
      <button type="button" class="lm-retry" @click="pullInfo">重试</button>
    </div>
    <div class="rel-grid">
      <!-- 好友 -->
      <div class="rel-block">
        <div class="rel-block__hd">好友</div>
        <FriendTable
            :rows="friendRows"
            :columns="friendColumns"
            :keyword="kwFriend"
            :loading="loading"
            :ai-busy="aiBusy"
            :proactive-busy="proactiveUserBusy"
            :owner="owner"
            :total="friendTotal"
            :missing-text="missingText"
            :gm="gm"
            :batch-busy="batchBusy"
            :open="openFriend"
            :toggle-ai="toggleFriendAi"
            :toggle-proactive="toggleFriendProactive"
            @update:keyword="emit('update:kwFriend', $event)"
            @batch-ai="batchToggleAi"
          />
        </div>

        <div class="rel-block">
          <div class="rel-block__hd">群</div>
          <GroupTable
            :rows="groupRows"
            :columns="groupColumns"
            :keyword="kwGroup"
            :loading="loading"
            :ai-busy="aiBusy"
            :proactive-busy="proactiveBusy"
            :total="groupTotal"
            :gate-count="gateCount"
            :proactive-summary="proactiveSummary"
            :global-off="globalOff"
            :gm="gm"
            :open="openGroup"
            :toggle-ai="toggleGroupAi"
            :toggle-proactive="toggleProactive"
            @update:keyword="emit('update:kwGroup', $event)"
          />
        </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { Icon } from '/@/components/Icon';
  import FriendTable from './FriendTable.vue';
  import GroupTable from './GroupTable.vue';

  const emit = defineEmits<{
    (e: 'update:kwFriend', v: string): void;
    (e: 'update:kwGroup', v: string): void;
  }>();

  defineProps<{
    gm: (k: string) => string;
    loadErrors: { overview: string; info: string; stats: string; memory: string };
    pullInfo: () => void;
    friendRows: any[];
    friendColumns: any[];
    kwFriend: string;
    loading: boolean;
    aiBusy: string;
    proactiveUserBusy: string;
    owner: string;
    friendTotal: number;
    missingText: string;
    batchBusy: boolean;
    openFriend: (id: string) => void;
    toggleFriendAi: (record: any, v: boolean) => void;
    toggleFriendProactive: (record: any, v: boolean) => void;
    batchToggleAi: (next: boolean) => void;
    groupRows: any[];
    groupColumns: any[];
    kwGroup: string;
    proactiveBusy: string;
    groupTotal: number;
    gateCount: number;
    proactiveSummary: string;
    globalOff: boolean;
    openGroup: (id: string) => void;
    toggleGroupAi: (record: any, v: boolean) => void;
    toggleProactive: (record: any, v: boolean) => void;
  }>();
</script>

<style lang="less" scoped>
  .rel {
    padding: 8px 0;

    &-grid {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    &-block {
      &__hd {
        font-size: var(--ui-fs-3);
        font-weight: 700;
        color: var(--g-text);
        margin-bottom: 8px;
        padding-left: 2px;
        border-left: 3px solid var(--g-amber);
        padding-left: 8px;
      }
    }
  }

  /* 单列布局，窄屏无需额外断点 */
</style>
