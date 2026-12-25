<!--
  聊天记录块（index.vue 详情弹窗拆分之一）。好友 / 群 / 会话三种抽屉共用。
  刻意做成「只吃状态 + 回调」的展示组件：chat 状态（rows/hasMore/total/loading）
  与 dlg 都留在父级，加载更早的请求也由父级的 loadMoreChat 发起——
  这里不重复实现任何业务判断，只搬运不重写。
-->
<template>
  <section class="dm-block">
    <header class="dm-block__head">
      <span class="dm-block__title">对话</span>
      <span class="dm-block__meta">
        {{ chat.total ? `共 ${chat.total} 条` : '没有落盘记录' }}
      </span>
    </header>
    <GEmpty
      v-if="!chat.rows.length"
      title="这个会话还没有记录"
      desc="等他/她在群里或私聊里说第一句话，落盘后这里就能翻"
      height="150px"
    />
    <div v-else class="lm-chat lm-chat--scroll">
      <div v-for="(m, i) in chat.rows" :key="i" class="lm-bubble" :class="m.role === 'assistant' ? 'is-bot' : 'is-me'">
        <span class="lm-bubble__who">{{ m.who }}</span>
        <div class="lm-bubble__body">{{ m.text }}</div>
        <span class="lm-bubble__t">{{ m.t ? fmtTime(m.t) : '' }}</span>
      </div>
    </div>
    <Button v-if="chat.hasMore" size="small" block class="lm-more" :loading="chat.loading" @click="loadMore">
      加载更早
    </Button>
  </section>
</template>

<script setup lang="ts">
  import { Button } from 'ant-design-vue';
  import GEmpty from '../_shared/GEmpty.vue';

  defineProps({
    /** 父级的聊天状态（reactive 对象，传引用保持响应） */
    chat: { type: Object, required: true },
    fmtTime: { type: Function, required: true },
    loadMore: { type: Function, required: true },
  });
</script>

<style lang="less" scoped>
  /* 区块排版（.dm-block*）与父级弹窗共用同一份设计层规范 */
  @import '../_shared/dialog/dm.less';

  .lm-chat--scroll {
    max-height: 260px;
    overflow: auto;
    padding-right: 4px;
  }

  .lm-chat {
    max-height: 400px;
    padding: 6px 2px;
    overflow: auto;
  }

  .lm-bubble {
    display: grid;
    gap: 2px;
    max-width: 84%;
    margin-bottom: 8px;
    padding: 7px 11px;
    font-size: 12.5px;
    border-radius: var(--ui-r-m);

    &.is-me {
      margin-left: auto;
      background: rgb(98 168 234 / 10%);
      border: 1px solid rgb(98 168 234 / 18%);
      border-bottom-right-radius: 4px;
    }

    &.is-bot {
      margin-right: auto;
      background: var(--g-card-bg-soft);
      border: 1px solid var(--g-card-border);
      border-bottom-left-radius: 4px;
    }
  }

  .lm-bubble__who {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  .lm-bubble__body {
    color: var(--g-text);
    line-height: 1.6;
    word-break: break-word;
    white-space: pre-wrap;
  }

  .lm-bubble__t {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .lm-more {
    margin-top: 10px;
  }

  /* ============================== 深色主题 ============================== */

  html[data-theme='dark'] .lm-bubble.is-me {
    background: rgb(98 168 234 / 14%);
    border-color: rgb(98 168 234 / 24%);
  }
</style>
