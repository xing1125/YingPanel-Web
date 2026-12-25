<!--
  记忆体检 —— 荧后台「记忆」页

  只读。数据来自 GET /api/admin/lumi/memory（LumiData.memoryHealth + memoryGraph）。

  2026-11-07 星图独立成舱：大星图搬去顶层「星图」页签（StarCockpit.vue，全屏沉浸驾驶舱），
  本页回归数据与管理内容——总览 / 实时流 / 生长 / 花费 / 日记 / 情报，
  不再嵌大地图（graph 数据仍保留：LiveFeed 的实时流需要它）。
  toc 的「星图」按钮 emit('goto-star')，由 MemoryDomain 转发给 index.vue 切页签。
-->
<template>
  <div class="mt">
    <div v-if="err" class="mt-tip is-bad">{{ err }}</div>
    <div v-else-if="!health" class="mt-tip">读取中…</div>

    <template v-else>
      <div class="mt-root">
        <!-- 总览 -->
        <MemoryHero :health="health" :to-target-days="toTargetDays" />

        <!-- 生活层：她这一天怎么过的（一句话，不是仪表盘） -->
        <section v-if="day" class="mt-today">
          <span class="mt-today__k">今天</span>
          <span class="mt-today__v">{{ dayLine }}</span>
          <span v-if="day.quiet" class="mt-today__q">· {{ day.quiet }}</span>
        </section>

        <!-- 她的日记：整页唯一暖色块，球上她是核心、这里是她的声音 -->
        <section class="mt-diaryq">
          <div class="mt-diaryq__tag"
            >她的日记<b>{{ diary?.days?.[0]?.label ?? '—' }}</b></div
          >
          <div class="mt-diaryq__quote">{{ diaryQuote }}</div>
          <button type="button" class="mt-diaryq__go" @click="emit('goto-diary')">去日记 ↗</button>
        </section>

        <nav class="mt-toc">
          <button type="button" class="is-star" @click="emit('goto-star')">01 星图 ↗</button>
          <button type="button" @click="$el.querySelector('#sec-grow')?.scrollIntoView({ behavior: 'smooth' })">02 生长</button>
          <button type="button" @click="emit('goto-diary')">04 日记 ↗</button>
        </nav>

        <!-- 记忆流：读得到原文 + 存续条 -->
        <section class="mt-card mt-flow">
          <div class="mt-card__hd">
            <b><i class="mt-no">01</i>记忆流 · 原文</b>
            <span>每 10s 轮询 · 只读</span>
          </div>
          <div class="mt-flow__list">
            <div v-for="m in memoryRows" :key="m.id" class="mt-flow__row" :title="'查看原话出处'" @click="openEvidence(m)">
              <div class="mt-flow__tm">{{ m.tm }}</div>
              <div class="mt-flow__dot" :style="{ background: m.color, color: m.color }"></div>
              <div class="mt-flow__body">
                <div class="mt-flow__head">
                  <span class="mt-flow__who">{{ m.who }}</span>
                  <span class="mt-flow__cat" :style="{ color: m.color, borderColor: m.color + '55' }">{{ m.kind }}</span>
                  <span class="mt-flow__tx">{{ m.v }}</span>
                </div>
                <div class="mt-flow__keep">
                  <div class="mt-flow__bar"><i :style="{ width: m.gistPct + '%', background: m.color }"></i></div>
                  <span>留存 {{ m.gistPct }}% · 半衰 {{ m.hl }}天</span>
                  <span v-if="m.pinned" class="mt-flow__pin">🧷 钉住</span>
                  <span v-if="m.say === 'never'" class="mt-flow__pin">🔇 别说</span>
                  <span v-else-if="m.say === 'ask'" class="mt-flow__pin">🤫 问起才说</span>
                  <span v-if="m.srcOk === false" class="mt-flow__gone">出处没对上</span>
                  <span v-if="m.gone" class="mt-flow__gone">快沉了</span>
                </div>
              </div>
            </div>
            <div v-if="!memoryRows.length" class="mt-dim">还没有任何记忆。</div>
          </div>
        </section>

        <!-- 她刷了啥：口味 + 最近视频（读静态快照；主题/内容/链接可改，存本机） -->
        <section class="mt-card mt-watch">
          <div class="mt-card__hd">
            <b><i class="mt-no">05</i>她刷了啥</b>
            <span>{{ watchItems.length ? `${watchItems.length} 条${watchTotalText} · 主题/内容/理由可点改` : '还没有视频摄入记录' }}</span>
          </div>
          <div v-if="taste.length" class="mt-watch__taste">
            <div class="mt-watch__taste-hd">
              <span class="mt-watch__tag">口味</span>
              <span class="mt-watch__meta">{{ tasteMetaText }}</span>
            </div>
            <!-- 占比条：宽度按 share，合计 100%——一眼看出主次，不用逐个读数字 -->
            <div class="mt-watch__bar" role="img" :aria-label="tasteMetaText">
              <span
                v-for="t in taste"
                :key="t.topic"
                class="mt-watch__seg"
                :style="{ flexGrow: Number(t.share) || 0.1, background: tasteColor(t.topic) }"
                :title="`${t.topic}　${t.share}%　${t.n} 条　±${t.pm} 个百分点`"
              ></span>
            </div>
            <div class="mt-watch__chips">
              <span v-for="t in tasteTop" :key="t.topic" class="mt-watch__chip" :title="`${t.topic}　占 ${t.share}%（±${t.pm}）　命中 ${t.n} 条`">
                <i class="mt-watch__dot" :style="{ background: tasteColor(t.topic) }"></i>
                {{ t.topic }}
                <b>{{ Number(t.share).toFixed(1) }}%</b>
                <em>{{ t.n }} 条</em>
              </span>
              <span v-if="tasteRest" class="mt-watch__chip mt-watch__chip--rest" :title="tasteRest.topics.join('、')">
                其它 <b>{{ tasteRest.share.toFixed(1) }}%</b> <em>{{ tasteRest.n }} 条</em>
              </span>
            </div>
          </div>
          <div class="mt-watch__list">
            <div v-for="(it, i) in watchItems" :key="editKey(it)" class="mt-watch__row">
              <span class="mt-watch__ix">{{ String(i + 1).padStart(2, '0') }}</span>
              <div class="mt-watch__body">
                <div class="mt-watch__head">
                  <span class="mt-watch__v" contenteditable="true" spellcheck="false" title="点击可改" @blur="saveWatch(it, 'v', $event)">{{ watchField(it, 'v') }}</span>
                  <span class="mt-watch__src">{{ it.source || '未知' }}</span>
                  <span class="mt-watch__day">{{ it.day || '—' }}</span>
                </div>
                <div v-if="watchField(it, 'content')" class="mt-watch__content" contenteditable="true" spellcheck="false" title="点击可改" @blur="saveWatch(it, 'content', $event)">{{
                  watchField(it, 'content')
                }}</div>
                <!-- 她为什么点进去：摄入时她自己写的一句话，跟客观摘要是两回事 -->
                <div v-if="watchField(it, 'why')" class="mt-watch__why">
                  <span class="mt-watch__why-k">为什么点进去</span>
                  <span class="mt-watch__why-v" contenteditable="true" spellcheck="false" title="点击可改" @blur="saveWatch(it, 'why', $event)">{{ watchField(it, 'why') }}</span>
                </div>
                <div class="mt-watch__meta">
                  <a v-if="safeUrl(it)" :href="safeUrl(it)" target="_blank" rel="noopener" class="mt-watch__link">打开原视频 ↗</a>
                  <span class="mt-watch__url" contenteditable="true" spellcheck="false" title="点击可改链接" @blur="saveWatch(it, 'url', $event)">{{ safeUrl(it) || '无链接' }}</span>
                </div>
              </div>
            </div>
            <div v-if="!watchItems.length" class="mt-dim">还没有视频摄入记录。</div>
          </div>
        </section>

        <!-- 星图下方的模块 -->
        <div class="mt-modules">
          <ReadyRings :health="health" :to-target-days="toTargetDays" />

          <section class="mt-card mt-loops">
            <div class="mt-card__hd">
              <b><i class="mt-no">03</i>未完之事</b>
              <span>{{ loopRows.length ? `${loopRows.length} 件进行中` : '没有进行中的事项' }}</span>
            </div>
            <div class="mt-loops">
              <div v-for="l in loopRows" :key="l.id" class="mt-loops__row" :title="l.v">
                <em>{{ l.who }}</em>
                <span>{{ l.v }}</span>
                <span class="mt-loops__act">
                  <button type="button" @click="loopClose(l.raw, 'done')">完成</button>
                  <button type="button" @click="loopClose(l.raw, 'drop')">放弃</button>
                </span>
                <b>{{ l.age }}天</b>
              </div>
              <div v-if="!loopRows.length" class="mt-dim">她现在没有挂着的事。</div>
            </div>
          </section>

          <section class="mt-card mt-blanks">
            <div class="mt-card__hd">
              <b><i class="mt-no">04</i>还在空白的人</b>
              <span>{{ blanks.length }} 人 · 见过但没记住</span>
            </div>
            <div class="mt-blanks">
              <div class="mt-blanks__cloud">
                <span v-for="b in blanks.slice(0, 10)" :key="b.peer">{{ b.name }}</span>
                <span v-if="blanks.length > 10" class="mt-blanks__more">+{{ blanks.length - 10 }}</span>
              </div>
              <div class="mt-blanks__note"
                >这 <b>{{ blanks.length }} 人</b>是「她见过但没记住任何事」的——提醒她去聊，比等采集快得多。</div
              >
            </div>
          </section>
        </div>

        <!-- 记忆生长 -->
        <section class="mt-card mt-grow">
          <div class="mt-card__hd">
            <b><i class="mt-no">02</i>记忆生长</b>
            <span>{{ growth.length ? `${growth[0].day} → ${growth[growth.length - 1].day}` : '还没有数据' }}</span>
          </div>

          <div class="mt-grow__body">
            <GrowthChart :growth="growth" />

            <div class="mt-grow__side">
              <div class="mt-mini">
                <div
                  ><b>{{ addedToday }}</b
                  ><span>今天新增</span></div
                >
                <div
                  ><b>{{ addedWeek }}</b
                  ><span>近 7 天</span></div
                >
                <div
                  ><b>{{ health.facts.total }}</b
                  ><span>累计</span></div
                >
              </div>

              <div class="mt-stack">
                <i v-for="k in health.kinds" :key="k.k" :style="{ width: (k.n / kindTotal) * 100 + '%', background: COLOR[k.k] || '#8fa3bf' }"></i>
              </div>
              <div class="mt-kleg">
                <span v-for="k in health.kinds" :key="k.k">
                  <i :style="{ background: COLOR[k.k] || '#8fa3bf' }"></i>{{ k.k }} <b>{{ k.n }}</b>
                </span>
              </div>

              <div class="mt-fade">
                <span class="mt-fade__hd">快沉底的</span>
                <div v-for="f in health.fading" :key="f.v" class="mt-fade__row">
                  <em>{{ f.k }}</em>
                  <span :title="f.v">{{ f.v }}</span>
                  <b>{{ f.days }}天没提</b>
                </div>
                <div v-if="!health.fading.length" class="mt-dim">没有快过期的条目。</div>
              </div>
            </div>
          </div>
        </section>

        <!-- 用量与主动性 -->
        <SpendCard :spend="spend" />

        <!-- 她的日记：日历式全文阅读在「日记」页签（DiaryPanel），这里只留摘要 + 跳转，消掉两处渲染 -->
        <section class="mt-card mt-diarysec" id="sec-diary">
          <div class="mt-card__hd">
            <b><i class="mt-no">04</i>她的日记</b>
            <span v-if="diary">{{ diary.total }} 篇 · 素材够了次日才补写（≥{{ diary.minMessages }} 条/天）</span>
            <span v-else>读取中…</span>
          </div>
          <div class="mt-diary-jump">
            <span v-if="diary?.days?.length">最新一篇 {{ diary.days[0].label }}（{{ diary.days[0].chars }} 字）</span>
            <span v-else-if="diary" class="mt-dim">还没有日记。她在次日第一次开口时补写前一天的。</span>
            <button type="button" class="mt-diary-jump__go" @click="emit('goto-diary')">去「日记」页签看全文 →</button>
          </div>
        </section>

        <!-- 人 -->
        <MemoryIntel :health="health" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import './tokens.css';
  import GrowthChart from './GrowthChart.vue';
  import MemoryHero from './MemoryHero.vue';
  import ReadyRings from './ReadyRings.vue';
  import SpendCard from './SpendCard.vue';
  import MemoryIntel from './MemoryIntel.vue';
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

  const emit = defineEmits<{ (e: 'goto-diary'): void; (e: 'goto-star'): void }>();
  /** active：本挂载点当前是否可见。不可见就停轮询，省接口 */
  const props = withDefaults(defineProps<{ active?: boolean }>(), { active: true });
  import { lumiApi } from './api';
  // 分类配色：记忆生长的类型条还在用
  import { COLOR } from './memoryGraphGeom';

  const health = ref<any>(null);

  // 她刷了啥：直接读静态快照（/guoba/lumi-cockpit/assets/lumi_data.json），
  // 不新增后端接口；失败静默，保持区块骨架。
  const lumiSnap = ref<any>({});
  const WATCH_EDIT_KEY = 'lumi:watch-edits';
  const watchEdits = ref<Record<string, any>>({});
  function readEdits() {
    try {
      return JSON.parse(localStorage.getItem(WATCH_EDIT_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }
  async function loadSnapshot() {
    try {
      const r = await fetch('/guoba/lumi-cockpit/assets/lumi_data.json', { cache: 'no-store' });
      if (!r.ok) return;
      lumiSnap.value = await r.json();
      watchEdits.value = readEdits();
    } catch {
      /* 数据源没接通就保持空 */
    }
  }
  const taste = computed<any[]>(() => (Array.isArray(lumiSnap.value.taste) ? lumiSnap.value.taste : []));
  const tasteMeta = computed<any>(() => lumiSnap.value.tasteMeta || {});
  /** 只亮前 8 名：15 个 chip 排三行反而看不出主次，剩下的并成「其它」 */
  const tasteTop = computed<any[]>(() => taste.value.slice(0, 8));
  const tasteRest = computed<any>(() => {
    const rest = taste.value.slice(8);
    if (!rest.length) return null;
    const round1 = (v: number) => Math.round(v * 10) / 10;
    return {
      share: round1(rest.reduce((s: number, t: any) => s + (Number(t.share) || 0), 0)),
      n: rest.reduce((s: number, t: any) => s + (Number(t.n) || 0), 0),
      topics: rest.map((t: any) => t.topic),
    };
  });
  /** 头一行写清分母：光看 16.2 不知道是「16.2 条」还是「16.2%」 */
  const tasteMetaText = computed(() => {
    const rows = Number(tasteMeta.value.rows) || 0;
    if (!rows) return '';
    const cls = Number(tasteMeta.value.classified) || 0;
    const days = Number(tasteMeta.value.windowDays) || 30;
    const half = Number(tasteMeta.value.halfLife) || 14;
    return `近 ${days} 天 ${rows} 条 · 归类 ${cls} 条（${Math.round((cls / rows) * 100)}%）· ${half} 天半衰`;
  });
  // 排名色阶：前 8 名由深到浅，第 9 名往后统一并成一种淡灰蓝——
  // 太淡的尾巴在 6px 细条上会看成「空白」，反而不像数据。
  const TASTE_HUES = ['#2E6FB8', '#3A77C1', '#4682C9', '#548FCF', '#669DD6', '#7AAEDD', '#8FBEE4', '#A6CDEA'];
  const TASTE_TAIL = '#C3D3E6';
  function tasteColor(topic: string) {
    const i = taste.value.findIndex((t: any) => t.topic === topic);
    return i < 0 || i >= TASTE_HUES.length ? TASTE_TAIL : TASTE_HUES[i];
  }
  const watchItems = computed<any[]>(() => {
    const w = lumiSnap.value.watch || {};
    return Array.isArray(w.items) ? w.items.slice(0, 12) : [];
  });
  /** 累计刷了多少条 / 其中几条真被她拿去开口了（items 只是最近的滚动窗口） */
  const watchTotalText = computed(() => {
    const w = lumiSnap.value.watch || {};
    const total = Number(w.total) || 0;
    const used = Number(w.used) || 0;
    const bits: string[] = [];
    if (total > watchItems.value.length) bits.push(`累计 ${total}`);
    if (used) bits.push(`提过 ${used}`);
    return bits.length ? `（${bits.join(' · ')}）` : '';
  });
  const editKey = (it: any) => `${it.at}|${it.v}`;
  function watchField(it: any, field: 'v' | 'content' | 'url' | 'why') {
    const e = watchEdits.value[editKey(it)] || {};
    if (field === 'url') return e.url != null ? e.url : it.url || '';
    return e[field] != null ? e[field] : it[field] || '';
  }
  function saveWatch(it: any, field: 'v' | 'content' | 'url' | 'why', ev: Event) {
    const val = String((ev.target as HTMLElement)?.textContent || '').trim();
    const k = editKey(it);
    const next = { ...(watchEdits.value[k] || {}), [field]: val };
    watchEdits.value = { ...watchEdits.value, [k]: next };
    try {
      localStorage.setItem(WATCH_EDIT_KEY, JSON.stringify(watchEdits.value));
    } catch {
      /* 本机存不了就算了 */
    }
  }
  function safeUrl(it: any) {
    const u = String(watchField(it, 'url') || '');
    return /^https?:\/\//i.test(u) ? u : '';
  }

  const graph = ref<any>({ nodes: [], links: [], categories: [] });
  const err = ref('');
  // 她的日记：一天一篇，变化以天计，挂载时拉一次就够（不进 10 秒轮询）
  const diary = ref<any>(null);
  // 今天：她这一天怎么过的（说了几句、主动几次、为什么安静）
  const day = ref<any>(null);

  const dayLine = computed(() => {
    const d = day.value;
    if (!d) return '';
    const hm = (t: number) => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    if (!d.first) return '一句话都没说过';
    const bits = [`${hm(d.first)}–${hm(d.last)}`, `${d.mine} 句`, `${d.peers} 个会话`];
    if (d.proactive?.sent) bits.push(`主动 ${d.proactive.sent} 次`);
    else if (d.proactive?.last && !d.proactive.last.hit) bits.push('想主动没成');
    bits.push(`早${d.greet?.morning ? '✓' : '—'} 晚${d.greet?.night ? '✓' : '—'}`);
    return bits.join(' · ');
  });

  const toTargetDays = computed(() => {
    const h = health.value;
    if (!h) return 0;
    return Math.max(0, Math.ceil((h.threshold.facts.target - h.facts.total) / Math.max(0.1, h.perDay)));
  });

  /* ---------- 未完之事清单 ---------- */
  const loopRows = computed(() => {
    const cats = graph.value.categories ?? [];
    const li = cats.indexOf('未完的事');
    if (li < 0) return [];
    // peer 是 wxid，映射成人名——清单上写编号没有意义
    const names = new Map<string, string>();
    for (const n of graph.value.nodes ?? []) {
      if ((n.category ?? 0) === 0) names.set(n.id, n.name);
    }
    const now = Date.now();
    return (graph.value.nodes ?? [])
      .filter((n: any) => (n.category ?? 0) === li)
      .map((n: any) => ({
        id: n.id,
        raw: n.raw ?? {},
        v: String(n.raw?.v ?? n.name ?? ''),
        who: names.get(n.raw?.peer ?? '') ?? '未知',
        age: n.raw?.at ? Math.max(0, Math.round((now - n.raw.at) / 86400000)) : 0,
      }))
      .sort((a: any, b: any) => b.age - a.age);
  });

  /* ---------- 记忆生长 ---------- */
  const growth = computed(() => health.value?.growth ?? []);

  const addedToday = computed(() => {
    const g = growth.value;
    if (!g.length) return 0;
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const hit = g.find((p: any) => p.day === key);
    return hit ? hit.added : 0;
  });

  const addedWeek = computed(() => {
    const since = Date.now() - 7 * 86400000;
    return growth.value.filter((p: any) => p.ts >= since).reduce((s: number, p: any) => s + p.added, 0);
  });

  /* ---------- 记忆流：原文 + 存续（按类型半衰，和召回口径一致） ---------- */
  const HALF_LIFE: Record<string, number> = { 事件: 7, 其他: 7, 计划: 2, 关系: 90, 爱好: 60, 口味: 60, 宠物: 60, 工作: 180, 称呼: 365, 城市: 365, 忌讳: 365 };
  const memoryRows = computed(() => {
    const names = new Map<string, string>();
    for (const n of graph.value.nodes ?? []) {
      if ((n.category ?? 0) === 0) names.set(n.id, n.name);
    }
    const now = Date.now();
    return (graph.value.nodes ?? [])
      .filter((n: any) => (n.category ?? 0) > 0 && n.raw?.v && n.raw?.at)
      .map((n: any) => {
        const kind = (graph.value.categories ?? [])[n.category] ?? '其他';
        const hl = HALF_LIFE[n.raw?.k] ?? HALF_LIFE[kind] ?? 30;
        const ageD = Math.max(0, (now - n.raw.at) / 86400000);
        const gist = Math.pow(0.5, ageD / hl);
        return {
          id: n.id,
          peer: n.raw?.peer ?? '',
          fullK: n.raw?.k ?? kind,
          fullV: String(n.raw?.v ?? ''),
          tm: new Date(n.raw.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
          who: names.get(n.raw.peer ?? '') ?? '未知',
          kind: n.raw?.k ?? kind,
          v: String(n.raw.v).slice(0, 60),
          color: COLOR[n.raw?.k] || COLOR[kind] || '#8fa3bf',
          gistPct: Math.round(gist * 100),
          gone: gist < 0.15,
          hl,
          pinned: !!n.raw?.pinned,
          // 提不提：never=别说，ask=问起才说；srcOk=false=模型给的原话在聊天记录里对不上
          say: n.raw?.say || 'normal',
          srcOk: n.raw?.srcOk,
        };
      })
      .sort((a: any, b: any) => (b.tm > a.tm ? 1 : -1))
      .slice(0, 24);
  });

  /* ---------- 空白名单 ---------- */
  const blanks = computed(() => graph.value.blanks ?? []);

  /* ---------- 记忆流行：点开 evidence 查原话出处 ---------- */
  function openEvidence(m: any) {
    if (!m?.peer || !m?.fullK) return;
    const q = new URLSearchParams({ peer: m.peer, k: m.fullK, v: m.fullV || '' });
    window.open(`/guoba/lumi-memory/evidence.html?${q.toString()}`, '_blank');
  }

  /* ---------- 未完之事：完成 / 放弃 ---------- */
  async function loopClose(n: any, action: 'done' | 'drop') {
    try {
      await lumiApi.loopCall({ peer: n?.peer, v: n?.v ?? '', action });
      await pull();
    } catch (e: any) {
      err.value = e?.message || String(e);
    }
  }

  /** 日记摘句：最新一篇的第一句 */
  const diaryQuote = computed(() => {
    const d0 = diary.value?.days?.[0];
    const text = String(d0?.text ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) return '她还没写过日记。她在次日第一次开口时补写前一天的。';
    const m2 = /[。！？!?]/.exec(text);
    const first = m2 ? text.slice(0, m2.index + 1) : text.slice(0, 42);
    return first.length > 44 ? `${first.slice(0, 44)}…` : first;
  });

  /* ---------- 用量与主动性 ---------- */
  const spend = computed(
    () =>
      health.value?.spend ?? {
        days: [],
        today: { tokens: 0, calls: 0, limit: 0, ratio: 0, mode: 'normal' },
        models: [],
        proactive: { enabled: false, sent: 0, dailyMax: 0, lastAt: 0, roll: null },
      },
  );

  const kindTotal = computed(() => (health.value?.kinds ?? []).reduce((s: number, k: any) => s + k.n, 0) || 1);

  /**
   * 拉一次记忆数据（health 供总览/生长/花费/情报，graph 供 LiveFeed 实时流）。
   * 大星图已独立成「星图」页签（StarMapPage.vue），这里不再管图的布局。
   */
  async function pull() {
    const res: any = await lumiApi.memory();
    health.value = res?.health ?? null;
    graph.value = res?.graph ?? { nodes: [], links: [], categories: [] };
  }

  /* 轮询：只在页面可见时拉 */
  let pollTimer: any = 0;
  async function tick() {
    try {
      if (props.active && document.visibilityState === 'visible') await pull();
    } catch {
      /* 轮询失败不打扰人，下一轮再来 */
    }
    pollTimer = setTimeout(tick, 10000);
  }

  /* 首次拉数：挂载时不一定可见（页签 v-show），active 变 true 才 boot。
     booted 防重复（active 反复切换只拉一次首屏）。 */
  let booted = false;
  async function boot() {
    if (booted) return;
    booted = true;
    try {
      await pull();
      lumiApi
        .diary(8)
        .then((d: any) => (diary.value = d ?? null))
        .catch(() => (diary.value = null));
      // 生活层日志：一天一行，按天变，不跟着 10s 轮询走
      lumiApi
        .day()
        .then((d: any) => (day.value = d ?? null))
        .catch(() => (day.value = null));
    } catch (e: any) {
      err.value = `读取记忆数据失败：${e?.message || e}`;
    }
  }

  onMounted(async () => {
    pollTimer = setTimeout(tick, 10000);
    loadSnapshot();
    if (props.active) await boot();
  });

  watch(
    () => props.active,
    (v) => {
      if (v) boot();
    },
  );

  onBeforeUnmount(() => {
    clearTimeout(pollTimer);
  });
</script>

<style scoped>
  .mt-watch__taste {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 2px 0 12px;
  }
  .mt-watch__taste-hd {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
  }
  .mt-watch__meta {
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
  }
  /* 占比条：6px 细条，段与段之间留一道白线，免得同色相邻糊成一条 */
  .mt-watch__bar {
    display: flex;
    height: 6px;
    border-radius: 3px;
    overflow: hidden;
    background: var(--ui-line-soft);
  }
  .mt-watch__seg {
    flex-grow: 1;
    flex-basis: 0;
    min-width: 2px;
    transition: flex-grow 0.3s ease;
  }
  .mt-watch__seg + .mt-watch__seg {
    box-shadow: inset 1px 0 0 var(--ui-card, #fff);
  }
  .mt-watch__chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .mt-watch__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex: none;
  }
  .mt-watch__tag {
    color: var(--ui-dim);
    font-size: var(--ui-fs-xs);
    margin-right: 2px;
  }
  .mt-watch__chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border: 1px solid var(--ui-chip-line);
    border-radius: var(--ui-radius-pill);
    background: var(--ui-chip-bg);
    color: var(--ui-dim);
    font-size: var(--ui-fs-xs);
  }
  .mt-watch__chip b {
    color: var(--ui-accent);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .mt-watch__chip em {
    color: var(--ui-dim);
    font-style: normal;
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
  }
  .mt-watch__chip--rest {
    border-style: dashed;
  }
  .mt-watch__list {
    display: grid;
  }
  .mt-watch__row {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 10px;
    padding: 7px 0;
    border-bottom: 1px solid var(--ui-line-soft);
  }
  .mt-watch__row:last-child {
    border-bottom: 0;
  }
  .mt-watch__ix {
    color: var(--ui-dim);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    padding-top: 2px;
  }
  .mt-watch__body {
    min-width: 0;
  }
  .mt-watch__head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }
  .mt-watch__v {
    flex: 1;
    min-width: 0;
    color: var(--ui-text);
    font-size: 12.5px;
    line-height: 1.5;
    border-radius: 4px;
    outline: none;
  }
  .mt-watch__src,
  .mt-watch__day {
    flex: 0 0 auto;
    color: var(--ui-dim);
    font-size: 11px;
  }
  .mt-watch__content {
    margin-top: 3px;
    color: var(--ui-dim);
    font-size: 12px;
    line-height: 1.55;
    overflow-wrap: anywhere;
    border-radius: 4px;
    outline: none;
  }
  .mt-watch__v:hover,
  .mt-watch__content:hover,
  .mt-watch__url:hover {
    background: var(--ui-faint);
  }
  .mt-watch__v:focus,
  .mt-watch__content:focus,
  .mt-watch__url:focus {
    background: var(--ui-faint);
    box-shadow: 0 0 0 1px var(--ui-line);
  }
  /* 她的动机：小标签 + 引文，跟上面那条客观摘要分开，不然读者分不清谁说的 */
  .mt-watch__why {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-top: 4px;
    min-width: 0;
  }
  .mt-watch__why-k {
    flex: 0 0 auto;
    padding: 0 5px;
    border-radius: 3px;
    background: var(--ui-chip-bg);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
    color: var(--ui-dim);
    font-size: 10px;
    line-height: 16px;
  }
  .mt-watch__why-v {
    flex: 1;
    min-width: 0;
    color: var(--ui-dim);
    font-size: 12px;
    line-height: 1.5;
    border-radius: 4px;
    outline: none;
    overflow-wrap: anywhere;
  }
  .mt-watch__why-v:hover {
    background: var(--ui-faint);
  }
  .mt-watch__why-v:focus {
    background: var(--ui-faint);
    box-shadow: 0 0 0 1px var(--ui-line);
  }
  .mt-watch__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 3px;
    min-width: 0;
    font-size: 11px;
  }
  .mt-watch__link {
    flex: 0 0 auto;
    color: var(--ui-accent);
    text-decoration: none;
  }
  .mt-watch__link:hover {
    text-decoration: underline;
  }
  .mt-watch__url {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-dim);
    border-radius: 4px;
    outline: none;
  }
  .mt {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  /* .mt-tip 已上移到 tokens.css（ReadyRings 里也有一句） */

  /* 今天：生活层那一行。轻，不抢总览的戏 */
  .mt-today {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: baseline;
    padding: 8px 12px;
    font-size: var(--ui-fs-2);
    color: var(--g-text-mute);
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-m);
  }
  .mt-today__k {
    font-weight: 600;
    color: var(--g-text);
  }
  .mt-today__v {
    color: var(--g-text);
    font-variant-numeric: tabular-nums;
  }
  .mt-today__q {
    color: var(--g-text-mute);
  }
  /* .mt-dim 已上移到 tokens.css（子组件内部也在用） */

  /* ---------- 布局 ---------- */
  .mt-modules {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    align-items: start;
  }
  /* 右列不再留空网格：03 未完之事跨两行撑满，清单区随卡片伸缩、内部滚动。
     左列放 02 离「能看」还差多少 / 04 还在空白的人（与设计稿 v2 同构） */
  .mt-modules > .mt-card.mt-loops {
    grid-row: span 2;
    align-self: stretch;
    display: flex;
    flex-direction: column;
    min-height: 0;
    max-height: none;
    overflow: hidden;
    /* 关键：不拿 19 条清单的内容高度去撑网格行，否则左列会被拉出新的空白。
       行高只由左列两张卡决定，右卡拉伸填满，清单自己在卡内滚 */
    contain: size;
  }
  .mt-modules > .mt-card.mt-loops > .mt-loops {
    display: block;
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
  }

  /* .mt-card / .mt-card__hd 已上移到 tokens.css（拆出的子组件内部也在用） */

  /* ---------- 记忆生长 ---------- */
  .mt-grow {
    display: flex;
    flex-direction: column;
  }
  .mt-grow__body {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: 18px;
  }
  .mt-grow__side {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .mt-mini {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .mt-mini > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .mt-mini b {
    font-size: 19px;
    font-weight: 600;
    font-family: Consolas, monospace;
    color: var(--ui-text);
    line-height: 1;
  }
  .mt-mini span {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-fade {
    margin-top: 2px;
    padding-top: 9px;
    border-top: 1px dashed var(--mt-line-soft);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .mt-fade__hd {
    font-size: var(--ui-fs-1);
    color: #c98b1e;
  }
  .mt-fade__row {
    display: flex;
    align-items: baseline;
    gap: 7px;
    font-size: var(--ui-fs-1);
    line-height: 1.4;
  }
  .mt-fade__row em {
    flex: 0 0 auto;
    font-style: normal;
    padding: 0 5px;
    border-radius: 3px;
    background: rgb(0 0 0 / 4%);
    color: var(--g-text-mute, var(--ui-dim-2));
    font-size: var(--ui-fs-1);
  }
  .mt-fade__row span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--g-text-sub, #31465c);
  }
  .mt-fade__row b {
    flex: 0 0 auto;
    font-weight: 400;
    font-family: Consolas, monospace;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }

  /* ---------- 分类 ---------- */
  .mt-stack {
    display: flex;
    gap: 2px;
    height: 10px;
    border-radius: var(--ui-r-s);
    overflow: hidden;
  }
  .mt-stack i {
    display: block;
    height: 100%;
  }
  .mt-kleg {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 14px;
    margin-top: 11px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-sub, #61758a);
  }
  .mt-kleg span {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .mt-kleg i {
    width: 7px;
    height: 7px;
    border-radius: 2px;
  }
  .mt-kleg b {
    font-family: Consolas, monospace;
    color: var(--ui-text);
    font-weight: 600;
  }

  /* 人（chip 区）的样式随组件进 MemoryIntel.vue */

  /* ---------- 分区层次 ---------- */
  .mt-root {
    display: flex;
    flex-direction: column;
    gap: 14px; /* 星图下方各块统一留缝，不再粘连 */
    width: 100%;
  }
  .mt-toc {
    display: flex;
    gap: 8px;
    margin: 0;
    flex-wrap: wrap;
  }
  .mt-toc button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 13px;
    font-size: var(--ui-fs-2);
    border-radius: var(--ui-r-pill);
    border: 1px solid var(--ui-line);
    background: var(--ui-card);
    color: var(--ui-text);
    cursor: pointer;
    transition: transform 0.15s ease, border-color 0.15s ease;
  }
  .mt-toc button:hover {
    border-color: rgb(120 190 255 / 55%);
    transform: translateY(-1px);
  }
  /* 星图跳转按钮：跳去顶层「星图」页签 */
  .mt-toc button.is-star {
    border-color: rgb(120 190 255 / 45%);
    color: var(--ui-accent);
  }
  .mt-toc button.is-star:hover {
    border-color: rgb(120 190 255 / 80%);
  }
  /* 日记正文列表已随消重下线：04 区块只剩摘要 + 跳转（全文在「日记」页签 DiaryPanel） */
  .mt-diary-jump {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    font-size: var(--ui-fs-2);
    color: var(--ui-dim);
  }

  .mt-diary-jump__go {
    flex: none;
    padding: 4px 12px;
    font-size: var(--ui-fs-2);
    color: inherit;
    cursor: pointer;
    background: var(--mt-chip-bg);
    border: 1px solid var(--mt-chip-line);
    border-radius: var(--ui-r-pill);
  }

  .mt-diary-jump__go:hover {
    border-color: rgb(120 190 255 / 60%);
  }

  /* .mt-no 已上移到 tokens.css（子组件内部也在用） */
  .mt-grow,
  [id^='sec-'] {
    scroll-margin-top: 12px;
  }
  .mt-card[id] {
    margin-top: 22px;
  }

  /* ---------- 图库（样式随组件进 GalleryGrid.vue） ---------- */

  /* 记忆的编辑弹窗已随大星图搬进 StarMapPage.vue —— 体检页不再有编辑入口 */

  @media (max-width: 1100px) {
    .mt-modules {
      grid-template-columns: 1fr;
    }
    .mt-modules > .mt-card.mt-loops {
      grid-row: auto;
      align-self: auto;
      contain: none;
    }
    .mt-modules > .mt-card.mt-loops > .mt-loops {
      flex: 0 1 auto;
      max-height: 262px;
    }
    .mt-grow__body {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* ---------- 未完之事清单 ---------- */
  .mt-loops {
    display: grid;
    max-height: 262px;
    overflow-y: auto;
  }
  .mt-loops__row {
    display: grid;
    /* 四列：谁 / 内容 / 完成·放弃 / 天龄。原来是三列，第四个元素被挤到下一行，
       两个按钮也被 46px 的列宽裁掉了「放弃」 */
    grid-template-columns: 76px minmax(0, 1fr) auto 46px;
    gap: 8px;
    align-items: center;
    padding: 6px 2px;
    border-bottom: 1px solid var(--ui-line, rgb(120 150 180 / 12%));
    font-size: var(--ui-fs-2);
  }
  .mt-loops__row:last-child {
    border-bottom: 0;
  }
  .mt-loops__row em {
    font-style: normal;
    color: var(--ui-dim-2, #6f8fa8);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mt-loops__row span {
    color: var(--g-text, #16212e);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mt-loops__row b {
    font-family: Consolas, monospace;
    color: var(--ui-dim-2, #6f8fa8);
    text-align: right;
    font-weight: 500;
  }

  /* ---------- 记忆流（原文 + 存续条） ---------- */
  .mt-flow__list {
    display: grid;
  }
  .mt-flow__row {
    display: grid;
    grid-template-columns: 58px 16px 1fr;
    gap: 10px;
    padding: 9px 0;
    border-bottom: 1px solid var(--ui-line, rgb(120 150 180 / 10%));
  }
  .mt-flow__tm {
    font-family: Consolas, monospace;
    font-size: 11px;
    color: var(--ui-dim-2, #6f8fa8);
    text-align: right;
    padding-top: 3px;
  }
  .mt-flow__dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    margin: 5px auto 0;
    box-shadow: 0 0 8px currentColor;
  }
  .mt-flow__head {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 8px;
  }
  .mt-flow__who {
    font-size: 11px;
    color: var(--ui-dim-2, #6f8fa8);
  }
  .mt-flow__cat {
    display: inline-block;
    font-size: 10.5px;
    padding: 1px 8px;
    border-radius: 5px;
    border: 1px solid;
    font-family: Consolas, monospace;
  }
  .mt-flow__tx {
    color: var(--g-text, #16212e);
  }
  .mt-flow__keep {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
  }
  .mt-flow__bar {
    width: 150px;
    height: 3px;
    border-radius: 2px;
    background: rgba(120 150 180 / 14%);
    overflow: hidden;
  }
  .mt-flow__bar i {
    display: block;
    height: 100%;
    border-radius: 2px;
  }
  .mt-flow__keep span {
    font-size: 10px;
    color: var(--ui-dim-2, #6f8fa8);
  }
  .mt-flow__pin {
    font-size: 10px;
    color: var(--warm-b, #ffe0b8);
    border: 1px solid rgb(255 224 184 / 35%);
    border-radius: 4px;
    padding: 0 5px;
  }
  .mt-flow__gone {
    color: #ff9f7a;
  }

  /* ---------- 日记摘句横幅 ---------- */
  .mt-diaryq {
    display: flex;
    align-items: stretch;
    margin-top: 12px;
    border: 1px solid rgb(255 224 184 / 22%);
    border-radius: 12px;
    overflow: hidden;
    background: linear-gradient(100deg, rgb(255 224 184 / 6%), rgb(255 224 184 / 1.5%) 55%, transparent);
  }
  .mt-diaryq__tag {
    flex: 0 0 118px;
    padding: 14px 18px;
    border-right: 1px solid rgb(255 224 184 / 14%);
    font-family: Consolas, monospace;
    font-size: 10.5px;
    color: var(--warm-b, #ffe0b8);
    letter-spacing: 1.5px;
    line-height: 1.9;
  }
  .mt-diaryq__tag b {
    display: block;
    font-size: 14px;
    font-family: var(--sans, sans-serif);
    font-weight: 600;
    letter-spacing: 1px;
  }
  .mt-diaryq__quote {
    flex: 1 1 auto;
    padding: 14px 20px;
    font-size: 14px;
    line-height: 1.9;
    color: rgb(240 230 216);
    font-family: 'Kaiti SC', 'STKaiti', 'KaiTi', var(--sans, sans-serif);
    letter-spacing: 0.5px;
  }
  .mt-diaryq__go {
    flex: 0 0 auto;
    align-self: center;
    margin-right: 16px;
    font-size: 11.5px;
    color: var(--warm-b, #ffe0b8);
    border: 1px solid rgb(255 224 184 / 30%);
    border-radius: 7px;
    padding: 5px 12px;
    background: transparent;
    cursor: pointer;
  }
  .mt-diaryq__go:hover {
    background: rgb(255 224 184 / 8%);
  }

  /* ---------- 空白名单 ---------- */
  .mt-blanks {
    padding: 10px 16px 14px;
  }
  .mt-blanks__cloud {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .mt-blanks__cloud span {
    font-size: 11.5px;
    color: var(--ui-dim-2, #6f8fa8);
    border: 1px dashed var(--ui-line2, rgb(169 207 230 / 26%));
    border-radius: 99px;
    padding: 2px 10px;
  }
  .mt-blanks__more {
    border-style: solid !important;
    color: var(--ui-accent, #7fd2ff) !important;
  }
  .mt-blanks__note {
    font-size: 11px;
    color: var(--ui-dim-2, #6f8fa8);
    margin-top: 8px;
    line-height: 1.7;
  }
  .mt-blanks__note b {
    color: var(--ui-accent, #7fd2ff);
    font-weight: 500;
  }

  /* ---------- 未完之事操作 ---------- */
  .mt-loops__row .mt-loops__act {
    display: flex;
    gap: 5px;
    overflow: visible;
    white-space: nowrap;
  }
  .mt-loops__act button {
    font-size: 10.5px;
    padding: 2px 8px;
    border-radius: 5px;
    cursor: pointer;
    border: 1px solid var(--ui-line2, rgb(169 207 230 / 26%));
    background: transparent;
    color: var(--ui-dim-2, #6f8fa8);
  }
  .mt-loops__act button:hover {
    color: var(--g-text, #16212e);
    border-color: var(--ui-accent, #7fd2ff);
  }
</style>
