<!--
  详情弹窗壳（index.vue 拆分之十五）：GModal + 加载态 + 两栏骨架，
  内部装配 FriendDrawer / GroupDrawer / DrawerMain。
  dlg / friend / group / chat 状态与 openXxx、开关请求全留父级，这里纯透传。
-->
<template>
  <GModal
    v-model:visible="dlg.open"
    :eyebrow="dlgEyebrow"
    :title="dlg.title"
    :subtitle="dlg.sub"
    size="xl"
    body-height="66vh"
    footer-hint="ESC 关闭"
  >
    <Spin :spinning="dlg.loading">
      <div class="dm" :class="{ 'dm--single': dlg.kind === 'chat' }">
        <!-- ---------- 左：身份 + 指标（拆入 FriendDrawer / GroupDrawer） ---------- -->
        <aside v-if="dlg.kind !== 'chat'" class="dm__side">
          <FriendDrawer
            v-if="friend"
            :friend="friend"
            :ai-busy="aiBusy"
            :proactive-busy="proactiveUserBusy"
            :avatar-bg="avatarBg"
            :toggle-ai="toggleFriendAi"
            :toggle-proactive="toggleFriendProactive"
            :fmt-stamp="fmtStamp"
          />
          <GroupDrawer
            v-else-if="group"
            :group="group"
            :ai-busy="aiBusy"
            :proactive-busy="proactiveBusy"
            :avatar-bg="avatarBg"
            :toggle-ai="toggleGroupAi"
            :toggle-proactive="toggleProactive"
            :fmt-stamp="fmtStamp"
            :pct="pct"
          />
        </aside>

        <!-- ---------- 右：内容区块（拆入 DrawerMain.vue） ---------- -->
        <DrawerMain :friend="friend" :group="group" :chat="chat" :fmt-time="fmtTime" :load-more="loadMore" />
      </div>
    </Spin>

    <template #footer>
      <Button @click="dlg.open = false">关闭</Button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
  import { Button, Spin } from 'ant-design-vue';
  import GModal from '../_shared/dialog/GModal.vue';
  import FriendDrawer from './FriendDrawer.vue';
  import GroupDrawer from './GroupDrawer.vue';
  import DrawerMain from './DrawerMain.vue';

  defineProps({
    /** 父级的弹窗状态（reactive 对象，传引用保持响应；v-model 直接改 dlg.open） */
    dlg: { type: Object, required: true },
    dlgEyebrow: { type: String, default: '' },
    friend: { type: Object, default: null },
    group: { type: Object, default: null },
    chat: { type: Object, required: true },
    aiBusy: { type: String, default: '' },
    proactiveUserBusy: { type: String, default: '' },
    proactiveBusy: { type: String, default: '' },
    avatarBg: { type: Function, required: true },
    toggleFriendAi: { type: Function, required: true },
    toggleFriendProactive: { type: Function, required: true },
    toggleGroupAi: { type: Function, required: true },
    toggleProactive: { type: Function, required: true },
    fmtStamp: { type: Function, required: true },
    fmtTime: { type: Function, required: true },
    loadMore: { type: Function, required: true },
    pct: { type: Function, required: true },
  });
</script>

<style lang="less" scoped>
  /* 两栏骨架：左 286 身份+指标，右自适应内容区块 */
  .dm {
    display: grid;
    gap: 18px;
    grid-template-columns: 286px minmax(0, 1fr);
    align-items: start;
  }

  .dm__side {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  /* 只有对话（从会话表点进来）时不留空的左栏 */
  .dm--single {
    grid-template-columns: minmax(0, 1fr);
  }

  @media (max-width: 900px) {
    .dm {
      gap: 16px;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
