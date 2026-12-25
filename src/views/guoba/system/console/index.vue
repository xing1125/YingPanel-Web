<template>
  <PageWrapper title="">
    <div class="g-page cs-page">
      <!-- 页头：Bot 身份条（与荧面板同一套 db-hero 语言） -->
      <section class="db-hero cs-hero">
        <div class="db-hero__main cs-id">
          <div class="cs-id__ava">
            <img v-if="botAvatar" :src="botAvatar" alt="" />
            <span v-else>{{ botInitial }}</span>
            <i class="cs-id__dot" :class="{ 'is-on': status.online }" />
          </div>
          <div class="cs-id__text">
            <div class="db-hero__eyebrow">CONSOLE · {{ status.online ? 'ONLINE' : 'OFFLINE' }}</div>
            <div class="db-hero__title">
              控制台
              <span class="cs-id__up" :class="status.online ? 'is-on' : 'is-off'">{{ upText }}</span>
            </div>
            <div class="db-hero__desc">
              <span class="mono">{{ status.selfId || '—' }}</span>
              · {{ botMeta }}
              · 好友 {{ status.friendCount }} · 群 {{ status.groupCount }}
              <span v-if="readText" class="db-hero__time">· 读取于 {{ readText }}</span>
            </div>
            <div class="cs-id__chips">
              <span class="g-chip">实例 <b>{{ status.uins.length }}</b></span>
              <span class="g-chip">今日操作 <b>{{ todayOps }}</b></span>
              <span class="g-chip">最近记录 <b>{{ history.length }}</b></span>
              <span class="g-chip" :title="status.master || ''">
                主人 <b>{{ masterShort }}</b>
              </span>
            </div>
          </div>
        </div>
        <div class="db-hero__side">
          <span class="cs-hero__note">以 Bot 身份直发消息 / 模拟指令执行</span>
          <Button :loading="loading" @click="reloadAll">
            <Icon :icon="$gm('refresh')" :size="13" style="margin-right: 5px" />
            刷新
          </Button>
        </div>
      </section>

      <!-- 指标带 -->
      <section class="db-kpi cs-kpi">
        <article v-for="k in kpis" :key="k.key" class="db-kpi__card">
          <span class="db-kpi__icon" :style="{ background: k.bg }">
            <Icon :icon="$gm(k.icon)" :size="19" />
          </span>
          <div class="db-kpi__body">
            <div class="db-kpi__label">{{ k.label }}</div>
            <div class="db-kpi__value">{{ k.value }}</div>
            <div class="db-kpi__foot">{{ k.foot }}</div>
          </div>
        </article>
      </section>

      <!-- 三栏工作台 -->
      <div class="cs-body">
        <!-- 会话列表 -->
        <section class="cs-panel cs-targets">
          <header class="cs-panel__head">
            <div class="gm-panel__title">
              <i><Icon :icon="$gm('list')" :size="14" /></i>
              会话
            </div>
            <span class="gm-panel__extra">共 {{ targets.length }} 个</span>
          </header>

          <div class="cs-targets__tools">
            <GSegmented v-model="kind" :options="kindOpts" size="sm" label="会话类型" @change="onKindChange" />
            <GInput v-model="keyword" size="sm" :placeholder="kind === 'group' ? '搜索群号 / 名称' : '搜索好友昵称 / ID'" @press-enter="loadTargets">
              <template #prefix>
                <Icon :icon="$gm('search')" :size="12" />
              </template>
            </GInput>
          </div>

          <div class="cs-targets__list">
            <template v-if="loadingTargets">
              <div v-for="i in 5" :key="i" class="cs-target cs-target--skeleton">
                <span class="cs-sk-avatar" />
                <span class="cs-sk-lines">
                  <i class="cs-sk-line cs-sk-line--w70" />
                  <i class="cs-sk-line cs-sk-line--w40" />
                </span>
              </div>
            </template>

            <template v-else>
              <button
                v-for="t in targets"
                :key="t.id"
                type="button"
                class="cs-target"
                :class="{ 'is-active': current?.id === t.id }"
                @click="select(t)"
              >
                <span class="cs-target__avatar" :style="avatarStyle(t.id)">{{ initial(t.name) }}</span>
                <span class="cs-target__main">
                  <span class="cs-target__name">{{ displayName(t) }}</span>
                  <span class="cs-target__id">{{ shortId(t.id) }}</span>
                </span>
                <span class="cs-target__side">
                  <span v-if="lastAtOf(t.id)" class="cs-target__at">{{ lastAtOf(t.id) }}</span>
                  <span class="cs-target__go" aria-hidden="true">
                    <Icon :icon="$gm('chevron-right')" :size="11" />
                  </span>
                </span>
              </button>

              <GEmpty
                v-if="!targets.length"
                :title="keyword ? '没有匹配的会话' : `暂无${kind === 'group' ? '群聊' : '好友'}`"
                :desc="keyword ? '换个关键字试试' : 'bot 还没同步到会话列表'"
                :size="60"
                height="160px"
              />
            </template>
          </div>
        </section>

        <!-- 工作区 -->
        <section class="cs-panel cs-workspace">
          <header class="cs-ws__bar">
            <template v-if="current">
              <span class="cs-ws__avatar" :style="avatarStyle(current.id)">{{ initial(current.name) }}</span>
              <div class="cs-ws__meta">
                <div class="cs-ws__name">
                  {{ displayName(current) }}
                  <span class="g-chip">{{ kind === 'group' ? '群聊' : '好友' }}</span>
                </div>
                <div class="cs-ws__id">
                  <span class="cs-ws__id-text">{{ current.id }}</span>
                  <button type="button" class="cs-copy" @click="copyId">
                    <Icon :icon="$gm('copy')" :size="11" />
                    复制
                  </button>
                </div>
              </div>
            </template>
            <span v-else class="cs-ws__nohint">未选择会话 · 实时对话无需选择</span>
            <GSegmented v-model="tab" :options="tabOpts" size="sm" label="控制台模式" class="cs-ws__tabs" @change="onTabChange" />
          </header>

          <div v-if="!current" class="cs-ws__blank">
            <GEmpty
              title="从左侧选择一个会话"
              desc="选中群聊或好友后，可在此以 Bot 身份发消息、执行指令并查看捕获的回复"
              height="220px"
            />
          </div>

          <!-- 发消息 -->
          <div v-if="current && tab === 'send'" class="cs-pane">
            <div class="cs-box cs-box--grow">
              <div class="gm-panel__head">
                <div class="gm-panel__title">
                  <i><Icon :icon="$gm('mail')" :size="14" /></i>
                  发送消息
                </div>
                <span class="gm-panel__extra">单条最长 4000 字</span>
              </div>

              <div class="cs-editor">
                <textarea
                  ref="sendRef"
                  v-model="sendText"
                  class="cs-editor__area"
                  maxlength="4000"
                  placeholder="输入要发送的内容…"
                  @keydown="onEditorKeydown"
                />
                <div class="cs-editor__foot">
                  <span class="cs-editor__hint">
                    <span class="cs-kbd">Ctrl</span><span class="cs-kbd">Enter</span> 发送 · 直接调用协议端，插件不会收到
                  </span>
                  <span class="cs-editor__count" :class="{ 'is-warn': sendText.length >= 3800 }">
                    {{ sendText.length }} / 4000
                  </span>
                  <div class="cs-editor__actions">
                    <Button size="small" :disabled="!sendText" @click="sendText = ''">清空</Button>
                    <Button type="primary" size="small" :loading="sending" :disabled="!canSend" @click="doSend">发送</Button>
                  </div>
                </div>
              </div>
            </div>

            <div class="cs-box cs-sent">
              <div class="gm-panel__head">
                <div class="gm-panel__title">
                  <i><Icon :icon="$gm('clock')" :size="14" /></i>
                  本会话最近发送
                </div>
                <span class="gm-panel__extra">{{ sentToCurrent.length }} 条 · 收发记录在「最近记录」页</span>
              </div>
              <div class="cs-sent__body">
                <template v-if="sentToCurrent.length">
                  <div v-for="(s, i) in sentToCurrent" :key="s.at + String(i)" class="cs-sent__row">
                    <span class="cs-sent__time">{{ fmtTime(s.at) }}</span>
                    <span class="cs-sent__text" :title="s.text">{{ s.text }}</span>
                  </div>
                </template>
                <p v-else class="cs-sent__empty">还没有向该会话发送过消息</p>
              </div>
            </div>
          </div>

          <!-- 执行指令 -->
          <div v-else-if="current && tab === 'exec'" class="cs-pane">
            <div class="cs-box">
              <div class="gm-panel__head">
                <div class="gm-panel__title">
                  <i><Icon :icon="$gm('terminal')" :size="14" /></i>
                  执行指令
                </div>
                <span class="gm-panel__extra">走完整插件链路 · 回复可捕获</span>
              </div>

              <div class="cs-cmd">
                <GInput
                  ref="cmdRef"
                  v-model="cmdText"
                  size="lg"
                  placeholder="输入指令，例如 #状态 / #帮助 · 回车执行"
                  @press-enter="doExec"
                />
                <Button type="primary" size="large" :loading="execing" :disabled="!canExec" @click="doExec">执行</Button>
              </div>

              <div class="cs-opts">
                <label class="cs-opt" :class="{ 'is-on': opts.deliver }">
                  <div class="cs-opt__top">
                    <span class="cs-opt__title">真实发送</span>
                    <GSwitch v-model="opts.deliver" size="sm" />
                  </div>
                  <p class="cs-opt__desc">回复真的发到会话，关闭则仅本地预览</p>
                </label>
                <label class="cs-opt" :class="{ 'is-on': opts.asOwner }">
                  <div class="cs-opt__top">
                    <span class="cs-opt__title">群主身份</span>
                    <GSwitch v-model="opts.asOwner" size="sm" />
                  </div>
                  <p class="cs-opt__desc">以群主权限执行，用于测试管理指令</p>
                </label>
                <label class="cs-opt" :class="{ 'is-on': opts.confirm, 'is-danger': opts.confirm }">
                  <div class="cs-opt__top">
                    <span class="cs-opt__title">允许危险指令</span>
                    <GSwitch v-model="opts.confirm" size="sm" />
                  </div>
                  <p class="cs-opt__desc">放开二次确认，慎用</p>
                </label>
              </div>
            </div>

            <div class="cs-box cs-box--grow cs-output">
              <div class="gm-panel__head">
                <div class="gm-panel__title">
                  <i><Icon :icon="$gm('inbox')" :size="14" /></i>
                  捕获回复
                </div>
                <span v-if="execResult" class="gm-panel__extra">
                  {{ execResult.replies.length }} 条 · {{ execResult.elapsed }}ms
                  <span class="g-chip" :class="execResult.delivered ? 'is-warn' : ''">
                    {{ execResult.delivered ? '已发送' : '仅预览' }}
                  </span>
                </span>
              </div>
              <div class="cs-output__body">
                <template v-if="execResult?.replies.length">
                  <div v-for="(r, i) in execResult.replies" :key="i" class="cs-log">
                    <span class="cs-log__idx">{{ String(i + 1).padStart(2, '0') }}</span>
                    <span class="cs-log__text">{{ r }}</span>
                  </div>
                </template>
                <p v-else-if="execResult" class="cs-output__empty">
                  没有捕获到回复：可能没有插件命中这条指令，或该插件已被禁用
                </p>
                <p v-else class="cs-output__empty">执行后这里会显示插件的回复内容</p>
              </div>
            </div>
          </div>

          <!-- 最近记录 -->
          <div v-else-if="current" class="cs-pane">
            <div class="cs-box cs-box--grow">
              <div class="gm-panel__head">
                <div class="gm-panel__title">
                  <i><Icon :icon="$gm('clock')" :size="14" /></i>
                  全部操作记录
                </div>
                <span class="gm-panel__extra">
                  <Button size="small" :loading="loadingHistory" @click="loadHistory">
                    <Icon :icon="$gm('refresh')" :size="12" style="margin-right: 5px" />
                    刷新
                  </Button>
                </span>
              </div>
              <div class="cs-history">
                <div v-for="(h, i) in history" :key="i" class="cs-history__row">
                  <span class="g-chip" :class="h.action === 'exec' ? 'is-warn' : 'is-signed'">
                    {{ h.action === 'exec' ? '指令' : '消息' }}
                  </span>
                  <div class="cs-history__main">
                    <div class="cs-history__line">
                      <span class="cs-history__target">{{ displayName({ id: h.id, name: h.name || '' }, h.kind) }}</span>
                      <span class="cs-history__text">{{ h.cmd || h.text }}</span>
                    </div>
                    <div v-if="h.replies?.length" class="cs-history__reply">↳ {{ h.replies[0] }}</div>
                  </div>
                  <span class="cs-history__time">{{ fmtTime(h.at) }}</span>
                </div>
                <GEmpty
                  v-if="!history.length"
                  title="暂无操作记录"
                  desc="发一条消息或执行一次指令后，这里会留下痕迹"
                  height="180px"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- 右栏：动态 + 快捷指令 -->
        <aside class="cs-aside">
          <section class="cs-panel cs-activity">
            <header class="cs-panel__head">
              <div class="gm-panel__title">
                <i><Icon :icon="$gm('pulse')" :size="14" /></i>
                最近动态
              </div>
              <button type="button" class="cs-link" @click="gotoHistory">全部</button>
            </header>
            <div class="cs-activity__body">
              <div v-for="(h, i) in recentOps" :key="i" class="cs-act">
                <span class="cs-act__dot" :class="h.action === 'exec' ? 'is-exec' : 'is-send'" />
                <div class="cs-act__main">
                  <div class="cs-act__line">
                    <span class="cs-act__target">{{ displayName({ id: h.id, name: h.name || '' }, h.kind) }}</span>
                    <span class="cs-act__time">{{ fmtTime(h.at) }}</span>
                  </div>
                  <div class="cs-act__text">{{ h.cmd || h.text }}</div>
                </div>
              </div>
              <GEmpty
                v-if="!recentOps.length"
                title="还没有操作记录"
                desc="最近 7 条会出现在这里"
                :size="60"
                height="150px"
              />
            </div>
          </section>

          <section class="cs-panel cs-quick">
            <header class="cs-panel__head">
              <div class="gm-panel__title">
                <i><Icon :icon="$gm('zap')" :size="14" /></i>
                常用指令
              </div>
              <span class="gm-panel__extra">点击填入</span>
            </header>
            <div class="cs-quick__list">
              <button v-for="q in quickCmds" :key="q" type="button" class="cs-quick__item" @click="useCmd(q)">
                <span class="cs-quick__ico"><Icon :icon="$gm('terminal')" :size="12" /></span>
                <span class="cs-quick__cmd">{{ q }}</span>
                <span class="cs-quick__desc">{{ quickDesc[q] || '模拟执行' }}</span>
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
  import { Button, message } from 'ant-design-vue';
  import { PageWrapper } from '/@/components/Page';
  import { Icon } from '/@/components/Icon';
  import GEmpty from '../_shared/GEmpty.vue';
  import GSegmented from '../_shared/form/GSegmented.vue';
  import GInput from '../_shared/form/GInput.vue';
  import GSwitch from '../_shared/form/GSwitch.vue';
  import { fmtDateTime, fmtTimeShort } from '/@/utils/localTime';
  import { consoleApi, type ConsoleHistoryItem, type ConsoleStatus, type ConsoleTarget, type ExecResult } from './api';

  defineOptions({ name: 'Console' });

  const kindOpts = [
    { value: 'group', label: '群聊' },
    { value: 'friend', label: '好友' },
  ];
  const tabOpts = [
    { value: 'send', label: '发消息' },
    { value: 'exec', label: '执行指令' },
    { value: 'history', label: '最近记录' },
  ];
  const quickCmds = ['#状态', '#帮助', '#菜单', '#插件列表'];
  const quickDesc: Record<string, string> = {
    '#状态': '查看运行状态',
    '#帮助': '指令帮助',
    '#菜单': '功能菜单',
    '#插件列表': '已装插件',
  };

  const status = ref<ConsoleStatus>({
    online: false,
    uins: [],
    groupCount: 0,
    friendCount: 0,
    selfId: '',
    master: '',
  });
  /** 页头「读取于」时间戳：只在真正拉到状态后才落，避免显示 1970 */
  const loadedAt = ref(0);
  const kind = ref<'group' | 'friend'>('group');
  const tab = ref<'send' | 'exec' | 'history'>('send');
  const keyword = ref('');
  const targets = ref<ConsoleTarget[]>([]);
  const current = ref<ConsoleTarget | null>(null);
  const loading = ref(false);
  const loadingTargets = ref(false);
  const loadingHistory = ref(false);

  const sendText = ref('');
  const sending = ref(false);
  const cmdText = ref('');
  const execing = ref(false);
  const execResult = ref<ExecResult | null>(null);
  const history = ref<ConsoleHistoryItem[]>([]);
  const opts = reactive({ deliver: false, asOwner: true, confirm: false });

  const sendRef = ref<HTMLTextAreaElement>();
  const cmdRef = ref<any>();

  const canSend = computed(() => !!current.value && !!sendText.value.trim() && !sending.value);
  const canExec = computed(() => !!current.value && !!cmdText.value.trim() && !execing.value);
  const recentOps = computed(() => history.value.slice(0, 7));
  /** 当前会话最近发送的消息（发消息页底部回显，action==='send' 且 id 匹配） */
  const sentToCurrent = computed(() =>
    history.value.filter((h) => h.action !== 'exec' && h.id === current.value?.id && h.text).slice(0, 5),
  );
  const todayOps = computed(() => {
    const today = new Date().toDateString();
    return history.value.filter((h) => h.at && new Date(h.at).toDateString() === today).length;
  });

  /** 会话 → 最近一次操作时间。history 本身按时间倒序，取首次命中即可 */
  const lastAtMap = computed(() => {
    const m: Record<string, string> = {};
    for (const h of history.value) {
      if (h.at && !m[h.id]) m[h.id] = h.at;
    }
    return m;
  });

  function lastAtOf(id: string) {
    const at = lastAtMap.value[id];
    return at ? fmtTime(at) : '';
  }

  /* ---------------- 页头身份条 ---------------- */
  /** 老版本后端没有 bot 字段，这里全部按缺失降级，不报错 */
  const botProfile = computed(() => status.value?.bot ?? null);
  const botName = computed(() => botProfile.value?.name || '');
  const botAvatar = computed(() => botProfile.value?.avatar || '');
  const botInitial = computed(() => (botName.value ? botName.value.slice(0, 1) : 'B'));
  const botMeta = computed(() => {
    const p = botProfile.value;
    if (!p) return '运行时资料未上报';
    const parts = [p.adapter, p.version ? `v${p.version}` : ''].filter(Boolean);
    return parts.length ? parts.join(' · ') : '适配器未上报';
  });
  const upText = computed(() => {
    if (!status.value.online) return '离线';
    const ms = Number(botProfile.value?.uptimeMs) || 0;
    return ms ? `在线 ${durText(ms)}` : '在线';
  });
  const readText = computed(() => (loadedAt.value ? fmtDateTime(new Date(loadedAt.value).toISOString()) : ''));

  /** 主人 ID 是长 wxid，chip 里只留头尾，悬停看全 */
  const masterShort = computed(() => {
    const m = status.value.master || '';
    if (!m) return '未设置';
    return m.length > 14 ? `${m.slice(0, 8)}…${m.slice(-4)}` : m;
  });

  /** 指标卡：图标走 gm 线性族，配色与荧面板同一套渐变 */
  const kpis = computed(() => [
    {
      key: 'state',
      icon: 'pulse',
      bg: status.value.online
        ? 'linear-gradient(135deg, #57c483, #1a7a50)'
        : 'linear-gradient(135deg, #b9bec6, #6f757e)',
      label: '运行状态',
      value: status.value.online ? '在线' : '离线',
      foot: `${status.value.uins.length} 个实例在线`,
    },
    {
      key: 'group',
      icon: 'users',
      bg: 'linear-gradient(135deg, #6aa9f0, #2f5fb8)',
      label: '群聊',
      value: String(status.value.groupCount),
      foot: '可发送会话',
    },
    {
      key: 'friend',
      icon: 'user',
      bg: 'linear-gradient(135deg, #8a7bf2, #4c39bd)',
      label: '好友',
      value: String(status.value.friendCount),
      foot: '私聊可达',
    },
    {
      key: 'ops',
      icon: 'clock',
      bg: 'linear-gradient(135deg, #f0ae4e, #c06e13)',
      label: '今日操作',
      value: String(todayOps.value),
      foot: `最近 ${history.value.length} 条内`,
    },
  ]);

  /** 在线时长：只保留两级单位，避免「3 天 4 小时 5 分」这种长串 */
  function durText(ms: number) {
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d) return `${d} 天 ${h} 小时`;
    if (h) return `${h} 小时 ${m} 分`;
    return `${Math.max(m, 1)} 分钟`;
  }

  let searchTimer: any = null;
  /** 切会话类型清空 keyword 会触发 watch，用标志位避免同帧双重 loadTargets */
  let skipNextSearch = false;

  /* ---------------- 展示工具 ---------------- */
  /** 后端部分群/好友没有昵称，会返回字符串 'null'，统一按未命名处理 */
  function displayName(t: ConsoleTarget | null, k?: string) {
    const raw = (t?.name || '').trim();
    if (raw && raw !== 'null' && raw !== 'undefined') return raw;
    const kk = k || kind.value;
    const tail = (t?.id || '').replace(/@chatroom$/, '').slice(-4);
    return `${kk === 'group' ? '未命名群' : '未命名好友'} · ${tail}`;
  }

  function shortId(id: string) {
    return (id || '').replace(/@chatroom$/, '');
  }

  function initial(name: string) {
    const s = (name || '').trim();
    if (!s || s === 'null' || s === 'undefined') return '#';
    return s.slice(0, 1).toUpperCase();
  }

  /** 按 id 散列出色相，色相只体现在底色上，深浅主题都安全 */
  function avatarStyle(id: string) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
    return { background: `hsl(${h} 55% 50% / 0.18)` };
  }

  function fmtTime(at: string) {
    return fmtTimeShort(at) || '';
  }

  async function copyId() {
    const id = current.value?.id;
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      message.success('已复制 ID');
    } catch {
      message.warning('复制失败，请手动选择');
    }
  }

  /** 右栏快捷指令：填值并切到执行指令 tab */
  function useCmd(q: string) {
    cmdText.value = q;
    if (tab.value !== 'exec') {
      tab.value = 'exec';
    }
    nextTick(() => cmdRef.value?.focus?.());
  }

  function gotoHistory() {
    tab.value = 'history';
    loadHistory();
  }

  function onEditorKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (canSend.value) doSend();
    }
  }

  /* ---------------- 数据加载 ---------------- */
  async function loadStatus() {
    try {
      status.value = await consoleApi.getStatus();
      loadedAt.value = Number(status.value?.readAt) || Date.now();
    } catch (e: any) {
      message.error(e?.message || '读取 Bot 状态失败');
    }
  }

  async function loadTargets() {
    loadingTargets.value = true;
    try {
      targets.value = await consoleApi.getTargets(kind.value, keyword.value);
      if (!targets.value.some((t) => t.id === current.value?.id)) current.value = targets.value[0] || null;
    } catch (e: any) {
      targets.value = [];
      message.error(e?.message || '读取会话列表失败');
    } finally {
      loadingTargets.value = false;
    }
  }

  function onKindChange() {
    current.value = null;
    skipNextSearch = true;
    keyword.value = '';
    loadTargets();
  }

  function onTabChange() {
    if (tab.value === 'history') loadHistory();
  }

  function select(t: ConsoleTarget) {
    if (current.value?.id === t.id) return;
    current.value = t;
    execResult.value = null;
    // 选中即聚焦输入框，省一步点击
    nextTick(() => sendRef.value?.focus());
  }

  function onSearch() {
    if (skipNextSearch) {
      skipNextSearch = false;
      return;
    }
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadTargets, 260);
  }

  watch(keyword, onSearch);

  async function reloadAll() {
    loading.value = true;
    await loadStatus();
    await loadTargets();
    loading.value = false;
  }

  async function loadHistory() {
    loadingHistory.value = true;
    try {
      history.value = await consoleApi.getHistory(30);
    } catch {
      history.value = [];
    } finally {
      loadingHistory.value = false;
    }
  }

  async function doSend() {
    if (!current.value) return;
    sending.value = true;
    try {
      await consoleApi.send({ kind: kind.value, id: current.value.id, text: sendText.value });
      message.success('已发送');
      sendText.value = '';
      loadHistory();
    } catch (e: any) {
      message.error(e?.message || '发送失败');
    } finally {
      sending.value = false;
    }
  }

  async function doExec() {
    if (!current.value) return;
    execing.value = true;
    try {
      execResult.value = await consoleApi.exec({
        kind: kind.value,
        id: current.value.id,
        cmd: cmdText.value,
        deliver: opts.deliver,
        asOwner: opts.asOwner,
        confirm: opts.confirm,
      });
      loadHistory();
    } catch (e: any) {
      message.error(e?.message || '执行失败');
      execResult.value = null;
    } finally {
      execing.value = false;
    }
  }

  onMounted(async () => {
    await reloadAll();
    await loadHistory();
  });
