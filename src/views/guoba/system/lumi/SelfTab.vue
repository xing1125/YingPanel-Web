<!--
  她（页签）。四块真实状态，数据来自 /admin/lumi/self + /memory（关系温度）：
    心境 mood      —— valence(-1..1) + cause + at → 半环仪表
    习惯 habits    —— 学到的口癖，命中次数按最大值归一化的条形
    自省 reflection—— 7 天周期环 + 最近 insights
    关系温度       —— 星图亲和度四档分布（冷淡/熟识/亲近/挚友）
  组件自己拉数据（只读），不让父级多背状态。
-->
<template>
  <section class="g-card self">
    <div class="gm-panel__head">
      <div class="gm-panel__title">
        <i><Icon :icon="gm('heart')" :size="13" /></i>
        她的状态
        <span class="gm-panel__extra" style="margin-left: 8px">心境 · 习惯 · 自省 · 关系温度</span>
      </div>
      <span class="gm-panel__extra">{{ loading ? '读取中…' : loadedHint }}</span>
      <button v-if="selfError" type="button" class="lm-retry" @click="load">重试</button>
    </div>

    <!-- 心境：半环仪表 -->
    <div class="self__mood">
      <svg viewBox="0 0 200 112" class="self__gauge">
        <path d="M18 100 A 82 82 0 0 1 182 100" fill="none" stroke="#1c2f3f" stroke-width="14" stroke-linecap="round" />
        <path d="M18 100 A 82 82 0 0 1 182 100" fill="none" :stroke="moodColor" stroke-width="14"
              stroke-linecap="round" :stroke-dasharray="moodArc" />
        <circle :cx="needle.x" :cy="needle.y" r="7" :fill="moodColor" />
        <text x="24" y="96" class="self__gauge-lb">低落 -1</text>
        <text x="176" y="96" text-anchor="end" class="self__gauge-lb">+1 开心</text>
      </svg>
      <div class="self__mood-v">
        <b>{{ moodText }}</b>
        <span>因为 {{ causeText }}</span>
        <em>{{ mood.at ? fmtTime(mood.at) : '—' }}</em>
      </div>
      <div class="self__mood-meta">
        <div class="self__mood-num">
          <b>{{ moodVal >= 0 ? '+' : '' }}{{ moodVal.toFixed(2) }}</b>
          <span>valence</span>
        </div>
        <div class="self__mood-tip">心境由互动实时更新：被夸/被逗会升，被怼/被晾会降，随时间缓慢回中。</div>
      </div>
    </div>

    <!-- 口癖 + 关系温度 -->
    <div class="self__cols">
      <div class="self__sec">
        <div class="self__sec-hd">习惯 <span>她学到的口癖 · 按命中次数（满格 = 当前最多）</span></div>
        <ul v-if="habitRows.length" class="self__habits">
          <li v-for="h in habitRows" :key="h.key">
            <b :title="h.key">{{ h.key }}</b>
            <div class="g-bar"><div class="g-bar__inner" :class="{ 'is-top': h.top }" :style="{ width: h.pct + '%' }" /></div>
            <span>{{ h.hits }} 次</span>
          </li>
        </ul>
        <p v-else class="self__empty">还没学到什么口癖。</p>
      </div>

      <div class="self__sec">
        <div class="self__sec-hd">关系温度 <span>她对每个人的好感分布（四档）</span></div>
        <div v-if="tempRows.length" class="self__temp">
          <div v-for="t in tempRows" :key="t.label" class="self__temp__row">
            <span>{{ t.label }}</span>
            <div class="g-bar"><div class="g-bar__inner" :class="t.cls" :style="{ width: t.pct + '%' }" /></div>
            <em>{{ t.n }} 人</em>
          </div>
          <p class="self__temp__note">冷淡 &lt;0 · 熟识 0-10 · 亲近 10-25 · 挚友 &gt;25（好感分）</p>
        </div>
        <p v-else class="self__empty">还没有好感数据。</p>
      </div>
    </div>

    <!-- 自省：周期环 + insights -->
    <div class="self__sec self__refl">
      <div class="self__ring" :title="`自省周期 7 天，上次：${reflection.day || '—'}`">
        <svg viewBox="0 0 84 84">
          <circle cx="42" cy="42" r="34" fill="none" stroke="#1c2f3f" stroke-width="8" />
          <circle cx="42" cy="42" r="34" fill="none" :stroke="reflColor" stroke-width="8"
                  stroke-linecap="round" :stroke-dasharray="reflArc"
                  transform="rotate(-90 42 42)" />
          <text x="42" y="40" text-anchor="middle" class="self__ring-num">{{ reflAge }}</text>
          <text x="42" y="54" text-anchor="middle" class="self__ring-lb">天前</text>
        </svg>
      </div>
      <div class="self__refl-body">
        <div class="self__sec-hd">最近自省 <span>{{ reflection.day || '—' }} · 周期 7 天，素材不够会顺延</span></div>
        <blockquote v-for="(t, i) in reflection.insights" :key="i" class="self__quote">{{ t }}</blockquote>
        <p v-if="!reflection.insights.length" class="self__empty">还没有自省记录。</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Icon } from '/@/components/Icon';
