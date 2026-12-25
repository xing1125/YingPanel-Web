<template>
  <PageWrapper title="">
    <div class="db g-page lm">
      <!-- ============================ 页头 ============================ -->
      <section class="db-hero">
        <div class="db-hero__main lm-id" v-show="tab !== 'star'">
          <!-- 星图页隐藏身份块：星空吃满页面，页签条和刷新留在页头右侧 -->
          <div class="lm-id__ava">
            <img v-if="botAvatar" :src="botAvatar" alt="" />
            <span v-else>{{ botName.slice(0, 1) }}</span>
            <i class="lm-id__dot" :class="{ 'is-on': bot?.online }" />
          </div>
          <div class="lm-id__text">
            <div class="db-hero__eyebrow">LUMI · {{ bot?.online ? 'ONLINE' : 'OFFLINE' }}</div>
            <div class="db-hero__title">
              {{ botName }}
              <span v-if="uptimeText" class="lm-id__up">{{ uptimeText }}</span>
            </div>
            <div class="db-hero__desc">
              <span class="mono">{{ botUin || '—' }}</span>
              · {{ botMeta }}
              ·
              <template v-if="bot?.online">好友 {{ bot.friends }} · 群 {{ bot.groups }}</template>
              <template v-else>bot 没连上，好友/群列表读不到</template>
              <span v-if="loadedAt" class="db-hero__time">· 读取于 {{ fmtStamp(loadedAt) }}</span>
            </div>
            <div class="lm-id__chips">
              <span class="g-chip">私聊白名单 <b>{{ bot?.gate.users ?? 0 }}</b></span>
              <span class="g-chip">群白名单 <b>{{ bot?.gate.groups ?? 0 }}</b></span>
              <span class="g-chip" :class="{ 'is-warn': missingGate > 0 }">
                白名单缺口 <b>{{ bot ? missingGate : '—' }}</b>
              </span>
              <span class="g-chip">主人 <b>{{ bot?.ownerName || bot?.owner || '未设置' }}</b></span>
            </div>
          </div>
        </div>
        <div class="db-hero__side">
          <Button :loading="loading" @click="loadAll">
            <Icon :icon="$gm('refresh')" :size="13" style="margin-right: 5px" />
            刷新
          </Button>
        </div>
      </section>

      <!-- 顶层 tab 栏：独立一行，与面板其他页的分段器位置语言一致 -->
      <nav class="lm-tabbar" aria-label="面板分页">
        <GSegmented v-model="tab" :options="TABS" label="面板分页" @change="onTab" />
      </nav>

      <!-- 概览带已按三屏重排拆掉：当日运营 → 实时页「今日带」，存量结构 → 「记忆与好感」页头 -->

      <!-- ============================ 看板（原生实时流） ============================ -->
      <!-- 2026-11-06：2.5D iframe 驾驶舱退役——静态快照 60s 才更新一跳，且白壳面板 + 深色 iframe
           两套视觉打架。概览回归原生 LiveTab：/live 10s 轻轮询 + /metrics 60s 全指标，
           数字与图表随数据变化平滑动画，深浅主题跟随面板。 -->
      <LiveTab
        v-show="tab === 'dash'"
        :metrics="metrics"
        :today="todayBand"
        :visible="tab === 'dash'"
        :pct="pct"
        :gm="$gm"
        :mem-cards="memCards"
        :online="bot?.online"
        :uptime="uptimeText"
        :avatar="botAvatar"
      />
      <!-- 实时流即概览：概览 = 今天（实时带） + 存量结构（趋势 / 模型 / 记忆 / 关系） -->
      <!-- 注意：概览（驾驶舱，实时运营数据）与星图（她的记忆宇宙）是两个页面，互不包含 -->

      <!-- ============================ 星图（独立全屏页） ============================ -->
      <!-- 2026-11-07：从「记忆 → 体检」独立出来。体检页回归数据与管理，
           大星图在这里全屏铺开，active 门控轮询（不可见不拉数据）。 -->
      <LifeTab v-show="tab === 'life'" :active="tab === 'life'" @goto-memory="tab = 'mem'" />

      <StarMapPage v-show="tab === 'star'" :active="tab === 'star'" />

      <!-- ============================ 记忆 ============================ -->
      <MemoryDomain
        v-show="tab === 'mem'"
        :gm="$gm"
        :stock-band="stockBand"
        :stats="stats"
        :affinity-columns="affinityColumns"
        :peer-columns="peerColumns"
        :loading="loading"
        :fmt-time="fmtTime"
        :diary-data="diaryData"
        :diary-cards="diaryCards"
        :diary-rows="diaryRows"
        :fmt-stamp="fmtStamp"
        :longterm-data="longtermData"
        :longterm-cards="longtermCards"
        :longterm-files="longtermFiles"
        :load-errors="loadErrors"
        :pull-stats="pullStats"
        :pull-memory="pullMemory"
        :open-diary-edit="openDiaryEdit"
        :open-chat="openChat"
        @goto-star="tab = 'star'"
      />

      <!-- ============================ 关系 ============================ -->
      <RelationDomain
        v-show="tab === 'rel'"
        :gm="$gm"
        :load-errors="loadErrors"
        :pull-info="pullInfo"
        :friend-rows="friendRows"
        :friend-columns="friendColumns"
        :kw-friend="kwFriend"
        :loading="loading"
        :ai-busy="aiBusy"
        :proactive-user-busy="proactiveUserBusy"
        :owner="info?.owner || ''"
        :friend-total="info?.friends.length ?? 0"
        :missing-text="missingText"
        :batch-busy="batchBusy"
        :open-friend="openFriend"
        :toggle-friend-ai="toggleFriendAi"
        :toggle-friend-proactive="toggleFriendProactive"
        :batch-toggle-ai="batchToggleAi"
        :group-rows="groupRows"
        :group-columns="groupColumns"
        :kw-group="kwGroup"
        :proactive-busy="proactiveBusy"
        :group-total="info?.groups.length ?? 0"
        :gate-count="bot?.gate.groups ?? 0"
        :proactive-summary="proactiveSummary"
        :global-off="info?.proactive?.enabled === false"
        :open-group="openGroup"
        :toggle-group-ai="toggleGroupAi"
        :toggle-proactive="toggleProactive"
        @update:kwFriend="kwFriend = $event"
        @update:kwGroup="kwGroup = $event"
      />

      <!-- ============================ 设置（页内分段：控制台 / 形象 / 房间 / 运维） ============================ -->
      <section v-show="tab === 'setting'" class="set-domain">
        <div class="set-domain__hd">
          <GSegmented v-model="setTab" :options="SET_SUB" label="设置分段" />
        </div>

        <ConsoleTab v-show="setTab === 'console'" :gm="$gm" />
        <AssetDomain v-show="setTab === 'img'" />
        <RoomCard v-show="setTab === 'room'" />
        <OpsDomain
          v-show="setTab === 'ops'"
          initial-sub="check"
          hide-seg
          :overview="overview"
          :loading="loading"
          :fmt-stamp="fmtStamp"
          :pct="pct"
          :gm="$gm"
          :level-icon="levelIcon"
          :proactive-text="proactiveText"
          :chain-text="chainText"
          :metrics="metrics"
          :today="todayBand"
          :mem-cards="memCards"
          :load-errors="loadErrors"
          :metrics-fails="metricsFails"
          :live-fails="liveFails"
          :pull-overview="pullOverview"
          :pull-metrics="pullMetrics"
          :pull-live="pullLive"
        />
      </section>

      <!-- 日记编辑：一天最多三行、每行 60 字（与生成纪律一致） -->
      <div v-if="diaryEdit.on" class="g-card lm-diary-edit" role="dialog" aria-modal="true">
        <header class="gm-panel__title" style="margin-bottom: 10px">
          <b>改这一篇 · {{ diaryEdit.label }}</b>
          <span class="gm-panel__extra">{{ diaryEdit.lines.length }}/3 行 · 每行 ≤60 字</span>
        </header>
        <textarea
          v-model="diaryEdit.text"
          rows="4"
          maxlength="200"
          placeholder="一行一句；留空行会被丢掉"
          style="width: 100%"
        />
        <p style="margin: 8px 0 0; font-size: var(--ui-fs-1); color: var(--g-text-mute)">
          不能出现「荧」（用「我」）。保存后标「已人工修订」，她下次读到这篇时知道被动过。
        </p>
        <p v-if="diaryEdit.err" style="margin: 8px 0 0; font-size: var(--ui-fs-2); color: #ff8f8f">{{ diaryEdit.err }}</p>
        <div style="display: flex; gap: 8px; margin-top: 12px">
          <button type="button" class="lm-retry" :disabled="diaryEdit.saving" @click="saveDiaryEdit">
            {{ diaryEdit.saving ? '保存中…' : '保存' }}
          </button>
          <button type="button" class="lm-retry" @click="diaryEdit.on = false">取消</button>
        </div>
      </div>

      <!-- ============================ 详情弹窗（好友 / 群 / 聊天记录，壳拆入 DetailDrawer.vue） ============================ -->
      <DetailDrawer
        :dlg="dlg"
        :dlg-eyebrow="dlgEyebrow"
        :friend="friend"
        :group="group"
        :chat="chat"
        :ai-busy="aiBusy"
        :proactive-user-busy="proactiveUserBusy"
        :proactive-busy="proactiveBusy"
        :avatar-bg="avatarBg"
        :toggle-friend-ai="toggleFriendAi"
        :toggle-friend-proactive="toggleFriendProactive"
        :toggle-group-ai="toggleGroupAi"
        :toggle-proactive="toggleProactive"
        :fmt-stamp="fmtStamp"
        :fmt-time="fmtTime"
        :load-more="loadMoreChat"
        :pct="pct"
      />
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import './tokens.css';
  import { computed, nextTick, onMounted, onUnmounted, reactive, ref, unref, watch } from 'vue';
  import { Button, Spin, Switch, Table, Tag } from 'ant-design-vue';
  import { PageWrapper } from '/@/components/Page';
  import { memoryMediaUrl } from './api';
  import { Icon } from '/@/components/Icon';
  import { fmtDateTime } from '/@/utils/localTime';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { useECharts } from '/@/hooks/web/useECharts';
  import { useRootSetting } from '/@/hooks/setting/useRootSetting';
  import { ThemeEnum } from '/@/enums/appEnum';
  import GEmpty from '../_shared/GEmpty.vue';
  import GModal from '../_shared/dialog/GModal.vue';
  import GSearch from '../_shared/form/GSearch.vue';
  import GSegmented from '../_shared/form/GSegmented.vue';
  import AssetDomain from './AssetDomain.vue';
  import RoomCard from './RoomCard.vue';
  import MemoryDomain from './MemoryDomain.vue';
  import RelationDomain from './RelationDomain.vue';
  import OpsDomain from './OpsDomain.vue';
  import LiveTab from './LiveTab.vue';
  import ConsoleTab from './ConsoleTab.vue';
  import StarMapPage from './StarMapPage.vue';
  import LifeTab from './LifeTab.vue';
  import LiveMemCards from './LiveMemCards.vue';
  import ChatDrawer from './ChatDrawer.vue';
  import FriendDrawer from './FriendDrawer.vue';
  import GroupDrawer from './GroupDrawer.vue';
  import DrawerMain from './DrawerMain.vue';
  import DetailDrawer from './DetailDrawer.vue';
  import { usePolling } from './usePolling';
  import { thousands } from '../_shared/stats';
  import {
    lumiApi,
    type LumiBot,
    type LumiDiary,
    type LumiFriendDetail,
    type LumiGroupDetail,
    type LumiInfo,
    type LumiLive,
    type LumiLongterm,
    type LumiMetrics,
    type LumiMsg,
    type LumiOverview,
    type LumiStats,
  } from './api';

  defineOptions({ name: 'Lumi' });

  // 一级入口 5 个：看（概览 / 星图 / 记忆 / 关系）+ 改（设置）。
  // 概览 = 实时运营驾驶舱（LiveTab）；星图 = 她的记忆宇宙（StarMapPage），两个独立页面。
  const TABS = [
    { value: 'dash', label: '概览' },
    { value: 'life', label: '生活' },
    { value: 'star', label: '星图' },
    { value: 'mem', label: '记忆' },
    { value: 'rel', label: '关系' },
    { value: 'setting', label: '设置' },
  ];

  const tab = ref<'dash' | 'life' | 'star' | 'mem' | 'rel' | 'setting'>('dash');

  /** 设置页分段：控制台 / 形象 / 房间 / 运维 */
  const SET_SUB = [
    { value: 'console', label: '控制台' },
    { value: 'img', label: '形象' },
    { value: 'room', label: '房间' },
    { value: 'ops', label: '健康' },
  ];
  const setTab = ref<'console' | 'img' | 'room' | 'ops'>('console');
  const loading = ref(false);
  // 三态覆盖：每个数据源独立失败位（页签内给出「读取失败 + 重试」，不再只靠页头横幅）
  const loadErrors = reactive({ overview: '', info: '', stats: '', memory: '' });
  const kwFriend = ref('');
  const kwGroup = ref('');
  const loadedAt = ref(0);

  const overview = ref<LumiOverview>();
  const info = ref<LumiInfo>();
  const stats = ref<LumiStats>();
  const bot = ref<LumiBot>();

  /* ------------------------------ 加载 ------------------------------ */

  const { createMessage: $message } = useMessage();

  async function pullOverview() {
    try {
      overview.value = await lumiApi.overview();
      bot.value = await lumiApi.bot().catch(() => undefined);
      loadedAt.value = Date.now();
      loadErrors.overview = '';
    } catch (e: any) {
      loadErrors.overview = `读取概览失败：${e?.message || e}`;
    }
  }

  async function pullInfo() {
    try {
      info.value = await lumiApi.info();
      loadErrors.info = '';
    } catch (e: any) {
      loadErrors.info = `读取好友/群失败：${e?.message || e}`;
    }
  }

  async function pullStats() {
    try {
      stats.value = await lumiApi.stats();
      loadErrors.stats = '';
    } catch (e: any) {
      loadErrors.stats = `读取统计失败：${e?.message || e}`;
    }
  }

  async function loadAll() {
    loading.value = true;
    await pullOverview();
    loading.value = false;
    // 另外两块互不影响，并行拉
    await Promise.all([pullInfo(), pullStats()]);
    // 停在「记忆」域时，刷新也顺手把副库重读一遍
    if (tab.value === 'mem') await pullMemory();
  }

  function onTab() {
    if (!info.value || !stats.value) loadAll();
    // 副库只在切过去时拉，不进轮询（日记现为「记忆」域的子视图）
    if (tab.value === 'mem' && !diaryData.value) pullMemory();
  }

  onMounted(loadAll);

  /* ------------------------------ 获取信息：详情弹窗 ------------------------------ */

  const dlg = reactive({
    open: false,
    kind: '' as '' | 'friend' | 'group' | 'chat',
    title: '',
    sub: '',
    peer: '',
    loading: false,
  });

  const friend = ref<LumiFriendDetail>();
  const group = ref<LumiGroupDetail>();
  const chat = reactive({ rows: [] as LumiMsg[], hasMore: false, total: 0, loading: false });

  /** 弹窗顶部的英文字眉：跟群数据 / 用户数据两个模块保持一致 */
  const dlgEyebrow = computed(() => {
    if (dlg.kind === 'group') return 'GROUP PROFILE';
    if (dlg.kind === 'chat') return 'CONVERSATION';
    return 'FRIEND PROFILE';
  });

  /** 36 档的 6 个段名，进度条下面当刻度 */
  /* AFF_STEPS / relWidth 也随主列进 DrawerMain.vue */

  /** 头像底色：按 id 稳定取一个渐变，跟用户数据模块一样不吃图片 */
  function avatarBg(id: string) {
    const palette = [
      'linear-gradient(135deg, #57c483, #1a7a50)',
      'linear-gradient(135deg, #6aa9f0, #2f5fb8)',
      'linear-gradient(135deg, #8a7bf2, #4c39bd)',
      'linear-gradient(135deg, #f0ae4e, #c06e13)',
      'linear-gradient(135deg, #ef6d8d, #b8325a)',
      'linear-gradient(135deg, #4fc4c4, #1c7d7d)',
    ];
    let h = 0;
    for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) % 997;
    return palette[h % palette.length];
  }

  /* ---------- 弹窗内容：好友 / 群 二选一，字段名一样好复用 ---------- */

  /* curFacts / curLoops / curDigest / spark* / relWidth / AFF_STEPS 随主列进 DrawerMain.vue */

  function resetChat(rows: LumiMsg[], total: number) {
    chat.rows = rows.slice();
    chat.total = total;
    chat.hasMore = total > rows.length;
  }

  async function openFriend(id: string) {
    dlg.open = true;
    dlg.kind = 'friend';
    dlg.title = '好友详情';
    dlg.sub = id;
    dlg.peer = `private:${id}`;
    dlg.loading = true;
    friend.value = undefined;
    group.value = undefined;
    resetChat([], 0);
    try {
      const d = await lumiApi.friend(id);
      friend.value = d;
      dlg.title = d.name || '好友详情';
      dlg.sub = d.id;
      dlg.peer = d.peer;
      if (d.session) resetChat(d.recent, d.session.messages);
    } catch (e: any) {
      $message.error(`读取好友详情失败：${e?.message || e}`);
    } finally {
      dlg.loading = false;
    }
  }

  /* ------------------------ 开关：AI 开启（白名单）/ 主动开口 ------------------------ */

  /** 正在保存的 id，用来只让那一个开关转圈 */
  const proactiveBusy = ref('');
  const aiBusy = ref('');
  const proactiveUserBusy = ref('');

  /** 就地同步列表/详情里的某个开关状态（乐观更新先行，失败时用 !next 回滚） */
  function applyToggle(list, detail, id, key, next) {
    for (const row of list ?? []) {
      if (row.id === id) row[key] = next
    }
    if (detail && detail.id === id) detail[key] = next
  }

  async function toggleFriendAi(row, next) {
    const id = String(row.id || '')
    if (!id || aiBusy.value) return
    aiBusy.value = id
    // 乐观更新：本地先行，失败按原值回滚
    applyToggle(info.value?.friends, friend.value, id, 'aiOn', next)
    try {
      const res = await lumiApi.setGateUser(id, next)
      if (info.value?.gate && Array.isArray(res?.list)) info.value.gate.users = res.list
      $message.success(next ? `已开启「${row.name || id}」的 AI` : `已关闭「${row.name || id}」的 AI`)
    } catch (e) {
      applyToggle(info.value?.friends, friend.value, id, 'aiOn', !next)
      $message.error(`保存失败：${e?.message || e}`)
    } finally {
      aiBusy.value = ''
    }
  }

  async function toggleGroupAi(row, next) {
    const id = String(row.id || '')
    if (!id || aiBusy.value) return
    aiBusy.value = id
    // 乐观更新：本地先行，失败按原值回滚
    applyToggle(info.value?.groups, group.value, id, 'aiOn', next)
    try {
      const res = await lumiApi.setGateGroup(id, next)
      if (info.value?.gate && Array.isArray(res?.list)) info.value.gate.groups = res.list
      $message.success(next ? `已开启「${row.name || id}」的 AI` : `已关闭「${row.name || id}」的 AI`)
    } catch (e) {
      applyToggle(info.value?.groups, group.value, id, 'aiOn', !next)
      $message.error(`保存失败：${e?.message || e}`)
    } finally {
      aiBusy.value = ''
    }
  }

  async function toggleFriendProactive(row, next) {
    const id = String(row.id || '')
    if (!id || proactiveUserBusy.value) return
    proactiveUserBusy.value = id
    // 乐观更新：本地先行，失败按原值回滚
    applyToggle(info.value?.friends, friend.value, id, 'proactiveOn', next)
    try {
      const res = await lumiApi.setProactiveUser(id, next)
      if (info.value?.proactive && Array.isArray(res?.list)) {
        info.value.proactive.users = res.list
        info.value.proactive.usersEmpty = res.list.length === 0
      }
      $message.success(next ? `「${row.name || id}」会主动开口了` : `「${row.name || id}」不再主动开口`)
    } catch (e) {
      applyToggle(info.value?.friends, friend.value, id, 'proactiveOn', !next)
      $message.error(`保存失败：${e?.message || e}`)
    } finally {
      proactiveUserBusy.value = ''
    }
  }

  /** 批量开关当前筛选出的好友的 AI：顺序请求防打爆，逐行乐观 + 失败回滚，汇总 toast */
  const batchBusy = ref(false);

  async function batchToggleAi(next: boolean) {
    if (batchBusy.value) return;
    const rows = (friendRows.value ?? []).filter((r) => r.id);
    if (!rows.length) {
      $message.warning('没有可操作的好友');
      return;
    }
    batchBusy.value = true;
    let ok = 0;
    let fail = 0;
    for (const row of rows) {
      const id = String(row.id);
      applyToggle(info.value?.friends, friend.value, id, 'aiOn', next);
      try {
        const res = await lumiApi.setGateUser(id, next);
        if (info.value?.gate && Array.isArray(res?.list)) info.value.gate.users = res.list;
        ok += 1;
      } catch {
        applyToggle(info.value?.friends, friend.value, id, 'aiOn', !next);
        fail += 1;
      }
    }
    batchBusy.value = false;
    if (fail) $message.error(`批量${next ? '开启' : '关闭'} AI：成功 ${ok} 人，失败 ${fail} 人`);
    else $message.success(`已${next ? '开启' : '关闭'} ${ok} 人的 AI`);
  }

  const proactiveSummary = computed(() => {
    const p = info.value?.proactive;
    if (!p) return '—';
    if (p.enabled === false) return '全局关';
    const n = p.groups?.length ?? 0;
    return n ? `${n} 个群` : '没开任何群';
  });

  /** 群号归一化，和后端 _groupKey 保持同一套规则 */
  const groupKey = (id: string) => (String(id).endsWith('@chatroom') ? String(id) : `${id}@chatroom`);

  async function toggleProactive(row: { id: string; name?: string }, next: boolean) {
    const gid = String(row.id || '');
    if (!gid || proactiveBusy.value) return;
    proactiveBusy.value = gid;
    const label = row.name || gid;
    // 乐观更新：本地先行（列表 + 详情），失败按原值回滚
    for (const g of info.value?.groups ?? []) {
      if (groupKey(g.id) === groupKey(gid)) g.proactiveOn = next;
    }
    if (group.value && groupKey(group.value.id) === groupKey(gid)) {
      group.value.proactiveOn = next;
    }
    try {
      const res = await lumiApi.setProactiveGroup(gid, next);
      // 成功后回填服务端的名单口径，列表、详情、全局名单三处保持一致
      if (info.value?.proactive && Array.isArray(res?.groups)) info.value.proactive.groups = res.groups;
      $message.success(next ? `「${label}」会主动开口了` : `「${label}」不再主动开口`);
    } catch (e: any) {
      for (const g of info.value?.groups ?? []) {
        if (groupKey(g.id) === groupKey(gid)) g.proactiveOn = !next;
      }
      if (group.value && groupKey(group.value.id) === groupKey(gid)) {
        group.value.proactiveOn = !next;
      }
      $message.error(`保存失败：${e?.message || e}`);
    } finally {
      proactiveBusy.value = '';
    }
  }

  async function openGroup(id: string) {
    dlg.open = true;
    dlg.kind = 'group';
    dlg.title = '群详情';
    dlg.sub = id;
    dlg.peer = `group:${id}`;
    dlg.loading = true;
    group.value = undefined;
    friend.value = undefined;
    resetChat([], 0);
    try {
      const d = await lumiApi.group(id);
      group.value = d;
      dlg.title = d.name || '群详情';
      dlg.sub = d.id;
      dlg.peer = d.peer;
      if (d.session) resetChat(d.recent, d.session.messages);
    } catch (e: any) {
      error.value = `读取群详情失败：${e?.message || e}`;
    } finally {
      dlg.loading = false;
    }
  }

  async function openChat(peer: string, name?: string) {
    dlg.open = true;
    dlg.kind = 'chat';
    dlg.title = name || peer;
    dlg.sub = peer;
    dlg.peer = peer;
    dlg.loading = true;
    friend.value = undefined;
    group.value = undefined;
    resetChat([], 0);
    try {
      const d = await lumiApi.messages(peer, 60, 0);
      chat.rows = d.rows;
      chat.total = d.total;
      chat.hasMore = d.hasMore;
      dlg.title = d.name || name || peer;
    } catch (e: any) {
      error.value = `读取聊天记录失败：${e?.message || e}`;
    } finally {
      dlg.loading = false;
    }
  }

  async function loadMoreChat() {
    if (!chat.rows.length || chat.loading) return;
    chat.loading = true;
    try {
      const before = chat.rows[0]?.t ?? 0;
      const d = await lumiApi.messages(dlg.peer, 60, before);
      chat.rows = [...d.rows, ...chat.rows];
      chat.hasMore = d.hasMore;
      if (d.total) chat.total = d.total;
    } catch (e: any) {
      error.value = `加载更早的记录失败：${e?.message || e}`;
    } finally {
      chat.loading = false;
    }
  }

  /* ------------------------------ 展示 ------------------------------ */

  function levelIcon(level: string) {
    return level === 'ok' ? 'success' : level === 'warn' ? 'warning' : 'error';
  }

  /* ---------- 今日带（实时屏一）/ 存量带（记忆与好感页头） ---------- */

  /** 屏一 · 今日带：只放当日运营指标；存量结构（好友/群/会话/事实卡）挪去「记忆与好感」页头 */
  const todayBand = computed(() => {
    const b = overview.value?.budget;
    const li = liveInfo.value;
    const tokens = li?.todayTokens ?? b?.used;
    const calls = li?.todayCalls ?? b?.calls;
    const ratio = li?.ratio ?? b?.ratio ?? 0;
    const limit = b?.limit ?? 0;
    const warn = !!b && b.mode !== 'normal';
    const mode = b?.mode === 'stop' ? '已停' : b?.mode === 'short' ? '压缩回复' : '正常';
    return {
      tokens,
      calls,
      ratio,
      limit,
      peers: li?.peers,
      bar: ratio ? Math.min(100, Math.round(ratio * 100)) : 0,
      warn,
      modeText: limit ? `${mode} · ${thousands(b?.used ?? 0)} / ${thousands(limit)} token` : '未设预算上限',
    };
  });

  /** 记忆与好感页头：存量结构四项 */
  const stockBand = computed(() => {
    const c = overview.value?.counts;
    const g = overview.value?.gate;
    const v = (n?: number) => (n === undefined ? '—' : n);
    return [
      { label: '好友', value: v(c?.friends), foot: `白名单 ${g?.users.length ?? 0} 人` },
      { label: '群', value: v(c?.groups), foot: `白名单 ${g?.groups.length ?? 0} 个` },
      { label: '会话', value: v(liveInfo.value?.peers ?? c?.peers), foot: `私聊 ${c?.privatePeers ?? 0} · 群 ${c?.groupPeers ?? 0}` },
      { label: '事实卡', value: v(c?.facts), foot: `未完的事 ${c?.loops ?? 0} 件` },
    ];
  });

  const chainText = computed(() => {
    const chain = overview.value?.llm.chain ?? [];
    if (!chain.length) return '没有可用端点';
    return chain.map((t) => `${t.tag}(${t.model}${t.keyed ? '' : '，无 key'})`).join(' → ');
  });

  /** 主动开口：今天发了几次、还能发几次、最后一次找的谁（原来面板完全看不到） */
  const proactiveText = computed(() => {
    const p = overview.value?.proactive;
    if (!p) return '—';
    if (!p.enabled) return `已关闭（时间窗 ${p.windowStart}:00–${p.windowEnd}:00）`;
    const head = `今天 ${p.sent}/${p.dailyMax} 次，还能 ${p.remaining} 次`;
    const tail = p.lastAt
      ? `上次 ${fmtTime(p.lastAt)} 找 ${p.lastName || p.lastPeer}`
      : '还没主动开过口';
    return `${head} · ${tail}`;
  });

  const missingText = computed(() => {
    const m = info.value?.missing;
    if (!m) return '';
    const bits: string[] = [];
    if (m.users.length) bits.push(`${m.users.length} 个私聊白名单 id 不在好友列表里`);
    if (m.groups.length) bits.push(`${m.groups.length} 个群白名单不在 bot 的群列表里`);
    return bits.length ? `${bits.join('；')}——可能已删好友/退群，或 bot 还没同步` : '';
  });

  /** 白名单里有、bot 列表里没有的条数：>0 说明好友被删或已退群 */
  const missingGate = computed(() => {
    const g = bot.value?.gate;
    return g ? g.usersMissing + g.groupsMissing : 0;
  });

  /* ---------- bot 身份（hero 用） ---------- */

  const botAcc = computed(() => bot.value?.bots?.[0]);
  const botName = computed(() => botAcc.value?.name || overview.value?.cfg.name || '荧');
  const botUin = computed(() => botAcc.value?.uin || '');
  const botAvatar = computed(() => {
    const a = botAcc.value?.avatar || '';
    return a.startsWith('local:') ? memoryMediaUrl('portrait', a.slice(6)) : a;
  });
  const botMeta = computed(() => {
    const a = botAcc.value;
    if (!a) return 'bot 未连接';
    return [a.adapter, a.version].filter(Boolean).join(' · ') || '适配器未知';
  });
  const uptimeText = computed(() => (botAcc.value?.uptimeMs ? `在线 ${dur(botAcc.value.uptimeMs)}` : ''));

  /* ---------- 自检汇总 ---------- */

  const checks = computed(() => overview.value?.checks ?? []);
  const okCount = computed(() => checks.value.filter((c) => c.level === 'ok').length);
  const warnCount = computed(() => checks.value.filter((c) => c.level === 'warn').length);
  const errCount = computed(() => checks.value.filter((c) => c.level === 'error').length);

  /* ---------- 概览卡 ---------- */

  /* ---------- 列表筛选 ---------- */

  function hit(q: string, fields: Array<string | undefined | null>) {
    return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
  }

  const friendRows = computed(() => {
    const rows = info.value?.friends ?? [];
    const q = kwFriend.value.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((f) => hit(q, [f.name, f.remark, f.nickname, f.id]));
  });

  const groupRows = computed(() => {
    const rows = info.value?.groups ?? [];
    const q = kwGroup.value.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((g) => hit(q, [g.name, g.id]));
  });

  /* ---------- 用量 ---------- */

  /* usageRows / usageMax / usageWidth 随四区块进 StatsBlocks.vue */

  function pct(v: number) {
    return `${Math.round((Number(v) || 0) * 100)}%`;
  }

  /** 毫秒时间戳 → 本地时间：接口里的 lastAt 是 mtimeMs，不能直接喂 fmtDateTime */
  function fmtStamp(ts?: number | null) {
    const n = Number(ts) || 0;
    return n ? fmtDateTime(new Date(n).toISOString()) : '';
  }

  function fmtTime(ts: number) {
    try {
      return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  /** 在线时长：粗到「天/小时/分」就够了，大屏不需要秒 */
  function dur(ms: number) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d) return `${d} 天 ${h} 小时`;
    if (h) return `${h} 小时 ${m} 分`;
    return `${m} 分`;
  }

  /* ============================== 实时：metrics / live ============================== */

  const { getDarkMode } = useRootSetting();
  const isDark = computed(() => unref(getDarkMode) === ThemeEnum.DARK);

  const memCards = computed(() => {
    const m = metrics.value;
    if (!m) return [];
    const f = m.memory;
    const rel = m.relation;
    const lt = overview.value?.longterm;
    return [
      { label: '事实卡', value: f.facts, foot: `${f.turns} 轮对话` },
      { label: '未完的事', value: f.loops, foot: '待回收的线头' },
      { label: '摘要', value: f.digestDays, foot: '按天压缩' },
      { label: '抽取轮次', value: f.funnel.rounds, foot: `留 ${f.funnel.keep} · 弃 ${f.funnel.drop}` },
      { label: '长期记忆', value: lt?.total ?? 0, foot: lt?.peers ? `${lt.peers} 个会话` : '副库还没条目' },
      { label: '表情包', value: m.stickers.total, foot: `今日 ${m.stickers.today}` },
      { label: '好友', value: rel.friends, foot: `白名单 ${rel.gateUsers}` },
      { label: '群', value: rel.groups, foot: `白名单 ${rel.gateGroups}` },
      { label: '模型链', value: m.llm.chain.length, foot: m.llm.chain[0]?.model ?? '—' },
    ];
  });

  /** 概览卡要用「几个模型」，图表那套在 LiveTab 里，这里只留计数口径 */
  const modelRows = computed(() => {
    const u = metrics.value?.usage;
    if (!u) return [];
    const list = u.modelsToday.length ? u.modelsToday : u.models;
    return list.slice(0, 6);
  });

  /** 重：全指标聚合，60s 拉一次（扫尾部聊天记录） */
  const metrics = ref<LumiMetrics>();
  /** 轻：实时数，10s 拉一次（只碰内存与小文件） */
  const liveInfo = ref<LumiLive>();

  /* ---------- 拉取与轮询 ---------- */

  async function pullMetrics() {
    // 失败交给 usePolling 计数退避；不打断页面，保留上一次的图
    metrics.value = await lumiApi.metrics();
  }

  async function pullLive() {
    liveInfo.value = await lumiApi.live();
  }

  /* 可见性感知轮询（usePolling）：tab 隐藏不发请求、回可见立即补跑、失败退避 */
  const { fails: metricsFails } = usePolling(pullMetrics, 60_000);
  const { fails: liveFails } = usePolling(pullLive, 10_000);

  onMounted(async () => {
    await pullMetrics();
    pullLive();
  });

  /* ============================== 日记 / 长期记忆（副库） ============================== */

  const diaryData = ref<LumiDiary>();
  const longtermData = ref<LumiLongterm>();
  const memLoading = ref(false);

  /** 两块都是副库，只在切到「日记」页签时拉一次（不在轮询里） */
  const diaryEdit = ref({ on: false, day: '', label: '', text: '', lines: [] as string[], err: '', saving: false });

  function openDiaryEdit(d: any) {
    diaryEdit.value = { on: true, day: d.day, label: d.label || d.day, text: String(d.text ?? ''), lines: [], err: '', saving: false };
  }

  async function saveDiaryEdit() {
    diaryEdit.value.saving = true;
    diaryEdit.value.err = '';
    try {
      const r: any = await lumiApi.saveDiary({ day: diaryEdit.value.day, text: diaryEdit.value.text });
      if (r && r.ok === false) {
        diaryEdit.value.err = r.message || '保存失败';
      } else {
        diaryEdit.value.on = false;
        await pullMemory(); // 重新拉日记，列表与字数即时刷新
      }
    } catch (e: any) {
      diaryEdit.value.err = e?.message ? String(e.message).slice(0, 120) : '网络失败';
    } finally {
      diaryEdit.value.saving = false;
    }
  }

  async function pullMemory() {
    memLoading.value = true;
    try {
      const [d, l] = await Promise.all([
        lumiApi.diary(60).catch(() => undefined),
        lumiApi.longterm(24).catch(() => undefined),
      ]);
      if (d) diaryData.value = d;
      if (l) longtermData.value = l;
      loadErrors.memory = d || l ? '' : '副库读取失败：日记与长期记忆都没拿到';
    } finally {
      memLoading.value = false;
    }
  }

  const diaryRows = computed(() => diaryData.value?.days ?? []);

  /** YYYYMMDD → MM-DD */
  function fmtDayKey(k?: string) {
    const s = String(k ?? '');
    return s.length === 8 ? `${s.slice(4, 6)}-${s.slice(6)}` : s;
  }

  function fmtBytes(n: number) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / 1024 / 1024).toFixed(2)} MB`;
  }

  const REASON_LABEL: Record<string, string> = {
    evicted: '被顶掉',
    dropped: '被丢弃',
    pinned: '钉住备份',
    other: '其他',
  };

  function reasonLabel(r: string) {
    return REASON_LABEL[r] ?? r;
  }

  const diaryCards = computed(() => {
    const d = diaryData.value;
    if (!d) return [];
    return [
      {
        label: '总篇数',
        value: d.total,
        foot: d.from ? `${fmtDayKey(d.from)} 起` : '还没开始',
      },
      {
        label: '平均篇幅',
        value: d.avgChars ? `${d.avgChars} 字` : '—',
        foot: d.chars ? `共 ${thousands(d.chars)} 字` : '一篇都没有',
      },
      {
        label: '最近一篇',
        value: d.label || '—',
        foot: d.lastAt ? fmtStamp(d.lastAt) : '还没写过',
      },
      {
        label: '昨天那篇',
        value: d.yesterdayWritten ? '已写' : '没写',
        foot: `注入近 ${d.injectDays} 天 · 留 ${d.keepDays} 天`,
      },
    ];
  });

  const longtermFiles = computed(() => longtermData.value?.files ?? []);

  const longtermCards = computed(() => {
    const l = longtermData.value;
    if (!l) return [];
    const r = l.reasons;
    const last = l.recent[0];
    return [
      { label: '归档条数', value: l.total, foot: `${l.peers} 个会话` },
      { label: '顶掉 / 弃用', value: `${r.evicted} / ${r.dropped}`, foot: `钉住备份 ${r.pinned}` },
      { label: '占用', value: fmtBytes(l.bytes), foot: '只追加，不轮转' },
      {
        label: '最近归档',
        value: last?.day || '—',
        foot: last ? `${last.name} · ${reasonLabel(last.reason)}` : '副库还没有条目',
      },
    ];
  });

  /* ------------------------------ 表格列 ------------------------------ */

  const friendColumns = [
    { title: '昵称', key: 'name', dataIndex: 'name', ellipsis: true },
    { title: 'id', key: 'id', dataIndex: 'id', width: 210 },
    { title: 'AI 开启', key: 'ai', width: 96, align: 'center' },
    { title: '主动开口', key: 'proactive', width: 96, align: 'center' },
    { title: '状态', key: 'gate', width: 110 },
    { title: '', key: 'act', width: 72 },
  ];

  const groupColumns = [
    { title: '群名', key: 'name', dataIndex: 'name', ellipsis: true },
    { title: '群号', key: 'id', dataIndex: 'id', width: 210 },
    { title: '人数', key: 'memberCount', dataIndex: 'memberCount', width: 90 },
    { title: 'AI 开启', key: 'ai', width: 96, align: 'center' },
    { title: '主动开口', key: 'proactive', width: 96, align: 'center' },
    { title: '状态', key: 'gate', width: 110 },
    { title: '', key: 'act', width: 72 },
  ];

  const affinityColumns = [
    { title: '名字', key: 'name', dataIndex: 'name', ellipsis: true },
    { title: 'id', key: 'id', dataIndex: 'id', width: 200 },
    { title: '好感分', key: 'score', width: 190 },
    { title: '档位', key: 'level', width: 150 },
    { title: '今日', key: 'today', width: 90 },
  ];

  const peerColumns = [
    { title: '会话', key: 'name', dataIndex: 'name', ellipsis: true },
    { title: '类型', key: 'scene', width: 90 },
    { title: '消息', key: 'messages', dataIndex: 'messages', width: 90 },
    { title: '事实', key: 'facts', dataIndex: 'facts', width: 80 },
    { title: '未完', key: 'loops', dataIndex: 'loops', width: 80 },
    { title: '最后活跃', key: 'lastAt', width: 170 },
  ];
</script>

<style lang="less" scoped>
  /* 弹窗内的通用排版（.dm-stats / .dm-block / .dm-hint）走设计层规范 */
  @import '../_shared/dialog/dm.less';

  /* 本页只补设计层没覆盖的部分：身份块、自检清单、人物单元、弹窗两栏。
     布局节奏（.db / .g-card / .db-hero / .db-kpi / .g-bar / .g-skeleton /
     .g-chip / .g-link / .gm-panel__head / .toolbar）全部复用 design/*.less。 */

  /* ============================== 页头身份块 ============================== */

  /* 顶层 tab 栏：独立一行（与面板其他页的分段器位置语言一致） */
  .lm-tabbar {
    margin-bottom: 2px;
  }

  .lm-id {
    display: flex;
    gap: 14px;
    align-items: center;
  }

  .lm-id__text {
    min-width: 0;
  }

  .lm-id__ava {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 52px;
    height: 52px;
    font-size: 20px;
    font-weight: 600;
    color: #2f6fb5;
    background: linear-gradient(135deg, #dfeafb, #c8dcf7);
    border-radius: var(--ui-r-m);
    box-shadow: inset 0 0 0 1px rgb(120 150 180 / 22%);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: var(--ui-r-m);
    }

    &.is-group {
      color: #6b5cc4;
      background: linear-gradient(135deg, #e6e2fb, #d6cff8);
    }

    &--lg {
      width: 56px;
      height: 56px;
      font-size: var(--ui-fs-5);
      border-radius: var(--ui-r-m);
    }
  }

  .lm-id__dot {
    position: absolute;
    right: -3px;
    bottom: -3px;
    width: 11px;
    height: 11px;
    background: #bcc5cf;
    border: 2px solid var(--g-card-bg);
    border-radius: 50%;

    &.is-on {
      background: #3fae72;
      box-shadow: 0 0 0 3px rgb(63 174 114 / 16%);
    }
  }

  .lm-id__up {
    margin-left: 10px;
    padding: 2px 9px;
    font-size: var(--ui-fs-1);
    font-weight: 500;
    color: var(--g-green);
    background: rgb(63 174 114 / 12%);
    border-radius: var(--ui-r-pill);
  }

  .lm-id__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 7px;
  }

  /* .g-chip 的语义色扩展：金色在本套设计里等于「提醒 / 需要处理」 */
  .g-chip.is-warn {
    color: var(--g-amber);
    background: rgb(211 188 141 / 18%);

    b {
      color: var(--g-amber);
    }
  }

  .g-chip b {
    margin-left: 2px;
    font-weight: 600;
    color: var(--g-text);
    font-variant-numeric: tabular-nums;
  }

  /* ============================== 提示条 ============================== */

  /* .lm-note 提 tokens.css 全局段（页头错误条与 FriendTable 警示条共用） */

  /* .lm-retry 提 tokens.css 全局段（各页签错误条与 SelfTab 共用） */

  /* ============================== 记忆与好感 · 页头存量带 ============================== */

  /* 原 6 卡概览带的存量四项，收成一行轻条 */
  /* ============================== 自检 ============================== */











  /* .lm-person / .lm-num / .lm-up / .lm-score / .lm-switch / .gm-panel__extra.is-off 提 tokens.css 全局段（FriendTable/GroupTable/AffinityTable 引用） */

  /* .lm-cards / .lm-factcard / .lm-loops / .lm-recent / .lm-msg / .lm-usage 随四区块进 StatsBlocks.vue */

  /* .dm / .dm__side / .dm--single 随弹窗壳进 DetailDrawer.vue */

  /* .dm-panel / .dm-user / .dm-flags / .dm-toggle 随侧栏进 FriendDrawer·GroupDrawer，样式提 tokens.css 全局段 */

  /* 群列表里的开关列：点它不要冒泡去开详情 */
  .lm-switch {
    display: inline-flex;
    align-items: center;
  }

  .gm-panel__extra.is-off {
    color: var(--g-amber);
  }

  /* .dm-toggle 同上，随侧栏进组件（tokens.css 全局段） */

  /* .lm-rel / .dm-spark / .lm-facts / .lm-digest / .lm-members / .dm__main
     随弹窗主列进 DrawerMain.vue；.lm-pin/.lm-k/.lm-v/.lm-imp/.lm-mute 提 tokens.css 全局段 */

  /* ============================== 深色主题 ============================== */

  html[data-theme='dark'] .lm-id__ava {
    color: #9dc4ef;
    background: linear-gradient(135deg, #17334c, #14304a);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 14%);

    &.is-group {
      color: #b9b0f5;
      background: linear-gradient(135deg, #262a4d, #222746);
    }
  }

  /* .lm-bubble 深色规则随对话块进 ChatDrawer.vue */

  /* ============================ 实时：全指标可视化 ============================ */

  /* .lm-live 的栅格、断点与卡片跨度全部随组件进 LiveTab.vue */

  /* 预算条文字：金色正常、告警转橙 */

  /* 环形图 + 图例并排 */



  /* 记忆与素材：一排小指标 */
  /* .lm-metrics / .lm-metric 随组件进 LiveMemCards.vue */

  /* ============================ 日记 / 副库 ============================ */

  /* 日记：左边日期、右边正文，读起来像一本流水账，但每段是完整的想法 */





  /* 副库：按人/群一行，条数在右，样本在底 */









  /* 设置页：页内分段（控制台 / 形象 / 房间 / 运维） */
  .set-domain {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .set-domain__hd {
    display: flex;
    justify-content: flex-end;
    padding: 2px 2px 0;
  }
</style>