</script>

<style lang="less" scoped>
  /* ---------------- 局部色板 ---------------- */
  .cs-page {
    --cs-accent: #2f86c4;
    --cs-accent-soft: rgb(47 134 196 / 9%);
    --cs-accent-line: rgb(47 134 196 / 30%);
    --cs-ok: #1f9d55;
    --cs-ok-soft: rgb(31 157 85 / 12%);
    --cs-danger: #d9534f;
    --cs-danger-soft: rgb(217 83 79 / 10%);
    --cs-mono: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace;

    display: flex;
    flex-direction: column;
    gap: 14px;
    min-height: 0;
  }

  html[data-theme='dark'] .cs-page {
    --cs-accent: #62a8ea;
    --cs-accent-soft: rgb(98 168 234 / 14%);
    --cs-accent-line: rgb(98 168 234 / 36%);
    --cs-ok: #4ec97f;
    --cs-ok-soft: rgb(78 201 127 / 14%);
    --cs-danger: #f08a86;
    --cs-danger-soft: rgb(240 138 134 / 14%);
  }

  /* ---------------- 页头：身份条 ---------------- */
  .cs-hero {
    flex-shrink: 0;

    &__note {
      font-size: 11.5px;
      color: var(--g-text-mute);
    }
  }

  .cs-id {
    display: flex;
    gap: 14px;
    align-items: center;
  }

  .cs-id__text {
    min-width: 0;
  }

  .cs-id__ava {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 52px;
    height: 52px;
    font-size: 20px;
    font-weight: 600;
    color: var(--g-blue);
    background: linear-gradient(135deg, var(--g-blue-soft), var(--g-chip-bg));
    border-radius: 16px;
    box-shadow: inset 0 0 0 1px var(--g-card-border-strong);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 16px;
    }
  }

  .cs-id__dot {
    position: absolute;
    right: -3px;
    bottom: -3px;
    width: 11px;
    height: 11px;
    background: var(--g-text-mute);
    border: 2px solid var(--g-card-bg);
    border-radius: 50%;

    &.is-on {
      background: var(--g-green);
      box-shadow: 0 0 0 3px rgb(63 174 114 / 16%);
    }
  }

  .cs-id__up {
    margin-left: 10px;
    padding: 2px 9px;
    font-size: 11px;
    font-weight: 500;
    color: var(--g-green);
    background: rgb(63 174 114 / 12%);
    border-radius: 999px;

    &.is-off {
      color: var(--g-red);
      background: rgb(217 83 79 / 14%);
    }
  }

  .cs-id__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 7px;

    .g-chip b {
      margin-left: 2px;
      font-weight: 600;
      color: var(--g-text);
      font-variant-numeric: tabular-nums;
    }
  }

  /* ---------------- 指标带 ---------------- */
  .cs-kpi {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    flex-shrink: 0;
  }

  /* ---------------- 三栏 ---------------- */
  .cs-body {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr) 296px;
    gap: 12px;
    flex: 1;
    /* 页头换成身份条后高度 +64，这里同步让位，保证三栏内部滚动而不是整页滚 */
    height: calc(100vh - 394px);
    min-height: 520px;
  }

  .cs-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: 16px;
  }

  /* 面板头：与荧面板同一条虚线分隔（标题/附加信息本身走设计层 gm-panel__*） */
  .cs-panel__head {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px 10px;
    border-bottom: 1px solid var(--g-card-border);
  }

  /* 面板内的小分区卡片：发消息 / 执行指令 / 回复 / 记录 都套一层，节奏统一 */
  .cs-box {
    display: flex;
    flex-direction: column;
    padding: 12px 14px 14px;
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
    border-radius: 12px;

    .gm-panel__head {
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
  }

  .cs-box--grow {
    flex: 1;
    min-height: 0;
  }

  /* ---------------- 左栏 ---------------- */
  .cs-targets {
    &__tools {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--g-card-border);
    }

    &__list {
      flex: 1;
      padding: 8px;
      overflow-y: auto;
    }
  }

  .cs-target {
    display: flex;
    gap: 10px;
    align-items: center;
    width: 100%;
    padding: 8px 9px;
    margin-bottom: 2px;
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 11px;
    transition: background 0.16s ease, border-color 0.16s ease;

    &:hover {
      background: var(--g-hover);

      .cs-target__go {
        opacity: 1;
        transform: none;
      }
    }

    &:focus-visible {
      outline: 2px solid var(--cs-accent);
      outline-offset: -2px;
    }

    &.is-active {
      background: var(--cs-accent-soft);
      border-color: var(--cs-accent-line);

      .cs-target__name {
        color: var(--cs-accent);
        font-weight: 650;
      }

      .cs-target__go {
        color: var(--cs-accent);
        opacity: 1;
        transform: none;
      }
    }

    &__avatar {
      display: grid;
      flex-shrink: 0;
      place-items: center;
      width: 32px;
      height: 32px;
      font-size: 13px;
      font-weight: 650;
      color: var(--g-text);
      border-radius: 10px;
    }

    &__main {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }

    &__name {
      overflow: hidden;
      font-size: 13px;
      color: var(--g-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__id {
      overflow: hidden;
      font-family: var(--cs-mono);
      font-size: 10.5px;
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__side {
      display: flex;
      flex-shrink: 0;
      gap: 6px;
      align-items: center;
    }

    &__at {
      font-family: var(--cs-mono);
      font-size: 10px;
      color: var(--g-text-mute);
      font-variant-numeric: tabular-nums;
    }

    &__go {
      flex-shrink: 0;
      color: var(--g-text-mute);
      opacity: 0;
      transform: translateX(-3px);
      transition: opacity 0.16s ease, transform 0.16s ease;
    }

    &--skeleton {
      cursor: default;
      pointer-events: none;
    }
  }

  .cs-sk-avatar {
    width: 32px;
    height: 32px;
    background: var(--g-chip-bg);
    border-radius: 10px;
    animation: cs-pulse 1.3s ease-in-out infinite;
  }

  .cs-sk-lines {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
  }

  .cs-sk-line {
    height: 9px;
    background: var(--g-chip-bg);
    border-radius: 5px;
    animation: cs-pulse 1.3s ease-in-out infinite;

    &--w70 {
      width: 70%;
    }

    &--w40 {
      width: 40%;
    }
  }

  @keyframes cs-pulse {
    0%,
    100% {
      opacity: 0.55;
    }
    50% {
      opacity: 1;
    }
  }

  /* ---------------- 工作区 ---------------- */
  .cs-workspace {
    min-width: 0;
  }

  .cs-ws__bar {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid var(--g-card-border);
  }

  .cs-ws__nohint {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    color: var(--g-text-mute);
  }

  .cs-ws__avatar {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 38px;
    height: 38px;
    font-size: 15px;
    font-weight: 700;
    color: var(--g-text);
    border-radius: 11px;
  }

  .cs-ws__meta {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .cs-ws__name {
    display: flex;
    gap: 8px;
    align-items: center;
    overflow: hidden;
    font-size: 14.5px;
    font-weight: 650;
    color: var(--g-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cs-ws__id {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }

  .cs-ws__id-text {
    overflow: hidden;
    font-family: var(--cs-mono);
    font-size: 11px;
    color: var(--g-text-mute);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cs-copy {
    display: inline-flex;
    gap: 3px;
    align-items: center;
    padding: 1px 6px;
    font-size: 11px;
    color: var(--g-text-mute);
    cursor: pointer;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    transition: all 0.16s ease;

    &:hover {
      color: var(--cs-accent);
      background: var(--cs-accent-soft);
      border-color: var(--cs-accent-line);
    }
  }

  .cs-ws__tabs {
    flex-shrink: 0;
  }

  /* 未选择目标 */
  .cs-ws__blank {
    display: grid;
    flex: 1;
    min-height: 0;
    place-items: center;
    padding: 24px;
  }

  /* 空态统一走 _shared/GEmpty.vue（荷花插画 + 标题 + 说明） */

  .cs-pane {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 14px 16px 16px;
  }

  /* 编辑器 */
  .cs-editor {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    background: var(--g-field-bg);
    border: 1px solid var(--g-field-border);
    border-radius: 12px;
    transition: border-color 0.16s ease, box-shadow 0.16s ease;

    &:focus-within {
      border-color: var(--cs-accent);
      box-shadow: 0 0 0 3px var(--cs-accent-soft);
    }

    &__area {
      flex: 1;
      min-height: 160px;
      padding: 12px 14px;
      font-family: inherit;
      font-size: 13px;
      line-height: 1.7;
      color: var(--g-text);
      resize: none;
      background: transparent;
      border: none;
      outline: none;

      &::placeholder {
        color: var(--g-text-mute);
      }
    }

    &__foot {
      display: flex;
      gap: 10px;
      align-items: center;
      padding: 9px 12px;
      background: var(--g-card-bg-soft);
      border-top: 1px solid var(--g-card-border);
    }

    &__hint {
      display: flex;
      flex: 1;
      gap: 4px;
      align-items: center;
      min-width: 0;
      overflow: hidden;
      font-size: 11.5px;
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__count {
      flex-shrink: 0;
      font-family: var(--cs-mono);
      font-size: 11px;
      color: var(--g-text-mute);
      font-variant-numeric: tabular-nums;

      /* 接近 4000 上限：琥珀警示（--g-amber 深浅主题各自有值） */
      &.is-warn {
        color: var(--g-amber);
        font-weight: 600;
      }
    }

    &__actions {
      display: flex;
      flex-shrink: 0;
      gap: 8px;
    }
  }

  .cs-kbd {
    display: inline-block;
    padding: 0 5px;
    font-family: var(--cs-mono);
    font-size: 10px;
    line-height: 16px;
    color: var(--g-text-sub);
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: 4px;
  }

  /* 发消息页：本会话最近发送回显 */
  .cs-sent {
    flex-shrink: 0;

    &__body {
      max-height: 172px;
      overflow-y: auto;
    }

    &__row {
      display: flex;
      gap: 10px;
      padding: 6px 0;
      font-size: 12px;
      line-height: 1.5;
      border-bottom: 1px dashed var(--g-card-border);

      &:last-child {
        border-bottom: none;
      }
    }

    &__time {
      flex-shrink: 0;
      font-family: var(--cs-mono);
      font-size: 10.5px;
      color: var(--g-text-mute);
      font-variant-numeric: tabular-nums;
    }

    &__text {
      overflow: hidden;
      color: var(--g-text-sub);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__empty {
      padding: 18px 8px;
      font-size: 12px;
      color: var(--g-text-mute);
      text-align: center;
    }
  }

  /* 指令 */
  .cs-cmd {
    display: flex;
    gap: 8px;
    align-items: center;

    .gc-input {
      flex: 1;
      min-width: 0;
    }
  }

  .cs-opts {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .cs-opt {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 10px 12px;
    cursor: pointer;
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
    border-radius: 11px;
    transition: border-color 0.16s ease, background 0.16s ease;

    &:hover {
      border-color: var(--g-card-border-strong);
    }

    &.is-on {
      background: var(--cs-accent-soft);
      border-color: var(--cs-accent-line);
    }

    &.is-danger.is-on {
      background: var(--cs-danger-soft);
      border-color: var(--cs-danger);
    }

    &__top {
      display: flex;
      gap: 8px;
      align-items: center;
      justify-content: space-between;
    }

    &__title {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--g-text);
      white-space: nowrap;
    }

    &__desc {
      font-size: 11px;
      line-height: 1.5;
      color: var(--g-text-mute);
    }
  }

  .cs-output {
    &__body {
      flex: 1;
      padding: 10px 12px;
      overflow-y: auto;
    }

    &__empty {
      padding: 22px 8px;
      font-size: 12px;
      color: var(--g-text-mute);
      text-align: center;
    }
  }

  .cs-log {
    display: flex;
    gap: 10px;
    padding: 5px 0;
    font-size: 12.5px;
    line-height: 1.65;
    border-bottom: 1px dashed var(--g-card-border);

    &:last-child {
      border-bottom: none;
    }

    &__idx {
      flex-shrink: 0;
      font-family: var(--cs-mono);
      font-size: 10.5px;
      color: var(--cs-accent);
      opacity: 0.8;
    }

    &__text {
      color: var(--g-text);
      word-break: break-word;
      white-space: pre-wrap;
    }
  }

  /* 全部记录 */
  .cs-history {
    flex: 1;
    min-height: 0;
    padding-right: 4px;
    overflow-y: auto;

    &__row {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 10px 2px;
      border-bottom: 1px solid var(--g-card-border);

      &:last-child {
        border-bottom: none;
      }
    }

    &__main {
      flex: 1;
      min-width: 0;
    }

    &__line {
      display: flex;
      gap: 8px;
      align-items: baseline;
      min-width: 0;
    }

    &__target {
      flex-shrink: 0;
      max-width: 170px;
      overflow: hidden;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--g-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__text {
      overflow: hidden;
      font-size: 12.5px;
      color: var(--g-text-sub);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__reply {
      margin-top: 3px;
      overflow: hidden;
      font-size: 11.5px;
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__time {
      flex-shrink: 0;
      padding-top: 1px;
      font-family: var(--cs-mono);
      font-size: 10.5px;
      color: var(--g-text-mute);
      font-variant-numeric: tabular-nums;
    }
  }

  /* ---------------- 右栏 ---------------- */
  .cs-aside {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
  }

  .cs-activity {
    flex: 1;
    min-height: 0;

    &__body {
      flex: 1;
      min-height: 0;
      padding: 8px 12px;
      overflow-y: auto;
    }
  }

  .cs-link {
    padding: 0;
    font-size: 11.5px;
    color: var(--cs-accent);
    cursor: pointer;
    background: transparent;
    border: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .cs-act {
    display: flex;
    gap: 9px;
    padding: 7px 0;

    &__dot {
      flex-shrink: 0;
      width: 6px;
      height: 6px;
      margin-top: 5px;
      border-radius: 50%;

      &.is-exec {
        background: var(--cs-accent);
      }

      &.is-send {
        background: var(--cs-ok);
      }
    }

    &__main {
      flex: 1;
      min-width: 0;
    }

    &__line {
      display: flex;
      gap: 8px;
      align-items: baseline;
      justify-content: space-between;
    }

    &__target {
      overflow: hidden;
      font-size: 12px;
      font-weight: 600;
      color: var(--g-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__time {
      flex-shrink: 0;
      font-family: var(--cs-mono);
      font-size: 10px;
      color: var(--g-text-mute);
    }

    &__text {
      overflow: hidden;
      font-size: 11.5px;
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .cs-quick {
    flex-shrink: 0;

    &__list {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 8px 10px;
    }

    &__item {
      display: flex;
      gap: 8px;
      align-items: center;
      padding: 7px 8px;
      text-align: left;
      cursor: pointer;
      background: transparent;
      border: none;
      border-radius: 8px;
      transition: background 0.16s ease;

      &:hover {
        background: var(--cs-accent-soft);

        .cs-quick__cmd {
          color: var(--cs-accent);
        }

        .cs-quick__ico {
          color: var(--cs-accent);
        }
      }
    }

    &__ico {
      display: inline-flex;
      flex-shrink: 0;
      color: var(--g-text-mute);
      transition: color 0.16s ease;
    }

    &__cmd {
      flex-shrink: 0;
      font-family: var(--cs-mono);
      font-size: 11.5px;
      color: var(--g-text);
      transition: color 0.16s ease;
    }

    &__desc {
      overflow: hidden;
      font-size: 11px;
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  /* ---------------- 响应式 ---------------- */
  @media (max-width: 1440px) {
    .cs-body {
      grid-template-columns: 290px minmax(0, 1fr);
    }

    .cs-aside {
      display: none;
    }
  }

  @media (max-width: 1120px) {
    .cs-body {
      display: flex;
      flex-direction: column;
      height: auto;
      min-height: 0;
    }

    .cs-targets {
      max-height: 240px;
    }

    .cs-opts {
      grid-template-columns: minmax(0, 1fr);
    }

    .cs-editor__hint {
      display: none;
    }

    .cs-aside {
      display: flex;
    }
  }

  @media (max-width: 760px) {
    .cs-kpi {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    /* 手机：指标卡压扁一档 */
    .cs-kpi .db-kpi__card {
      gap: 10px;
      padding: 12px 13px;
      border-radius: 14px;
    }

    .cs-kpi .db-kpi__icon {
      width: 30px;
      height: 30px;
      border-radius: 10px;
    }

    .cs-kpi .db-kpi__value {
      font-size: 19px;
    }

    .cs-kpi .db-kpi__foot {
      font-size: 10.5px;
    }

    /* 身份条在手机上收到两行，头像缩小留白给文字 */
    .cs-id {
      gap: 10px;
    }

    .cs-id__ava {
      width: 44px;
      height: 44px;
      font-size: 17px;
      border-radius: 14px;
    }

    .cs-hero__note {
      display: none;
    }

    /* 会话列表改成横向滑动的条带：手机上纵向每省 100px 都是可用的 */
    .cs-targets {
      max-height: none;
    }

    .cs-targets__tools {
      padding: 10px 10px 8px;
    }

    .cs-targets__list {
      display: flex;
      gap: 8px;
      padding: 8px 10px 10px;
      overflow-x: auto;
      overflow-y: hidden;
      scroll-snap-type: x proximity;
    }

    .cs-target {
      flex: 0 0 auto;
      width: 154px;
      margin-bottom: 0;
      scroll-snap-align: start;
    }

    .cs-target__name {
      font-size: 12.5px;
    }

    .cs-target__go {
      display: none;
    }

    /* 动态栏在手机上价值低于工作区，收起来（全量记录仍在「最近记录」） */
    .cs-aside {
      display: none;
    }

    .cs-ws__bar {
      flex-wrap: wrap;
      gap: 10px;
      padding: 12px;
    }

    .cs-ws__meta {
      flex: 1;
      min-width: 0;
    }

    .cs-ws__tabs {
      width: 100%;

      :deep(.g-seg__item) {
        flex: 1;
        text-align: center;
      }
    }

    .cs-pane {
      padding: 12px;
    }

    .cs-editor__area {
      min-height: 140px;
    }
  }
</style>