import { lumiApi } from './api';

const props = defineProps<{ gm: (k: string) => string }>();

const data = ref<any>(null);
const graph = ref<any>(null);
const loading = ref(true);
const selfError = ref('');

async function load() {
  loading.value = true;
  try {
    data.value = await lumiApi.self();
    selfError.value = '';
  } catch {
    data.value = null;
    selfError.value = '「她」的状态读取失败';
  } finally {
    loading.value = false;
  }
  try {
    const m: any = await lumiApi.memory();
    graph.value = m?.graph ?? null;
  } catch { /* 关系温度缺就缺，不挡主数据 */ }
}

onMounted(load);

const mood = computed(() => data.value?.mood ?? { valence: 0, cause: '', at: 0 });
const reflection = computed(() => data.value?.reflection ?? { last: 0, day: '', insights: [] });

const loadedHint = computed(() => (data.value ? '她此刻的样子' : '没读到数据'));

/* ---------- 心境仪表 ---------- */
const moodVal = computed(() => Math.max(-1, Math.min(1, Number(mood.value.valence || 0))));
const moodColor = computed(() => (moodVal.value >= 0 ? '#ffbb70' : '#9680ff'));
const moodArc = computed(() => {
  const L = Math.PI * 82;
  const half = L / 2;
  const v = moodVal.value;
  if (v >= 0) return `${half} ${L - half - half * v}`;
  return `${half + half * -v} ${L - half - half * -v}`;
});
const needle = computed(() => {
  const ang = Math.PI * (1 - (moodVal.value + 1) / 2);
  return { x: 100 + 82 * Math.cos(ang), y: 100 - 82 * Math.sin(ang) };
});

const moodText = computed(() => {
  const v = moodVal.value;
  if (v > 0.3) return '心情不错';
  if (v < -0.3) return '有点低落';
  return '还算平稳';
});

const CAUSE: Record<string, string> = {
  fun: '被逗乐了', praised: '被夸了', insult: '被怼了',
  harass: '被烦到了', ignored: '被晾着', woken: '被叫醒',
};
const causeText = computed(() => CAUSE[mood.value.cause] || '没什么特别的事');

