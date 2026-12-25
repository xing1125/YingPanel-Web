<!--
  运营驾驶舱（index.vue 拆分第九例）。数据三路：
    · metrics（60s 全指标）/ today（10s 轻轮询，父级传入）
    · /memory（本组件 60s 自拉：记忆构成 / 留存层 / 心情——星图页签不可见时只有这一路在拉）

  信息架构（2026-11-07 v3，按旧 cockpit 参考图重构）：
    Row1  KPI 矩阵     —— 10 格：大数字 + 语义色 + 注脚，一屏总览
    Row2  中央带       —— 预算环形进度居中 + 抽取漏斗 / 记忆总量 / 模型链 / 摘要 四张卫星卡
    Row3  数据三列     —— 用量趋势(5) / 模型分布(3) / 24 小时活跃(4)
    Row4  记忆三列     —— 记忆构成+留存层(4) / 她的状态舱(4) / 会话 Top(4)
    Row5  收尾两列     —— 端点与回退(6) / 好感分档(6)
  视觉语言与「星图」页同族：恒深色沉浸、冰青霓虹、发光等宽大数字、扫描光带、透视地平线。
  配色纪律：ECharts 不认 CSS 变量，图表色一律写死 hex；恒暗 chartBase(true)。
-->
<template>
  <section class="lm-live">
    <i class="lm-horizon" aria-hidden="true"></i>

    <!-- Row1 · KPI 矩阵：语义图标 + 大数字 + 环比徽标 + 7 日迷你趋势 -->
    <div class="lm-kpis">
      <div v-for="k in kpis" :key="k.label" class="lm-kpi" :style="{ '--tone': k.tone, '--tone-glow': k.glow }">
        <div class="lm-kpi__top">
          <i class="lm-kpi__ico">
            <component :is="ICON_MAP[k.icon]" />
          </i>
          <div class="lm-kpi__main">
            <b class="lm-kpi__val">{{ k.val }}</b>
            <span class="lm-kpi__label">{{ k.label }}</span>
          </div>
          <svg v-if="k.spark" class="lm-kpi__spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
            <polyline :points="k.spark" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          </svg>
        </div>
        <div class="lm-kpi__foot">
          <span class="lm-kpi__sub">{{ k.sub }}</span>
          <em v-if="k.delta" class="lm-kpi__delta" :class="k.delta.dir">{{ k.delta.dir === 'up' ? '↑' : '↓' }}{{ k.delta.v }}</em>
        </div>
      </div>
    </div>

    <!-- Row2 · 中央带：预算环 + 卫星卡 -->
    <section class="lm-belt">
      <div class="lm-belt__sat">
        <div class="lm-belt__card">
          <b>{{ metrics?.memory?.funnel?.rounds ?? '—' }}</b>
          <span>抽取轮次</span>
          <em>留 {{ metrics?.memory?.funnel?.keep ?? 0 }} · 弃 {{ metrics?.memory?.funnel?.drop ?? 0 }}</em>
        </div>
        <div class="lm-belt__card">
          <b>{{ factsTotal }}</b>
          <span>记忆总量</span>
          <em>对话 {{ metrics?.memory?.turns ?? 0 }} 轮</em>
        </div>
      </div>

      <div class="lm-ring" :class="{ 'is-warn': today.warn }">
        <div class="lm-ring__wrap">
          <i class="lm-ring__ticks" :style="{ background: ringTicks }" aria-hidden="true"></i>
          <i class="lm-ring__disc" :style="{ background: ringConic }" />
          <div class="lm-ring__center">
            <b>{{ pct(today.ratio) }}</b>
            <span>预算占比</span>
          </div>
        </div>
        <div class="lm-ring__foot" :class="{ 'is-warn': today.warn }">{{ today.modeText }}</div>
      </div>

      <div class="lm-belt__sat">
        <div class="lm-belt__card">
          <b>{{ metrics?.llm?.chain?.length ?? 0 }}</b>
          <span>模型链端点</span>
          <em>回退 {{ metrics?.usage?.fallback ?? 0 }} 次</em>
        </div>
        <div class="lm-belt__card">
          <b>{{ metrics?.memory?.digestDays ?? '—' }}</b>
          <span>按天摘要</span>
          <em>表情包今日 {{ metrics?.stickers?.today ?? 0 }}</em>
        </div>
      </div>
    </section>

    <!-- Row3 · 数据三列 -->
    <section class="g-card lm-cd lm-cd--trend is-tone-cyan">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">05</span>
        <div class="lm-cd__tt"><b>用量趋势</b><em>USAGE · 7D</em></div>
        <span v-if="trendFoot" class="lm-cd__side">{{ trendFoot }}</span>
      </header>
      <div ref="trendRef" class="g-chart" />
    </section>

    <section class="g-card lm-cd lm-cd--third is-tone-violet">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">06</span>
        <div class="lm-cd__tt"><b>模型分布</b><em>MODELS</em></div>
        <span v-if="metrics?.usage?.fallback" class="lm-cd__side is-warn">回退 {{ metrics.usage.fallback }}</span>
      </header>
      <div v-if="modelRows.length" ref="modelRef" class="g-chart g-chart--sm" />
      <GEmpty v-else title="还没有模型维度的记录" desc="荧下一次调用模型后，这里就会按模型分桶" height="200px" />
    </section>

    <section class="g-card lm-cd is-tone-violet">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">07</span>
        <div class="lm-cd__tt"><b>24 小时活跃</b><em>ACTIVITY</em></div>
        <span class="lm-cd__side">峰值 {{ peakHourText }}</span>
      </header>
      <div ref="hourRef" class="g-chart g-chart--sm" />
    </section>

    <!-- Row4 · 记忆三列 -->
    <section class="g-card lm-cd is-tone-cyan">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">08</span>
        <div class="lm-cd__tt"><b>记忆构成</b><em>MEMORY MIX</em></div>
        <span class="lm-cd__side">共 {{ factsTotal }} 条</span>
      </header>
      <div class="lm-mix">
        <div v-if="kinds.length" ref="kindRef" class="lm-mix__pie"></div>
        <div class="lm-mix__legend">
          <div v-for="(k, i) in kinds" :key="k.k" class="lm-mix__row">
            <i :style="{ background: PIE[i % PIE.length], boxShadow: '0 0 8px ' + PIE[i % PIE.length] + '55' }" />
            <span :title="k.k">{{ k.k }}</span>
            <b>{{ k.n }}</b>
          </div>
          <div v-if="!kinds.length" class="lm-dimline">记忆数据读取中…</div>
        </div>
      </div>
      <div class="lm-layers">
        <div class="lm-layers__stack" aria-hidden="true">
          <i
            v-for="(l, i) in layers"
            :key="l.label"
            class="lm-layers__plate"
            :style="{ '--i': i, background: `linear-gradient(135deg, ${l.color}, transparent 130%)`, borderColor: l.color }"
          />
        </div>
        <div class="lm-layers__list">
          <div v-for="l in layers" :key="l.label" class="lm-layers__row">
            <i :style="{ background: l.color }" />
            <span>{{ l.label }}</span>
            <b>{{ l.n }}</b>
          </div>
        </div>
      </div>
    </section>

    <section class="g-card lm-cd is-tone-pink">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">09</span>
        <div class="lm-cd__tt"><b>她的状态舱</b><em>HER STATE</em></div>
        <span class="lm-cd__side">在线 {{ uptime || '—' }}</span>
      </header>
      <div class="lm-state">
        <div v-if="avatar" class="lm-holo" aria-hidden="true">
          <img :src="avatar" alt="" />
          <i class="lm-holo__ring"></i>
          <i class="lm-holo__ring2"></i>
          <i class="lm-holo__base"></i>
        </div>
        <div class="lm-state__info">
          <span class="lm-mood" :class="{ 'is-up': (mood ?? 0) > 0.15, 'is-down': (mood ?? 0) < -0.15 }">
            {{ moodIcon }} 心情 · {{ moodText }}
          </span>
          <div class="lm-state__meter">
            <div class="lm-state__meter-hd"><span>今日 token</span><b>{{ thousands(today.tokens) }}</b></div>
            <i class="lm-state__meter-bar"><i :style="{ width: (today.bar ?? 0) + '%' }" /></i>
          </div>
          <div class="lm-state__grid">
            <div><b>{{ today.calls ?? '—' }}</b><span>今日调用</span></div>
            <div><b>{{ today.peers ?? '—' }}</b><span>活跃会话</span></div>
            <div><b>{{ metrics?.stickers?.today ?? 0 }}</b><span>今日表情包</span></div>
          </div>
        </div>
      </div>
    </section>

    <section class="g-card lm-cd is-tone-cyan">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">13</span>
        <div class="lm-cd__tt"><b>消息场景占比</b><em>SCENES</em></div>
        <span class="lm-cd__side">会话 {{ metrics?.scenes?.private ?? 0 }} 私 · {{ metrics?.scenes?.group ?? 0 }} 群</span>
      </header>
      <div v-if="sceneRows.length" ref="sceneRef" class="g-chart g-chart--sm" />
      <GEmpty v-else title="还没有消息记录" desc="荧聊过天之后，这里会按私聊 / 群聊分桶" height="200px" />
    </section>

    <section class="g-card lm-cd lm-cd--half is-tone-blue">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">10</span>
        <div class="lm-cd__tt"><b>会话 Top</b><em>TOP PEERS</em></div>
        <span class="lm-cd__side">私聊 {{ metrics?.scenes?.private ?? 0 }} · 群 {{ metrics?.scenes?.group ?? 0 }}</span>
      </header>
      <ol v-if="peerRows.length" class="lm-peers">
        <li v-for="(p, i) in peerRows" :key="p.name">
          <i class="lm-peers__rank">{{ String(i + 1).padStart(2, '0') }}</i>
          <span class="lm-peers__name" :title="p.name">{{ p.name }}</span>
          <em class="lm-peers__scene">{{ p.scene === 'group' ? '群' : '私' }}</em>
          <i class="lm-peers__bar"><i :style="{ width: (p.count / peerMax) * 100 + '%' }" /></i>
          <b class="lm-peers__n">{{ p.count }}</b>
        </li>
      </ol>
      <GEmpty v-else title="还没有会话" desc="荧还没跟任何人聊过" height="200px" />
    </section>

    <!-- Row5 · 收尾两列 -->
    <section class="g-card lm-cd lm-cd--half is-tone-blue">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">11</span>
        <div class="lm-cd__tt"><b>端点与回退</b><em>ENDPOINTS</em></div>
        <span class="lm-cd__side">链头优先，其余回退</span>
      </header>
      <div v-if="tagRows.length" ref="tagRef" class="g-chart g-chart--sm" />
      <GEmpty v-else title="还没有端点记录" desc="链路上的端点名会随每次调用一起落盘" height="200px" />
    </section>

    <section class="g-card lm-cd lm-cd--half is-tone-pink">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">12</span>
        <div class="lm-cd__tt"><b>好感分档</b><em>AFFINITY</em></div>
        <span class="lm-cd__side">{{ metrics?.affinity?.total ?? 0 }} 人 · 均分 {{ metrics?.affinity?.avg ?? 0 }}</span>
      </header>
      <div ref="affRef" class="g-chart g-chart--sm" />
    </section>

    <section class="g-card lm-cd lm-cd--half is-tone-gold">
      <header class="lm-cd__hd">
        <span class="lm-cd__no">14</span>
        <div class="lm-cd__tt"><b>主链路承载率</b><em>PIPELINE</em></div>
        <span class="lm-cd__side">链头 {{ pipeRows.head || '—' }} · 其余 {{ pipeRows.other }}</span>
      </header>
      <div v-if="pipeRows.total" ref="pipeRef" class="g-chart g-chart--sm" />
      <GEmpty v-else title="还没有端点记录" desc="荧调用过模型之后，这里会统计主链路承载占比" height="200px" />
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useECharts } from '/@/hooks/web/useECharts';
import {
  ApiOutlined,
  ClockCircleOutlined,
  CommentOutlined,
  DatabaseOutlined,
  DollarOutlined,
  HeartOutlined,
  MailOutlined,
  SmileOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from '@ant-design/icons-vue';
import GEmpty from '../_shared/GEmpty.vue';
import { areaGradient, chartBase, fmtNum, hexToRgba, thousands } from '../_shared/stats';
import { lumiApi } from './api';
import { HALF_LIFE } from './starRender';

const props = defineProps<{
  metrics: any;
  today: any;
  visible: boolean;
  pct: (n: any) => string;
  gm: (k: string) => string;
  memCards: any[];
  /** bot 在线状态（/bot）：false 时 LIVE 徽标转灰 OFFLINE */
  online?: boolean;
  /** 在线时长文案（父级 dur(uptimeMs)） */
  uptime?: string;
  /** bot 头像（父级 botAvatar）：状态舱的全息投影 */
  avatar?: string;
}>();

  /* ---------- /memory 轻轮询（60s，仅可见时）：记忆构成 / 留存层 / 心情 ---------- */
  const memState = ref<any>(null);
  let memTimer: any = 0;
  async function pullMem() {
    try {
      memState.value = await lumiApi.memory();
    } catch {
      /* 静默：下一轮再来 */
    }
  }
  function memTick() {
    if (props.visible && document.visibilityState === 'visible') pullMem();
    memTimer = setTimeout(memTick, 60000);
  }
  onMounted(() => memTick());
  watch(
    () => props.visible,
    (v) => {
      if (v && !memState.value) pullMem();
    },
  );
  onBeforeUnmount(() => clearTimeout(memTimer));

  /* ---------- 派生：KPI 矩阵 ---------- */
  const trendFoot = computed(() => {
    const days = props.metrics?.usage?.days ?? [];
    if (!days.length) return '';
    const sum = days.reduce((n, d) => n + d.tokens, 0);
    const peak = Math.max(...days.map((d) => d.tokens));
    const active = days.filter((d) => d.tokens > 0).length;
    if (!sum) return '近 7 天没有调用';
    return `日均 ${fmtNum(Math.round(sum / days.length))} · 峰值 ${fmtNum(peak)} · ${active} 天有调用`;
  });

  const tokensAvg = computed(() => {
    const days = props.metrics?.usage?.days ?? [];
    if (!days.length) return '—';
    const sum = days.reduce((n, d) => n + d.tokens, 0);
    return sum ? fmtNum(Math.round(sum / days.length)) : '0';
  });

  const hourRows = computed(() => props.metrics?.messages?.byHour ?? []);
  const peakHourText = computed(() => {
    const rows = hourRows.value;
    if (!rows.length) return '—';
    let best = rows[0];
    for (const r of rows) if (r.count > best.count) best = r;
    return best.count ? `${best.hour}:00 · ${best.count} 条` : '暂无';
  });

  const TONE = {
    cyan: { t: '#5ee7e0', g: 'rgb(94 231 224 / 45%)' },
    violet: { t: '#a78bfa', g: 'rgb(167 139 250 / 45%)' },
    pink: { t: '#f29ab8', g: 'rgb(242 155 184 / 42%)' },
    gold: { t: '#ffd166', g: 'rgb(255 209 102 / 42%)' },
    blue: { t: '#6ea8ff', g: 'rgb(110 168 255 / 45%)' },
  } as const;

  const kpis = computed(() => {
    const m = props.metrics;
    const days = m?.usage?.days ?? [];
    return [
      {
        label: '今日 token', val: thousands(props.today.tokens), sub: `7 日日均 ${tokensAvg.value}`,
        icon: 'token', spark: sparkPts(days, 'tokens'), delta: dayDelta(days, 'tokens'),
        tone: TONE.cyan.t, glow: TONE.cyan.g,
      },
      {
        label: '今日调用', val: String(props.today.calls ?? '—'), sub: `模型 ${modelRows.value.length} 个`,
        icon: 'calls', spark: sparkPts(days, 'calls'), delta: dayDelta(days, 'calls'),
        tone: TONE.violet.t, glow: TONE.violet.g,
      },
      { label: '活跃会话', val: String(props.today.peers ?? '—'), sub: `私聊 ${m?.scenes?.private ?? 0} · 群 ${m?.scenes?.group ?? 0}`, icon: 'peers', tone: TONE.pink.t, glow: TONE.pink.g },
      { label: '消息总量', val: fmtNum(m?.messages?.total ?? 0), sub: `峰值 ${peakHourText.value}`, icon: 'mail', tone: TONE.blue.t, glow: TONE.blue.g },
      { label: '事实卡', val: fmtNum(m?.memory?.facts ?? 0), sub: `对话 ${m?.memory?.turns ?? 0} 轮`, icon: 'db', tone: TONE.cyan.t, glow: TONE.cyan.g },
      { label: '未完的事', val: fmtNum(m?.memory?.loops ?? 0), sub: '待回收的线头', icon: 'clock', tone: TONE.gold.t, glow: TONE.gold.g },
      { label: '表情包', val: fmtNum(m?.stickers?.total ?? 0), sub: `今日 ${m?.stickers?.today ?? 0}`, icon: 'smile', tone: TONE.pink.t, glow: TONE.pink.g },
      { label: '好友', val: fmtNum(m?.relation?.friends ?? 0), sub: `白名单 ${m?.relation?.gateUsers ?? 0} 人`, icon: 'user', tone: TONE.blue.t, glow: TONE.blue.g },
      { label: '群', val: fmtNum(m?.relation?.groups ?? 0), sub: `白名单 ${m?.relation?.gateGroups ?? 0} 个`, icon: 'users', tone: TONE.blue.t, glow: TONE.blue.g },
      { label: '好感', val: fmtNum(m?.affinity?.total ?? 0), sub: `人 · 均分 ${m?.affinity?.avg ?? 0}`, icon: 'heart', tone: TONE.pink.t, glow: TONE.pink.g },
    ];
  });

  /* ---------- KPI 卡：antd 线性图标（markRaw 避免组件被响应式包装） ---------- */
  const ICON_MAP: Record<string, any> = {
    token: markRaw(DollarOutlined),
    calls: markRaw(ApiOutlined),
    peers: markRaw(CommentOutlined),
    mail: markRaw(MailOutlined),
    db: markRaw(DatabaseOutlined),
    clock: markRaw(ClockCircleOutlined),
    smile: markRaw(SmileOutlined),
    user: markRaw(UserOutlined),
    users: markRaw(TeamOutlined),
    heart: markRaw(HeartOutlined),
  };

  /** 7 日迷你趋势线（归一化到 100x28 视窗） */
  function sparkPts(days: any[], key: string) {
    const vs = days.map((d) => Number(d[key]) || 0);
    if (vs.length < 2) return '';
    const max = Math.max(...vs, 1);
    return vs.map((v, i) => `${(i / (vs.length - 1)) * 100},${26 - (v / max) * 22}`).join(' ');
  }

  /** 今日 vs 昨日环比徽标（无昨日数据则不出） */
  function dayDelta(days: any[], key: string) {
    if (days.length < 2) return null;
    const last = Number(days[days.length - 1][key]) || 0;
    const prev = Number(days[days.length - 2][key]) || 0;
    if (!prev || last === prev) return null;
    const pct = Math.round(((last - prev) / prev) * 100);
    return { dir: pct > 0 ? 'up' : 'down', v: `${Math.abs(pct)}%` };
  }

  /* ---------- 派生：记忆 / 心情 ---------- */
  /** 预算环的 conic 渐变：var()/calc() 拼在 CSS 渐变里会让 vite-plugin-theme 生成非法正则，
      所以整段渐变放内联 style（插件不处理内联样式），CSS 只管形状 */
  const ringConic = computed(() => {
    const raw = Math.min(100, Math.max(0, Math.round((props.today.ratio ?? 0) * 100)));
    /* 占比过低时保底 3% 微光弧，避免环面大面积空腔 */
    const p = raw === 0 ? 0 : Math.max(3, raw);
    const main = props.today.warn ? '#ffd166' : '#5ee7e0';
    const soft = props.today.warn ? 'rgb(255 209 102 / 26%)' : 'rgb(167 139 250 / 30%)';
    const rest = Math.min(100, p + 14);
    const base = 'rgb(94 231 224 / 13%)';
    return `conic-gradient(${main} 0 ${p}%, ${soft} ${p}% ${rest}%, ${base} ${rest}% 100%)`;
  });

  const factsTotal = computed(() => memState.value?.health?.facts?.total ?? '—');
  const kinds = computed(() => memState.value?.health?.kinds ?? []);

  /** 预算环外圈的刻度环（内联样式：conic 族渐变写死色，避开 vite-plugin-theme 正则坑） */
  const ringTicks = computed(
    () => `repeating-conic-gradient(rgb(94 231 224 / 34%) 0 1.4deg, transparent 1.4deg 11.25deg)`,
  );

  const mood = computed(() => memState.value?.graph?.mood?.valence);
  const moodText = computed(() =>
    mood.value == null ? '读取中' : mood.value > 0.15 ? '开心' : mood.value < -0.15 ? '低落' : '平静',
  );
  const moodIcon = computed(() =>
    mood.value == null ? '◌' : mood.value > 0.15 ? '😊' : mood.value < -0.15 ? '😟' : '😐',
  );

  /** 留存三层（与星图页同一口径：gist 要点留存） */
  const layers = computed(() => {
    const g = memState.value?.graph;
    if (!g?.nodes) return [];
    const cats = g.categories ?? [];
    let clear = 0;
    let fading = 0;
    let dormant = 0;
    for (const n of g.nodes ?? []) {
      const at = n?.raw?.at;
      if (!at) continue;
      const hl = HALF_LIFE[n.raw.k ?? cats[n.category] ?? ''] ?? 60;
      const age = Math.max(0, (Date.now() - at) / 86400000);
      const gist = Math.pow(2, -age / (hl * 3));
      if (gist >= 0.5) clear++;
      else if (gist >= 0.15) fading++;
      else dormant++;
    }
    return [
      { label: '清晰', n: clear, color: '#5ee7e0' },
      { label: '淡化', n: fading, color: '#a78bfa' },
      { label: '沉睡', n: dormant, color: '#44598a' },
    ];
  });

  /* ---------- 派生：图表数据 ---------- */
  const modelRows = computed(() => {
    const u = props.metrics?.usage;
    if (!u) return [];
    const list = u.modelsToday.length ? u.modelsToday : u.models;
    return list.slice(0, 6);
  });

  const tagRows = computed(() => props.metrics?.usage?.tags ?? []);
  const affRows = computed(() => props.metrics?.affinity?.buckets ?? []);
  const peerRows = computed(() => (props.metrics?.messages?.top ?? []).slice(0, 8));
  const peerMax = computed(() => Math.max(1, ...peerRows.value.map((p) => p.count)));

  /** 消息场景占比：由 Top 会话按私聊/群聊聚合（与会话 Top 同口径） */
  const sceneRows = computed(() => {
    let pri = 0;
    let grp = 0;
    for (const p of props.metrics?.messages?.top ?? []) {
      if (p.scene === 'group') grp += p.count;
      else pri += p.count;
    }
    return [
      { name: '群聊', value: grp },
      { name: '私聊', value: pri },
    ].filter((x) => x.value > 0);
  });

  /** 主链路承载：链头（chain[0]）端点 vs 其余端点的调用占比。
      注意 usage.tags 的 tag 是端点名而非 'primary'（自定义 endpoints 链路上没有 primary 标记） */
  const pipeRows = computed(() => {
    const tags = props.metrics?.usage?.tags ?? [];
    const head = props.metrics?.llm?.chain?.[0]?.tag ?? tags[0]?.tag ?? '';
    let primary = 0;
    let other = 0;
    for (const t of tags) {
      if (t.tag === head) primary += t.calls;
      else other += t.calls;
    }
    return { primary, other, total: primary + other, head };
  });

  const trendRef = ref<HTMLDivElement>();
  const modelRef = ref<HTMLDivElement>();
  const kindRef = ref<HTMLDivElement>();
  const tagRef = ref<HTMLDivElement>();
  const hourRef = ref<HTMLDivElement>();
  const affRef = ref<HTMLDivElement>();
  const sceneRef = ref<HTMLDivElement>();
  const pipeRef = ref<HTMLDivElement>();

  const trendChart = useECharts(trendRef);
  const modelChart = useECharts(modelRef);
  const kindChart = useECharts(kindRef);
  const tagChart = useECharts(tagRef);
  const hourChart = useECharts(hourRef);
  const affChart = useECharts(affRef);
  const sceneChart = useECharts(sceneRef);
  const pipeChart = useECharts(pipeRef);

  /* ---------- 图表配色：舱内恒深色，写死霓虹 hex ---------- */
  const PAL = {
    bar: '#5ee7e0',
    line: '#a78bfa',
    blue: '#6ea8ff',
    violet: '#a78bfa',
    cyan: '#5ee7e0',
    pink: '#f29ab8',
    gold: '#ffd166',
  };
  /** 饼图族色板（模型/记忆构成等比例图共用） */
  const PIE = ['#5ee7e0', '#a78bfa', '#f29ab8', '#ffd166', '#6ea8ff', '#7ce8b0'];

  function shortModel(m: string) {
    return String(m || '').replace(/^.*\//, '').slice(0, 18) || '未知';
  }

  function axisDay(day: string) {
    return day.length === 8 ? `${day.slice(4, 6)}-${day.slice(6, 8)}` : day;
  }

  function renderTrend() {
    const u = props.metrics?.usage;
    if (!u) return;
    const base = chartBase(true);
    const e = trendChart.echarts;
    const bar = PAL.bar;
    const line = PAL.line;

    const tokens = u.days.map((d) => d.tokens);
    const calls = u.days.map((d) => d.calls);
    const peak = Math.max(...tokens, 0);
    const avg = tokens.length ? Math.round(tokens.reduce((n, v) => n + v, 0) / tokens.length) : 0;

    trendChart.setOptions({
      tooltip: {
        ...base.tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow', shadowStyle: { color: hexToRgba(bar, 0.08) } },
        formatter: (ps: any[]) => {
          const head = ps[0]?.axisValueLabel ?? '';
          const rows = ps
            .map((p) => {
              const v = p.seriesName === 'token' ? thousands(p.value) : `${p.value} 次`;
              return `${p.marker}${p.seriesName}　<b>${v}</b>`;
            })
            .join('<br/>');
          return `${head}<br/>${rows}`;
        },
      },
      legend: { right: 0, top: 0, itemWidth: 9, itemHeight: 9, itemGap: 14, textStyle: { color: base.text, fontSize: 11 } },
      grid: { left: 2, right: 2, top: 34, bottom: 0, containLabel: true },
      xAxis: {
        type: 'category',
        data: u.days.map((d) => axisDay(d.day)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: base.axisLabel,
      },
      yAxis: [
        {
          type: 'value',
          name: 'token',
          nameTextStyle: { color: base.text, fontSize: 10, padding: [0, 0, 0, -8] },
          axisLabel: { ...base.axisLabel, formatter: (v: number) => fmtNum(v) },
          splitLine: base.splitLine,
        },
        { type: 'value', name: '调用', nameTextStyle: { color: base.text, fontSize: 10 }, axisLabel: base.axisLabel, splitLine: { show: false }, minInterval: 1 },
      ],
      series: [
        {
          name: 'token',
          type: 'bar',
          barMaxWidth: 34,
          barCategoryGap: '38%',
          itemStyle: {
            borderRadius: [6, 6, 2, 2],
            color: new e.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: hexToRgba(bar, 0.95) },
              { offset: 1, color: hexToRgba(bar, 0.12) },
            ]),
          },
          emphasis: { itemStyle: { color: hexToRgba(bar, 1) } },
          markLine:
            peak > 0
              ? {
                  silent: true,
                  symbol: 'none',
                  label: { formatter: `日均 ${fmtNum(avg)}`, color: base.text, fontSize: 10, position: 'insideEndTop' },
                  lineStyle: { color: hexToRgba(bar, 0.45), type: 'dashed', width: 1 },
                  data: [{ yAxis: avg }],
                }
              : undefined,
          data: tokens,
        },
        {
          name: '调用',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { width: 2, color: line, shadowColor: hexToRgba(line, 0.5), shadowBlur: 8 },
          itemStyle: { color: line, borderWidth: 2, borderColor: '#0b1220' },
          areaStyle: { color: areaGradient(e, line, 0.16) },
          data: calls,
        },
      ],
    }, false);
  }

  function renderModel() {
    if (!modelRows.value.length) return;
    const base = chartBase(true);
    const rows = modelRows.value;
    const total = rows.reduce((n, m) => n + m.calls, 0);
    modelChart.setOptions({
      tooltip: {
        ...base.tooltip,
        formatter: (p: any) => `${p.name}<br/><b>${p.value} 次</b> · 占比 ${p.percent}%`,
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 12,
        textStyle: { color: base.text, fontSize: 10 },
      },
      title: {
        text: thousands(total),
        subtext: '总调用',
        left: 'center',
        top: '30%',
        textStyle: { color: '#f2fbff', fontSize: 21, fontWeight: 650 as const, fontFamily: 'Consolas, monospace' },
        subtextStyle: { color: base.text, fontSize: 10 },
      },
      series: [
        {
          type: 'pie',
          radius: ['46%', '68%'],
          center: ['50%', '40%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderColor: '#0b1220',
            borderWidth: 2,
            borderRadius: 5,
          },
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 5,
            itemStyle: { shadowBlur: 16, shadowColor: 'rgb(94 231 224 / 40%)' },
          },
          data: rows.map((m, i) => ({
            name: shortModel(m.model),
            value: m.calls,
            itemStyle: {
              color: PIE[i % PIE.length],
              shadowBlur: 10,
              shadowColor: hexToRgba(PIE[i % PIE.length], 0.28),
            },
          })),
        },
      ],
    }, false);
  }

  /** 记忆构成环形：中心总量 + 右侧自定义图例 */
  function renderKind() {
    const rows = kinds.value;
    if (!rows.length) return;
    const base = chartBase(true);
    const total = rows.reduce((n: number, k: any) => n + k.n, 0);
    kindChart.setOptions({
      tooltip: {
        ...base.tooltip,
        formatter: (p: any) => `${p.name}<br/><b>${p.value} 条</b> · 占比 ${p.percent}%`,
      },
      title: {
        text: fmtNum(total),
        subtext: '条记忆',
        left: 'center',
        top: '36%',
        textStyle: { color: '#f2fbff', fontSize: 19, fontWeight: 650 as const, fontFamily: 'Consolas, monospace' },
        subtextStyle: { color: base.text, fontSize: 10 },
      },
      series: [
        {
          type: 'pie',
          radius: ['56%', '80%'],
          center: ['50%', '46%'],
          itemStyle: {
            borderColor: '#0b1220',
            borderWidth: 2,
            borderRadius: 4,
          },
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
            itemStyle: { shadowBlur: 14, shadowColor: 'rgb(94 231 224 / 38%)' },
          },
          data: rows.map((k: any, i: number) => ({
            name: k.k,
            value: k.n,
            itemStyle: {
              color: PIE[i % PIE.length],
              shadowBlur: 9,
              shadowColor: hexToRgba(PIE[i % PIE.length], 0.26),
            },
          })),
        },
      ],
    }, false);
  }

  function renderTag() {
    const rows = tagRows.value;
    if (!rows.length) return;
    const base = chartBase(true);
    const c = PAL.cyan;
    const warn = PAL.gold;
    const fb = props.metrics?.usage?.fallback ?? 0;
    /* 主端点 = 模型链链头（chain[0]），tags 里没有 'primary' 标记 */
    const head = props.metrics?.llm?.chain?.[0]?.tag ?? rows[0]?.tag ?? '';
    const total = rows.reduce((n, r) => n + r.calls, 0);
    tagChart.setOptions({
      tooltip: {
        ...base.tooltip,
        formatter: (p: any) => `${p.name}<br/><b>${p.value} 次</b> · 占比 ${p.percent}%`,
      },
      legend: {
        orient: 'vertical',
        right: 8,
        top: 'middle',
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 9,
        formatter: (name: string) => {
          const r = rows.find((x) => x.tag === name);
          const pc = total ? Math.round(((r?.calls ?? 0) / total) * 100) : 0;
          return `${name}  ${r?.calls ?? 0} · ${pc}%`;
        },
        textStyle: { color: base.text, fontSize: 11 },
      },
      title: {
        text: thousands(total),
        subtext: '总调用',
        left: '27%',
        top: '36%',
        textAlign: 'center',
        textStyle: { color: '#f2fbff', fontSize: 21, fontWeight: 650 as const, fontFamily: 'Consolas, monospace' },
        subtextStyle: { color: base.text, fontSize: 10 },
      },
      series: [
        {
          type: 'pie',
          radius: ['50%', '72%'],
          center: ['27%', '46%'],
          itemStyle: {
            borderColor: '#0b1220',
            borderWidth: 2,
            borderRadius: 4,
          },
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
            itemStyle: { shadowBlur: 14, shadowColor: fb ? 'rgb(255 209 102 / 40%)' : 'rgb(94 231 224 / 40%)' },
          },
          data: rows.map((r) => {
            const isHead = r.tag === head;
            return {
              name: r.tag,
              value: r.calls,
              itemStyle: {
                color: isHead ? c : warn,
                shadowBlur: 10,
                shadowColor: hexToRgba(isHead ? c : warn, 0.3),
              },
            };
          }),
        },
      ],
    }, false);
  }

  function renderHour() {
    const rows = hourRows.value;
    if (!rows.length) return;
    const base = chartBase(true);
    const c = PAL.violet;
    const max = Math.max(...rows.map((r) => r.count), 1);
    hourChart.setOptions({
      tooltip: {
        ...base.tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (p: any) => {
          const it = Array.isArray(p) ? p[0] : p;
          return `${it.axisValue}:00 — ${it.axisValue + 1}:00<br/>${it.value} 条`;
        },
      },
      grid: { left: 2, right: 2, top: 14, bottom: 0, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.hour),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...base.axisLabel, interval: 3 },
      },
      yAxis: { type: 'value', axisLabel: base.axisLabel, splitLine: base.splitLine },
      series: [
        {
          type: 'bar',
          barWidth: '60%',
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color: (p: any) => hexToRgba(c, 0.26 + 0.68 * (Number(p.value) / max)),
          },
          data: rows.map((r) => r.count),
        },
      ],
    }, false);
  }

  function renderAff() {
    const rows = affRows.value;
    if (!rows.length) return;
    const base = chartBase(true);
    const e = affChart.echarts;
    const avg = Math.min(5, Math.max(0, Number(props.metrics?.affinity?.avg ?? 0)));
    affChart.setOptions({
      tooltip: { ...base.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '42%', right: 8, top: 20, bottom: 0, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...base.axisLabel, interval: 0, fontSize: 10 },
      },
      yAxis: { type: 'value', axisLabel: base.axisLabel, splitLine: base.splitLine, minInterval: 1 },
      series: [
        {
          type: 'gauge',
          center: ['20%', '56%'],
          radius: '88%',
          startAngle: 214,
          endAngle: -34,
          min: 0,
          max: 5,
          splitNumber: 5,
          axisLine: { lineStyle: { width: 9, color: [[1, 'rgb(110 140 180 / 18%)']] } },
          progress: {
            show: true,
            width: 9,
            roundCap: true,
            itemStyle: {
              color: new e.graphic.LinearGradient(0, 0, 1, 0, [
                { offset: 0, color: '#5ee7e0' },
                { offset: 1, color: '#f29ab8' },
              ]),
              shadowBlur: 10,
              shadowColor: 'rgb(242 155 184 / 40%)',
            },
          },
          pointer: { length: '58%', width: 3.5, itemStyle: { color: '#f29ab8' } },
          anchor: { show: true, size: 9, itemStyle: { color: '#f29ab8', borderColor: '#0b1220', borderWidth: 2 } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: { offsetCenter: [0, '72%'], color: base.text, fontSize: 10 },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, '30%'],
            formatter: (v: number) => Number(v).toFixed(1),
            color: '#f2fbff',
            fontSize: 22,
            fontWeight: 650 as const,
            fontFamily: 'Consolas, monospace',
          },
          data: [{ value: avg, name: '均分 / 5' }],
        },
        {
          type: 'bar',
          barWidth: '46%',
          itemStyle: {
            borderRadius: [5, 5, 0, 0],
            color: (p: any) => {
              const t = rows.length > 1 ? p.dataIndex / (rows.length - 1) : 1;
              const mix = [94, 231, 224].map((v, i) => Math.round(v + ([242, 155, 184][i] - v) * t));
              return `rgb(${mix.join(',')})`;
            },
          },
          label: { show: true, position: 'top', color: base.text, fontSize: 11 },
          data: rows.map((r) => r.count),
        },
      ],
    }, false);
  }

  /** 消息场景占比环：中心总消息 + 底部图例 */
  function renderScene() {
    const rows = sceneRows.value;
    if (!rows.length) return;
    const base = chartBase(true);
    const total = rows.reduce((n, r) => n + r.value, 0);
    const colors = { '群聊': '#a78bfa', '私聊': '#5ee7e0' } as Record<string, string>;
    sceneChart.setOptions({
      tooltip: {
        ...base.tooltip,
        formatter: (p: any) => `${p.name}<br/><b>${thousands(p.value)} 条</b> · 占比 ${p.percent}%`,
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 16,
        textStyle: { color: base.text, fontSize: 11 },
      },
      title: {
        text: thousands(total),
        subtext: '条消息',
        left: 'center',
        top: '32%',
        textStyle: { color: '#f2fbff', fontSize: 21, fontWeight: 650 as const, fontFamily: 'Consolas, monospace' },
        subtextStyle: { color: base.text, fontSize: 10 },
      },
      series: [
        {
          type: 'pie',
          radius: ['46%', '68%'],
          center: ['50%', '42%'],
          itemStyle: {
            borderColor: '#0b1220',
            borderWidth: 2,
            borderRadius: 5,
          },
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 5,
            itemStyle: { shadowBlur: 16, shadowColor: 'rgb(94 231 224 / 40%)' },
          },
          data: rows.map((r) => ({
            name: r.name,
            value: r.value,
            itemStyle: {
              color: colors[r.name] ?? PAL.blue,
              shadowBlur: 10,
              shadowColor: hexToRgba(colors[r.name] ?? PAL.blue, 0.3),
            },
          })),
        },
      ],
    }, false);
  }

  /** 主链路承载率：左仪表盘 + 右端点分布条 */
  function renderPipe() {
    const p = pipeRows.value;
    if (!p.total) return;
    const base = chartBase(true);
    const e = pipeChart.echarts;
    const rate = Math.round((p.primary / p.total) * 1000) / 10;
    pipeChart.setOptions({
      tooltip: { ...base.tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '46%', right: 10, top: 22, bottom: 0, containLabel: true },
      xAxis: { type: 'value', axisLabel: base.axisLabel, splitLine: base.splitLine },
      yAxis: {
        type: 'category',
        data: [`链头 ${p.head}`, '其余端点'],
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...base.axisLabel, fontSize: 11 },
      },
      series: [
        {
          type: 'gauge',
          center: ['21%', '56%'],
          radius: '88%',
          startAngle: 214,
          endAngle: -34,
          min: 0,
          max: 100,
          splitNumber: 5,
          axisLine: { lineStyle: { width: 9, color: [[1, 'rgb(110 140 180 / 18%)']] } },
          progress: {
            show: true,
            width: 9,
            roundCap: true,
            itemStyle: {
              color: new e.graphic.LinearGradient(0, 0, 1, 0, [
                { offset: 0, color: '#5ee7e0' },
                { offset: 1, color: '#ffd166' },
              ]),
              shadowBlur: 10,
              shadowColor: 'rgb(255 209 102 / 38%)',
            },
          },
          pointer: { length: '58%', width: 3.5, itemStyle: { color: '#ffd166' } },
          anchor: { show: true, size: 9, itemStyle: { color: '#ffd166', borderColor: '#0b1220', borderWidth: 2 } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: { offsetCenter: [0, '72%'], color: base.text, fontSize: 10 },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, '30%'],
            formatter: (v: number) => `${Number(v).toFixed(1)}%`,
            color: '#f2fbff',
            fontSize: 21,
            fontWeight: 650 as const,
            fontFamily: 'Consolas, monospace',
          },
          data: [{ value: rate, name: '主链路承载' }],
        },
        {
          type: 'bar',
          barWidth: 13,
          itemStyle: { borderRadius: [0, 7, 7, 0] },
          label: { show: true, position: 'right', color: base.text, fontSize: 11 },
          data: [
            { value: p.primary, itemStyle: { color: hexToRgba('#5ee7e0', 0.9) } },
            { value: p.other, itemStyle: { color: hexToRgba('#ffd166', 0.85) } },
          ],
        },
      ],
    }, false);
  }

  function renderAll() {
    if (!props.visible) return;
    renderTrend();
    renderModel();
    renderKind();
    renderTag();
    renderHour();
    renderAff();
    renderScene();
    renderPipe();
  }

  function renderAllSoon() {
    nextTick(() => renderAll());
  }

  onMounted(() => renderAllSoon());
  watch(() => props.metrics, () => { if (props.visible) renderAllSoon(); }, { deep: true });
  watch(() => props.visible, (v) => { if (v) renderAllSoon(); });
