<!--
  好友详情侧栏（index.vue 详情弹窗拆分之二）。只吃 friend 数据 + 回调：
  dlg、chat、主列区块（关系进度/迷你柱/事实卡等）都在父级，这里不做任何业务判断。
-->
<template>
  <div class="dm-panel">
    <div class="dm-user">
      <span class="dm-user__avatar" :style="{ background: avatarBg(friend.id) }">
        <img v-if="friend.avatar" :src="friend.avatar" alt="" />
        <template v-else>{{ (friend.name || '?').slice(0, 1) }}</template>
      </span>
      <div class="dm-user__body">
        <div class="dm-user__name" :title="friend.name">{{ friend.name || '未命名' }}</div>
        <div class="dm-user__id" :title="friend.id">{{ friend.id }}</div>
      </div>
    </div>

    <div class="dm-flags">
      <span v-if="friend.isOwner" class="lm-tag is-gold">主人</span>
      <span class="lm-tag" :class="friend.inWhitelist ? 'is-green' : ''">
        {{ friend.inWhitelist ? '私聊白名单' : '不在白名单' }}
      </span>
      <span v-if="!friend.found" class="lm-tag is-red">不在好友列表</span>
      <span v-if="friend.remark" class="lm-tag">备注 {{ friend.remark }}</span>
    </div>

    <div class="dm-toggle">
      <div class="dm-toggle__text">
        <b>AI 开启</b>
        <i>{{ friend.aiOn ? '会在私聊里回应她' : '不在白名单，私聊里不回应' }}</i>
      </div>
      <Switch
        size="small"
        :checked="friend.aiOn"
        :loading="aiBusy === friend.id"
        @change="(v) => toggleAi(friend, !!v)"
      />
    </div>

    <div class="dm-toggle">
      <div class="dm-toggle__text">
        <b>主动开口</b>
        <i>{{ friend.proactiveOn ? '她会主动找你说话' : '只回应，不主动开口' }}</i>
      </div>
      <Switch
        size="small"
        :checked="friend.proactiveOn"
        :loading="proactiveBusy === friend.id"
        @change="(v) => toggleProactive(friend, !!v)"
      />
    </div>

    <div class="dm-stats dm-stats--cols2 dm-stats--divider">
      <div class="dm-stat">
        <span class="dm-stat__label">好感分</span>
        <span class="dm-stat__value">{{ friend.affinity.recorded ? friend.affinity.score : '—' }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">档位</span>
        <span class="dm-stat__value">
          {{ friend.affinity.recorded ? `${friend.affinity.label} ${friend.affinity.level}/36` : '还没记过' }}
        </span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">今日</span>
        <span class="dm-stat__value">
          {{ friend.affinity.todayGain > 0 ? `+${friend.affinity.todayGain}` : '—' }}
        </span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">抽取轮次</span>
        <span class="dm-stat__value">{{ friend.turns }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">消息</span>
        <span class="dm-stat__value">{{ friend.session ? `${friend.session.messages} 条` : '没聊过' }}</span>
      </div>
      <div class="dm-stat">
        <span class="dm-stat__label">最后活跃</span>
        <span class="dm-stat__value">{{ friend.session ? fmtStamp(friend.session.lastAt) : '—' }}</span>
      </div>
    </div>
  </div>

  <div v-if="friend.aliases.length" class="dm-panel">
    <div class="dm-panel__title">历史别名 <span class="dm-block__meta">{{ friend.aliases.length }}</span></div>
    <div class="dm-flags">
      <span v-for="a in friend.aliases" :key="a" class="g-chip">{{ a }}</span>
    </div>
  </div>

  <p class="dm-hint">
    昵称走 names.json 缓存（适配器不给 card 时靠它，所以群成员也认得出来）；好感取 affinity.json；
    事实卡与摘要取 profile.json / digests.json。面板只读，不会改动她的记忆。
  </p>
</template>

<script setup lang="ts">
  import { Switch } from 'ant-design-vue';

  defineProps({
    friend: { type: Object, required: true },
    aiBusy: { type: String, default: '' },
    proactiveBusy: { type: String, default: '' },
    avatarBg: { type: Function, required: true },
    toggleAi: { type: Function, required: true },
    toggleProactive: { type: Function, required: true },
    fmtStamp: { type: Function, required: true },
  });
</script>

<style lang="less" scoped>
  /* 指标条（.dm-stats*）与弱化说明（.dm-hint）走设计层规范；面板外观在 tokens.css 全局段 */
  @import '../_shared/dialog/dm.less';
</style>
