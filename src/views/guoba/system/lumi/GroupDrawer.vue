<!--
  群详情侧栏（index.vue 详情弹窗拆分之三）。只吃 group 数据 + 回调：
  dlg、chat、主列区块（成员/迷你柱/事实卡等）都在父级，这里不做任何业务判断。
  主动开口的 disabled 由父级的全局 proactive.enabled 决定（group.proactiveEnabled）。
-->
<template>
  <div class="dm-panel">
    <div class="dm-user">
      <span class="dm-user__avatar is-group" :style="{ background: avatarBg(group.id) }">
        {{ (group.name || '群').slice(0, 1) }}
      </span>
      <div class="dm-user__body">
        <div class="dm-user__name" :title="group.name">{{ group.name || '未命名群' }}</div>
        <div class="dm-user__id" :title="group.id">{{ group.id }}</div>
      </div>
    </div>

    <div class="dm-flags">
      <span class="lm-tag" :class="group.inWhitelist ? 'is-green' : ''">
        {{ group.inWhitelist ? '群白名单' : '不在白名单' }}
      </span>
      <span v-if="!group.found" class="lm-tag is-red">不在群列表</span>
    </div>

    <div class="dm-toggle">
      <div class="dm-toggle__text">
        <b>AI 开启</b>
        <i>{{ group.aiOn ? '会在这个群里回应' : '不在白名单，群里不回应' }}</i>
      </div>
      <Switch
        size="small"
        :checked="group.aiOn"
        :loading="aiBusy === group.id"
        @change="(v) => toggleAi(group, !!v)"
      />
    </div>

    <div class="dm-toggle">
      <div class="dm-toggle__text">
        <b>主动开口</b>
        <i>{{ group.proactiveOn ? '会在这个群里主动找话说' : '只回应，不主动开口' }}</i>
      </div>
      <Switch
        size="small"
        :checked="group.proactiveOn"
        :loading="proactiveBusy === group.id"
        :disabled="group.proactiveEnabled === false"
        @change="(v) => toggleProactive({ id: group.id, name: group.name }, !!v)"
      />
    </div>

    <div class="dm-stats dm-stats--cols2 dm-stats--divider">
      <div class="dm-stat">
        <span class="dm-stat__label">群成员</span>
        <span class="dm-stat__value">{{ group.memberCount || group.memberTotal || '—' }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">消息</span>
        <span class="dm-stat__value">{{ group.session ? `${group.session.messages} 条` : '没聊过' }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">翻牌率</span>
        <span class="dm-stat__value">{{ pct(group.wakeProbability) }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">唤醒方式</span>
        <span class="dm-stat__value">{{ group.groupWake === 'always' ? '全都接' : '只认 @ / 叫名' }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">最后活跃</span>
        <span class="dm-stat__value">{{ group.session ? fmtStamp(group.session.lastAt) : '—' }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">事实卡</span>
        <span class="dm-stat__value">{{ group.facts.length }} 条</span>
      </div>
    </div>
  </div>

  <p class="dm-hint">
    群名来自 bot 的群列表（适配器掉线时只剩群号）。两个开关都直接改 config.override.yaml，
    lumi 两秒内自己重载，不用重启：<span class="g-mono">AI 开启</span> 改
    <span class="g-mono">gate.groups</span>（进不进群白名单），<span class="g-mono">主动开口</span> 改
    <span class="g-mono">proactive.groups</span>；但全局
    <span class="g-mono">proactive.enabled</span> 关着时，主动开口开了也不会生效。
  </p>
</template>

<script setup lang="ts">
  import { Switch } from 'ant-design-vue';

  defineProps({
    group: { type: Object, required: true },
    aiBusy: { type: String, default: '' },
    proactiveBusy: { type: String, default: '' },
    avatarBg: { type: Function, required: true },
    toggleAi: { type: Function, required: true },
    toggleProactive: { type: Function, required: true },
    fmtStamp: { type: Function, required: true },
    pct: { type: Function, required: true },
  });
</script>

<style lang="less" scoped>
  /* 指标条（.dm-stats*）与弱化说明（.dm-hint）走设计层规范；面板外观在 tokens.css 全局段 */
  @import '../_shared/dialog/dm.less';
</style>