</script>

<style lang="less" scoped>
  .lm-live {
    --lm-mono: 'Cascadia Code', 'JetBrains Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;

    /* 舱内令牌：恒深色（与星图页同语言），覆盖面板浅色语义变量 */
    --g-text: #dbeaf7;
    --g-text-sub: #a8bdd4;
    --g-text-mute: #7d95ab;
    --g-card-bg: rgb(15 27 45 / 72%);
    --g-card-border: rgb(94 231 224 / 14%);
    --g-green: #5ee7e0;
    --ck-cyan: #5ee7e0;
    --ck-violet: #a78bfa;
    --ck-pink: #f29ab8;
    --ck-gold: #ffd166;
    --ck-blue: #6ea8ff;

    position: relative;
    display: grid;
    gap: 14px;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    padding: 18px;
    overflow: hidden;
    background:
      radial-gradient(52rem 30rem at 8% -6%, rgb(94 231 224 / 9%), transparent 58%),
      radial-gradient(44rem 26rem at 96% 4%, rgb(167 139 250 / 9%), transparent 55%),
      linear-gradient(180deg, #0c1626 0%, #0a1220 46%, #080e1a 100%);
    border-radius: var(--ui-r-m);
    box-shadow: inset 0 0 0 1px rgb(94 231 224 / 8%), 0 18px 48px rgb(4 10 20 / 45%);
  }

  /* 氛围：冰青坐标网格 */
  .lm-live::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      repeating-linear-gradient(0deg, rgb(94 231 224 / 4.5%) 0 1px, transparent 1px 28px),
      repeating-linear-gradient(90deg, rgb(94 231 224 / 4.5%) 0 1px, transparent 1px 28px);
    -webkit-mask-image: linear-gradient(180deg, rgb(0 0 0 / 80%), transparent 72%);
    mask-image: linear-gradient(180deg, rgb(0 0 0 / 80%), transparent 72%);
  }

  /* 氛围：缓慢下扫的高光带 */
  .lm-live::after {
    content: '';
    position: absolute;
    inset: -60% 0;
    pointer-events: none;
    background: linear-gradient(180deg, transparent 0%, rgb(148 216 255 / 5%) 46%, rgb(94 231 224 / 7%) 50%, rgb(148 216 255 / 5%) 54%, transparent 100%);
  }

  @media (prefers-reduced-motion: no-preference) {
    .lm-live::after {
      animation: lm-sweep 11s linear infinite;
    }

    @keyframes lm-sweep {
      from { transform: translateY(-38%); }
      to { transform: translateY(38%); }
    }
  }

  .lm-live > * {
    position: relative;
    z-index: 1;
  }

  /* HUD 地平线：舱底透视网格 */
  .lm-live > .lm-horizon {
    position: absolute;
    right: -18%;
    bottom: -46px;
    left: -18%;
    z-index: 0;
    height: 190px;
    pointer-events: none;
    background:
      repeating-linear-gradient(90deg, rgb(94 231 224 / 11%) 0 1px, transparent 1px 44px),
      repeating-linear-gradient(0deg, rgb(94 231 224 / 9%) 0 1px, transparent 1px 20px);
    transform: perspective(420px) rotateX(58deg);
    transform-origin: 50% 0;
    -webkit-mask-image: linear-gradient(180deg, transparent, rgb(0 0 0 / 90%) 55%);
    mask-image: linear-gradient(180deg, transparent, rgb(0 0 0 / 90%) 55%);
  }

  @media (prefers-reduced-motion: no-preference) {
    .lm-live > .lm-horizon {
      animation: lm-horizon-drift 14s linear infinite;
    }

    @keyframes lm-horizon-drift {
      to {
        background-position: 0 0, 0 20px;
      }
    }
  }

  /* ---------- Row1 · KPI 矩阵 ---------- */
  .lm-kpis {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: repeat(10, minmax(0, 1fr));
    gap: 10px;
  }

  .lm-kpi {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    padding: 11px 12px 10px 16px;
    background: linear-gradient(180deg, rgb(94 231 224 / 5%), transparent 48%), rgb(15 27 45 / 66%);
    border: 1px solid rgb(94 231 224 / 10%);
    border-radius: var(--ui-r-m);
    transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;

    &:hover {
      transform: translateY(-2px);
      border-color: rgb(94 231 224 / 32%);
      box-shadow: 0 8px 22px rgb(4 10 20 / 40%);
    }

    &::before {
      content: '';
      position: absolute;
      top: 9px;
      bottom: 9px;
      left: 0;
      width: 3px;
      border-radius: 2px;
      background: var(--tone);
      box-shadow: 0 0 10px var(--tone-glow);
    }
  }

  .lm-kpi__top {
    display: flex;
    gap: 9px;
    align-items: center;
    min-width: 0;
  }

  /* 图标块：tone 微透底 + tone 亮色图标 + 柔光 */
  .lm-kpi__ico {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 34px;
    height: 34px;
    color: var(--tone);
    border-radius: 10px;

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--tone);
      opacity: 0.13;
      border-radius: inherit;
      box-shadow: 0 0 14px var(--tone-glow);
    }

    :deep(.anticon) {
      position: relative;
      font-size: 17px;
      filter: drop-shadow(0 0 6px var(--tone-glow));
    }
  }

  .lm-kpi__main {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .lm-kpi__val {
    overflow: hidden;
    font-family: var(--lm-mono);
    font-size: 20px;
    font-weight: 650;
    line-height: 1.12;
    color: #f2fbff;
    letter-spacing: -0.01em;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-shadow: 0 0 14px var(--tone-glow);
    font-variant-numeric: tabular-nums;
  }

  .lm-kpi__label {
    overflow: hidden;
    font-size: 11px;
    color: var(--g-text);
    opacity: 0.85;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 7 日迷你趋势（仅 token / 调用卡） */
  .lm-kpi__spark {
    flex: none;
    width: 62px;
    height: 26px;
    color: var(--tone);
    opacity: 0.9;
    filter: drop-shadow(0 0 5px var(--tone-glow));
  }

  .lm-kpi__foot {
    display: flex;
    gap: 6px;
    align-items: center;
    justify-content: space-between;
  }

  .lm-kpi__sub {
    overflow: hidden;
    font-size: 10px;
    color: var(--g-text-mute);
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .lm-kpi__delta {
    flex: none;
    padding: 1px 6px;
    font-family: var(--lm-mono);
    font-size: 10px;
    font-style: normal;
    font-weight: 600;
    border-radius: 999px;
    font-variant-numeric: tabular-nums;

    &.up {
      color: #5ee7e0;
      background: rgb(94 231 224 / 12%);
    }

    &.down {
      color: #f29ab8;
      background: rgb(242 155 184 / 12%);
    }
  }

  /* ---------- Row2 · 中央带 ---------- */
  .lm-belt {
    display: flex;
    gap: 14px;
    align-items: stretch;
    justify-content: center;
    grid-column: 1 / -1;
  }

  .lm-belt__sat {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    flex: 1 1 0;
    min-width: 0;
  }

  .lm-belt__card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    justify-content: center;
    padding: 12px 14px;
    background: rgb(15 27 45 / 66%);
    border: 1px solid rgb(94 231 224 / 10%);
    border-radius: var(--ui-r-m);

    b {
      font-family: var(--lm-mono);
      font-size: 22px;
      font-weight: 650;
      color: #f2fbff;
      line-height: 1.15;
      font-variant-numeric: tabular-nums;
    }

    span {
      font-size: 11px;
      color: var(--g-text);
      opacity: 0.85;
    }

    em {
      overflow: hidden;
      font-style: normal;
      font-size: 10px;
      color: var(--g-text-mute);
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
  }

  /* 预算环：外圈刻度环 + conic 圆环 + 中央大字 */
  .lm-ring {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    justify-content: center;
    width: 190px;
    padding: 10px;
  }

  .lm-ring__wrap {
    position: relative;
    display: grid;
    place-items: center;
    width: 148px;
    height: 148px;
  }

  .lm-ring__ticks {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    opacity: 0.55;
    -webkit-mask-image: radial-gradient(closest-side, transparent 82%, #000 83%);
    mask-image: radial-gradient(closest-side, transparent 82%, #000 83%);
  }

  .lm-ring__disc {
    position: relative;
    display: grid;
    place-items: center;
    width: 128px;
    height: 128px;
    border-radius: 50%;
    box-shadow: 0 0 26px rgb(94 231 224 / 22%);

    /* 中挖空（环底颜色由内联 conic 提供） */
    &::after {
      content: '';
      position: absolute;
      inset: 11px;
      background: #0a1220;
      border-radius: 50%;
    }
  }

  .lm-ring__center {
    position: absolute;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;

    b {
      font-family: var(--lm-mono);
      font-size: 30px;
      font-weight: 700;
      color: #f2fbff;
      line-height: 1;
      text-shadow: 0 0 18px rgb(94 231 224 / 50%);
      font-variant-numeric: tabular-nums;
    }

    span {
      margin-top: 4px;
      font-size: 10.5px;
      color: var(--g-text-mute);
      letter-spacing: 0.08em;
    }
  }

  .lm-ring__foot {
    max-width: 180px;
    overflow: hidden;
    font-size: 10.5px;
    color: var(--g-text-mute);
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;

    &.is-warn {
      color: var(--ck-gold);
    }
  }

  /* 预算环的形状样式已收进 .lm-ring__disc；告警色由 ringConic 内联切换 */

  /* ---------- 卡片基座 ---------- */
  .lm-cd {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    grid-column: span 4;
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-m);
    backdrop-filter: blur(8px);
    transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;

    &:hover {
      transform: translateY(-2px);
      border-color: rgb(94 231 224 / 38%);
      box-shadow: 0 10px 32px rgb(4 10 20 / 45%), 0 0 22px rgb(94 231 224 / 12%);
    }

    /* HUD 四角括号 */
    &::after {
      content: '';
      position: absolute;
      inset: 5px;
      pointer-events: none;
      opacity: 0.4;
      transition: opacity 0.18s ease;
      background:
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) left 0 top 0 / 14px 1.5px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) left 0 top 0 / 1.5px 14px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) right 0 top 0 / 14px 1.5px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) right 0 top 0 / 1.5px 14px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) left 0 bottom 0 / 14px 1.5px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) left 0 bottom 0 / 1.5px 14px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) right 0 bottom 0 / 14px 1.5px no-repeat,
        linear-gradient(var(--tone, var(--ck-cyan)), var(--tone, var(--ck-cyan))) right 0 bottom 0 / 1.5px 14px no-repeat;
    }

    &:hover::after {
      opacity: 0.95;
    }
  }

  .lm-cd--trend {
    grid-column: span 5;
  }

  .lm-cd--third {
    grid-column: span 3;
  }

  .lm-cd--half {
    grid-column: span 6;
  }

  .is-tone-cyan {
    --tone: var(--ck-cyan);
    --tone-glow: rgb(94 231 224 / 45%);
  }

  .is-tone-violet {
    --tone: var(--ck-violet);
    --tone-glow: rgb(167 139 250 / 45%);
  }

  .is-tone-pink {
    --tone: var(--ck-pink);
    --tone-glow: rgb(242 155 184 / 42%);
  }

  .is-tone-gold {
    --tone: var(--ck-gold);
    --tone-glow: rgb(255 209 102 / 42%);
  }

  .is-tone-blue {
    --tone: var(--ck-blue);
    --tone-glow: rgb(110 168 255 / 45%);
  }

  .lm-cd__hd {
    display: flex;
    gap: 10px;
    align-items: baseline;
    margin-bottom: 10px;
  }

  .lm-cd__no {
    flex: none;
    font-family: var(--lm-mono);
    font-size: 11px;
    font-weight: 600;
    color: var(--tone, var(--ck-cyan));
    letter-spacing: 0.06em;
    text-shadow: 0 0 10px var(--tone-glow, transparent);
  }

  .lm-cd__tt {
    display: flex;
    gap: 8px;
    align-items: baseline;
    min-width: 0;

    b {
      font-size: 13px;
      font-weight: 650;
      color: var(--g-text);
      letter-spacing: 0.01em;
      white-space: nowrap;
    }

    em {
      overflow: hidden;
      font-style: normal;
      font-family: var(--lm-mono);
      font-size: 9.5px;
      color: var(--g-text-mute);
      letter-spacing: 0.14em;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .lm-cd__side {
    flex: none;
    margin-left: auto;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
    font-variant-numeric: tabular-nums;

    &.is-warn {
      color: var(--ck-gold);
    }

    b {
      color: var(--g-text);
      font-family: var(--lm-mono);
    }
  }

  .lm-cd .g-chart--sm {
    padding-bottom: 8px;
  }

  /* ---------- 08 记忆构成：占比环 + 图例 ---------- */
  .lm-mix {
    display: flex;
    gap: 10px;
    align-items: center;
    min-height: 168px;
    margin-bottom: 4px;
  }

  .lm-mix__pie {
    flex: 1 1 0;
    min-width: 0;
    height: 168px;
  }

  .lm-mix__legend {
    display: flex;
    flex: 0 0 96px;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .lm-mix__row {
    display: flex;
    gap: 7px;
    align-items: center;
    min-width: 0;

    i {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }

    span {
      flex: 1;
      overflow: hidden;
      font-size: 11px;
      color: var(--g-text-sub);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    b {
      flex: none;
      font-family: var(--lm-mono);
      font-size: 11.5px;
      color: var(--g-text);
      font-variant-numeric: tabular-nums;
    }
  }

  .lm-dimline {
    padding: 8px 0;
    font-size: 11.5px;
    color: var(--g-text-mute);
  }

  /* 留存三层：层叠菱形板 */
  .lm-layers {
    display: flex;
    gap: 14px;
    align-items: center;
    margin-top: auto;
    padding-top: 10px;
  }

  .lm-layers__stack {
    position: relative;
    flex: none;
    width: 108px;
    height: 86px;
  }

  .lm-layers__plate {
    position: absolute;
    top: calc(38px - var(--i) * 17px);
    left: 50%;
    width: 64px;
    height: 64px;
    border-width: 1px;
    border-style: solid;
    border-radius: 6px;
    opacity: 0.75;
    transform: translateX(-50%) rotateX(58deg) rotate(45deg);
  }

  .lm-layers__list {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
  }

  .lm-layers__row {
    display: flex;
    gap: 8px;
    align-items: center;

    i {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 2px;
    }

    span {
      flex: 1;
      font-size: 11.5px;
      color: var(--g-text-sub);
    }

    b {
      font-family: var(--lm-mono);
      font-size: 13px;
      color: var(--g-text);
      font-variant-numeric: tabular-nums;
    }
  }

  /* ---------- 09 她的状态舱 ---------- */
  .lm-state {
    display: flex;
    flex: 1;
    gap: 16px;
    align-items: center;
  }

  .lm-holo {
    position: relative;
    flex: none;
    width: 104px;
    height: 104px;
  }

  .lm-holo img {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 2;
    width: 72px;
    height: 72px;
    object-fit: cover;
    border: 1px solid rgb(94 231 224 / 45%);
    border-radius: 50%;
    box-shadow:
      0 0 0 3px rgb(94 231 224 / 10%),
      0 0 26px rgb(94 231 224 / 35%);
    transform: translate(-50%, -50%);
  }

  .lm-holo__ring,
  .lm-holo__ring2 {
    position: absolute;
    top: 50%;
    left: 50%;
    border-radius: 50%;
    pointer-events: none;
  }

  .lm-holo__ring {
    width: 104px;
    height: 104px;
    border: 1px dashed rgb(94 231 224 / 45%);
    transform: translate(-50%, -50%);
  }

  .lm-holo__ring2 {
    width: 88px;
    height: 88px;
    background: conic-gradient(
      from 0deg,
      transparent 0 40deg,
      rgb(94 231 224 / 85%) 55deg 70deg,
      transparent 85deg 200deg,
      rgb(167 139 250 / 75%) 215deg 228deg,
      transparent 243deg 360deg
    );
    -webkit-mask: radial-gradient(closest-side, transparent calc(100% - 2.5px), rgb(0 0 0 / 90%) calc(100% - 1.5px));
    mask: radial-gradient(closest-side, transparent calc(100% - 2.5px), rgb(0 0 0 / 90%) calc(100% - 1.5px));
    transform: translate(-50%, -50%);
  }

  .lm-holo__base {
    position: absolute;
    bottom: -12px;
    left: 50%;
    width: 92px;
    height: 14px;
    background: radial-gradient(50% 100% at 50% 50%, rgb(94 231 224 / 38%), transparent 72%);
    transform: translateX(-50%);
  }

  @media (prefers-reduced-motion: no-preference) {
    .lm-holo img {
      animation: lm-holo-float 4.5s ease-in-out infinite;
    }

    .lm-holo__ring {
      animation: lm-holo-spin 16s linear infinite;
    }

    .lm-holo__ring2 {
      animation: lm-holo-spin-r 9s linear infinite;
    }

    @keyframes lm-holo-float {
      0%, 100% { transform: translate(-50%, -50%); }
      50% { transform: translate(-50%, calc(-50% - 5px)); }
    }

    @keyframes lm-holo-spin {
      to { transform: translate(-50%, -50%) rotate(360deg); }
    }

    @keyframes lm-holo-spin-r {
      to { transform: translate(-50%, -50%) rotate(-360deg); }
    }
  }

  .lm-state__info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }

  .lm-mood {
    align-self: flex-start;
    padding: 3px 10px;
    font-size: 11.5px;
    color: var(--g-text-sub);
    background: rgb(120 140 170 / 12%);
    border: 1px solid rgb(120 140 170 / 22%);
    border-radius: 999px;

    &.is-up {
      color: var(--ck-cyan);
      background: rgb(94 231 224 / 10%);
      border-color: rgb(94 231 224 / 32%);
    }

    &.is-down {
      color: var(--ck-violet);
      background: rgb(167 139 250 / 10%);
      border-color: rgb(167 139 250 / 32%);
    }
  }

  .lm-state__meter-hd {
    display: flex;
    justify-content: space-between;
    margin-bottom: 5px;
    font-size: 11px;
    color: var(--g-text-mute);

    b {
      font-family: var(--lm-mono);
      color: var(--g-text);
      font-variant-numeric: tabular-nums;
    }
  }

  .lm-state__meter-bar {
    position: relative;
    display: block;
    height: 5px;
    overflow: hidden;
    background: rgb(94 231 224 / 8%);
    border-radius: 3px;

    i {
      position: absolute;
      inset: 0 auto 0 0;
      background: linear-gradient(90deg, #5ee7e0, #6ea8ff, #a78bfa);
      border-radius: 3px;
      box-shadow: 0 0 12px rgb(94 231 224 / 45%);
      transition: width 0.6s cubic-bezier(0.16, 1, 0.3, 1);
    }
  }

  .lm-state__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;

    b {
      display: block;
      font-family: var(--lm-mono);
      font-size: 17px;
      font-weight: 650;
      color: var(--g-text);
      font-variant-numeric: tabular-nums;
    }

    span {
      font-size: 10px;
      color: var(--g-text-mute);
    }
  }

  /* ---------- 10 会话 Top（列表风格） ---------- */
  .lm-peers {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: space-evenly;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lm-peers li {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
    padding: 3px 0;
  }

  .lm-peers__rank {
    flex: none;
    font-family: var(--lm-mono);
    font-size: 10.5px;
    color: var(--tone, var(--ck-blue));
    opacity: 0.85;
  }

  .lm-peers__name {
    flex: none;
    max-width: 38%;
    overflow: hidden;
    font-size: 12px;
    color: var(--g-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lm-peers__scene {
    flex: none;
    padding: 0 5px;
    font-style: normal;
    font-size: 10px;
    color: var(--g-text-mute);
    background: rgb(120 140 170 / 12%);
    border-radius: 4px;
  }

  .lm-peers__bar {
    position: relative;
    flex: 1;
    height: 4px;
    overflow: hidden;
    background: rgb(110 168 255 / 8%);
    border-radius: 2px;

    i {
      position: absolute;
      inset: 0 auto 0 0;
      background: linear-gradient(90deg, rgb(110 168 255 / 40%), #6ea8ff);
      border-radius: 2px;
    }
  }

  .lm-peers__n {
    flex: none;
    min-width: 30px;
    font-family: var(--lm-mono);
    font-size: 12px;
    color: var(--g-text);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  /* ---------- 入场：错峰揭示 ---------- */
  @media (prefers-reduced-motion: no-preference) {
    .lm-live > * {
      animation: lm-rise 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .lm-live > *:nth-child(2) { animation-delay: 50ms; }
    .lm-live > *:nth-child(3) { animation-delay: 100ms; }
    .lm-live > *:nth-child(4) { animation-delay: 150ms; }
    .lm-live > *:nth-child(5) { animation-delay: 200ms; }
    .lm-live > *:nth-child(6) { animation-delay: 250ms; }
    .lm-live > *:nth-child(7) { animation-delay: 300ms; }
    .lm-live > *:nth-child(8) { animation-delay: 350ms; }
    .lm-live > *:nth-child(9) { animation-delay: 400ms; }
    .lm-live > *:nth-child(10) { animation-delay: 450ms; }
    .lm-live > *:nth-child(11) { animation-delay: 500ms; }
    .lm-live > *:nth-child(12) { animation-delay: 550ms; }

    @keyframes lm-rise {
      from {
        opacity: 0;
        transform: translateY(16px);
      }

      to {
        opacity: 1;
        transform: none;
      }
    }
  }

  /* ---------- 响应式 ---------- */
  @media (max-width: 1400px) {
    .lm-kpis {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }

  @media (max-width: 1100px) {
    .lm-live {
      grid-template-columns: minmax(0, 1fr);
    }

    .lm-live > * {
      grid-column: 1 / -1;
    }

    .lm-kpis {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .lm-belt {
      flex-direction: column;
    }

    .lm-holo {
      display: none;
    }
  }

  @media (max-width: 480px) {
    .lm-kpis {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