const fmtTime = (ts: number) => {
  const d = Date.now() - Number(ts);
  if (d < 3600_000) return `${Math.max(1, Math.floor(d / 60000))} 分钟前`;
  if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`;
  return `${Math.floor(d / 86400_000)} 天前`;
};

/* ---------- 口癖：按最大命中归一（原来是写死 20 封顶，学得多的全满格） ---------- */
const habitRows = computed(() => {
  const list = (data.value?.habits ?? []).slice().sort((a: any, b: any) => (Number(b.hits) || 0) - (Number(a.hits) || 0));
  const max = Math.max(1, ...list.map((h: any) => Number(h.hits) || 0));
  return list
    .map((h: any, i: number) => ({
      ...h,
      hits: Number(h.hits) || 0,
      pct: Math.max(5, Math.round(((Number(h.hits) || 0) / max) * 100)),
      top: i === 0,
    }));
});

/* ---------- 关系温度四档分布 ---------- */
const tempRows = computed(() => {
  const people = (graph.value?.nodes ?? []).filter((n: any) => n.category === 0 && n.raw);
  const buckets = [
    { label: '冷淡', cls: 'is-cold', n: 0 },
    { label: '熟识', cls: 'is-warm', n: 0 },
    { label: '亲近', cls: 'is-near', n: 0 },
    { label: '挚友', cls: 'is-dear', n: 0 },
  ];
  for (const p of people) {
    const s = Number(p.raw.affinity) || 0;
    if (s < 0) buckets[0].n++;
    else if (s < 10) buckets[1].n++;
    else if (s < 25) buckets[2].n++;
    else buckets[3].n++;
  }
  const max = Math.max(1, ...buckets.map((b) => b.n));
  return buckets.map((b) => ({ ...b, pct: Math.max(3, Math.round((b.n / max) * 100)) }));
});

/* ---------- 自省周期环：上次自省距今 / 7 天 ---------- */
const reflAge = computed(() => {
  const last = Number(reflection.value.last) || 0;
  if (!last) return '—';
  return String(Math.floor((Date.now() - last) / 86400_000));
});
const reflColor = computed(() => (reflAge.value === '—' ? '#4a6478' : Number(reflAge.value) >= 7 ? '#e0a24f' : '#57c2b4'));
const reflArc = computed(() => {
  const age = reflAge.value === '—' ? 0 : Math.min(7, Number(reflAge.value));
  const C = 2 * Math.PI * 34;
  return `${(age / 7) * C} ${C}`;
});
</script>

<style lang="less" scoped>
  .self { display: flex; flex-direction: column; gap: 18px; }

  .self__mood {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr) minmax(0, 240px);
    align-items: center;
    gap: 18px;
  }
  .self__gauge { width: 100%; max-width: 220px; }
  .self__gauge-lb { font-size: 9px; fill: var(--ui-dim-2); }
  .self__mood-v {
    b { display: block; font-size: 20px; font-weight: 700; color: var(--g-text); }
    span { font-size: 11.5px; color: var(--g-text-mute); }
    em { display: block; margin-top: 4px; font-style: normal; font-size: var(--ui-fs-1); color: var(--g-text-mute); }
  }
  .self__mood-meta { display: flex; flex-direction: column; gap: 8px; }
  .self__mood-num {
    b { font-size: var(--ui-fs-5); color: var(--g-text); font-family: Consolas, monospace; }
    span { margin-left: 6px; font-size: var(--ui-fs-1); color: var(--g-text-mute); }
  }
  .self__mood-tip { font-size: var(--ui-fs-1); line-height: 1.7; color: var(--g-text-mute); }

  .self__cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;
  }

  .self__sec-hd {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 10px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--g-text);
    span { font-size: var(--ui-fs-1); font-weight: 400; color: var(--g-text-mute); }
  }
  .self__habits {
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin: 0;
    padding: 0;
    list-style: none;
    li {
      display: grid;
      grid-template-columns: 140px minmax(0, 1fr) 56px;
      align-items: center;
      gap: 12px;
      font-size: var(--ui-fs-2);
    }
    b { font-weight: 500; color: var(--g-text-sub); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    span { text-align: right; font-family: Consolas, monospace; font-size: var(--ui-fs-1); color: var(--g-text-mute); }
    .is-top { background: #6fb3e0; }
  }

  .self__temp {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .self__temp__row {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 10px;
    font-size: var(--ui-fs-2);
    span { color: var(--g-text-sub); }
    em { font-style: normal; text-align: right; font-family: Consolas, monospace; font-size: var(--ui-fs-1); color: var(--g-text-mute); }
    .is-cold { background: #5a6f80; }
    .is-warm { background: #6b9ec4; }
    .is-near { background: #57c2b4; }
    .is-dear { background: #e0a24f; }
  }
  .self__temp__note { margin: 4px 0 0; font-size: var(--ui-fs-1); color: var(--g-text-mute); }

  .self__refl {
    display: flex;
    gap: 18px;
    align-items: flex-start;
  }
  .self__ring { flex: 0 0 84px; }
  .self__ring svg { width: 84px; }
  .self__ring-num { font-size: 18px; font-weight: 700; fill: var(--g-text); }
  .self__ring-lb { font-size: 9px; fill: var(--ui-dim-2); }
  .self__refl-body { flex: 1; min-width: 0; }

  .self__quote {
    margin: 0 0 8px;
    padding: 10px 14px;
    border-left: 3px solid var(--mt-accent, #6fb3e0);
    border-radius: var(--ui-r-s);
    background: rgb(120 190 255 / 4%);
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--g-text-sub);
  }
  .self__empty { margin: 0; font-size: var(--ui-fs-2); color: var(--g-text-mute); }

  @media (max-width: 900px) {
    .self__mood { grid-template-columns: 1fr; }
    .self__cols { grid-template-columns: 1fr; }
  }
</style>
