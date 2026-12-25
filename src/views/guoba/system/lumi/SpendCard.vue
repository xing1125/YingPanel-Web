<!--
  用量与主动性（阶段 1）。左：近 7 天 token 柱；右：模型占比 + 主动开口计数。
  这里的格式化函数只服务这一块（token 缩写、相对时间、丢骰原因翻译），
  所以跟着组件走，不往公共 utils 里塞。
-->
<template>
  <section class="mt-card">
    <div class="mt-card__hd">
      <b>用量与主动性</b>
      <span>近 7 天 · 预算 {{ fmtTokens(spend.today.limit) }}</span>
    </div>

    <div class="mt-spend">
      <div class="mt-bars">
        <div class="mt-bars__cols">
          <div v-for="(d, i) in spend.days" :key="d.day" class="mt-bars__col"
               :class="{ 'is-today': i === spend.days.length - 1 }"
               :title="`${d.day} · ${fmtTokens(d.tokens)} tokens · ${d.calls} 次调用`">
            <i :style="{ height: barH(d.tokens) }" />
          </div>
        </div>
        <div class="mt-bars__axis">
          <span v-for="(d, i) in spend.days" :key="d.day" :class="{ 'is-today': i === spend.days.length - 1 }">
            {{ shortDay(d.day) }}
          </span>
        </div>
        <div class="mt-bars__foot">
          <span>今日 <b>{{ fmtTokens(spend.today.tokens) }}</b></span>
          <span><b>{{ spend.today.calls }}</b> 次调用</span>
          <span>预算 <b>{{ Math.round(spend.today.ratio * 100) }}%</b></span>
        </div>
      </div>

      <div class="mt-spend__side">
        <div class="mt-models">
          <div v-for="m in spend.models" :key="m.model" class="mt-model">
            <span :title="m.model">{{ m.model }}</span>
            <div class="mt-bar"><i :style="{ width: m.pct + '%', background: modelColor(m.model) }" /></div>
            <b>{{ m.pct }}%</b>
          </div>
        </div>

        <div class="mt-pro">
          <div class="mt-pro__hd">
            <span>主动开口</span>
            <b>{{ spend.proactive.sent }}<em>/{{ spend.proactive.dailyMax }}</em></b>
          </div>
          <div class="mt-pro__row">
            <span>上次开口</span>
            <b>{{ spend.proactive.lastAt ? relTime(spend.proactive.lastAt) : '还没开过口' }}</b>
          </div>
          <div v-if="spend.proactive.roll" class="mt-pro__row">
            <span>最近一次骰子</span>
            <b :class="spend.proactive.roll.hit ? 'is-ok' : 'is-mute'">
              {{ spend.proactive.roll.hit ? '命中，开了口' : '没中 · ' + dropLabel(spend.proactive.roll.drop) }}
            </b>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  spend: any;
}>();

/* 图表/SVG 里不能用 CSS 变量（presentation attribute 不解析 var()），写死 hex */
const MODEL_COLORS = ['#3f8ef7', '#3fa67a', '#d9a13a', '#c4708f'];

const barMax = computed(() => Math.max(1, ...(props.spend.days ?? []).map((d: any) => d.tokens)));
const barH = (n: number) => `${Math.max(2, Math.round((n / barMax.value) * 100))}%`;

const fmtTokens = (n: number) => {
  const v = Number(n) || 0;
  if (v >= 10000) return `${(v / 1000).toFixed(1)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(2)}k`;
  return String(v);
};

const modelColor = (m: string) => {
  const i = (props.spend.models ?? []).findIndex((x: any) => x.model === m);
  return MODEL_COLORS[(i < 0 ? 0 : i) % MODEL_COLORS.length];
};

const relTime = (ts: number) => {
  const d = Date.now() - (Number(ts) || 0);
  if (d < 60000) return '刚刚';
  if (d < 3600000) return `${Math.floor(d / 60000)} 分钟前`;
  if (d < 86400000) return `${Math.floor(d / 3600000)} 小时前`;
  return `${Math.floor(d / 86400000)} 天前`;
};

/** 主动开口没中时，把内部原因翻成人话——不然没人看得懂 no-group-context */
const dropLabel = (k: string) => {
  // 这些是 proactive.js 里真实会写进 lastRoll.drop 的值，一个都不能漏
  const map: Record<string, string> = {
    'no-group-context': '群里没人接话',
    'fabricated-action': '编了自己的行动，被拦下',
    'dice-miss': '骰子没中',
    'no-candidate': '没有合适的人（都在冷却或没回）',
    'llm-failed': '生成失败',
    quiet: '太安静',
    window: '不在时间窗',
    budget: '预算不够',
    interval: '刚说过不久',
    'daily-max': '今天说够了',
  };
  return map[k] || k || '未命中';
};

const shortDay = (d: string) => String(d ?? '').slice(5);
</script>

<style scoped>
  /* ---------- 用量与主动性 ---------- */
  .mt-spend {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 20px;
  }
  .mt-bars {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .mt-bars__cols {
    display: flex;
    align-items: flex-end;
    gap: 6px;
    height: 96px;
    padding-top: 6px;
    border-bottom: 1px solid var(--mt-line-soft);
  }
  .mt-bars__col {
    flex: 1;
    display: flex;
    align-items: flex-end;
    height: 100%;
  }
  .mt-bars__col i {
    display: block;
    width: 100%;
    max-width: 34px;
    margin: 0 auto;
    border-radius: 3px 3px 0 0;
    background: var(--ui-accent-soft);
    transition: height 0.3s;
  }
  .mt-bars__col.is-today i {
    background: var(--ui-accent);
  }
  .mt-bars__axis {
    display: flex;
    gap: 6px;
    font-size: var(--ui-fs-1);
    font-family: Consolas, monospace;
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-bars__axis span {
    flex: 1;
    text-align: center;
  }
  .mt-bars__axis .is-today {
    color: var(--ui-accent);
  }
  .mt-bars__foot {
    display: flex;
    gap: 16px;
    margin-top: 2px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-bars__foot b {
    font-family: Consolas, monospace;
    color: var(--ui-text);
    font-weight: 600;
  }
  .mt-spend__side {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .mt-models {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .mt-model {
    display: grid;
    grid-template-columns: 132px 1fr 40px;
    align-items: center;
    gap: 8px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-sub, #4b5563);
  }
  .mt-model > span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-family: Consolas, monospace;
    font-size: var(--ui-fs-1);
  }
  .mt-model b {
    text-align: right;
    font-family: Consolas, monospace;
    font-weight: 400;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-pro {
    padding-top: 10px;
    border-top: 1px dashed var(--mt-line-soft);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .mt-pro__hd {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-pro__hd b {
    font-size: 17px;
    font-family: Consolas, monospace;
    color: var(--ui-text);
    line-height: 1;
  }
  .mt-pro__hd b em {
    font-size: var(--ui-fs-1);
    font-style: normal;
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-pro__row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-pro__row b {
    font-weight: 400;
    color: var(--g-text-sub, #31465c);
  }
  .mt-pro__row b.is-ok {
    color: #3fa67a;
  }
  .mt-pro__row b.is-mute {
    color: #c98b1e;
  }
</style>
