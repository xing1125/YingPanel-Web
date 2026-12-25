<!--
  「离能看还差多少」（阶段 1）：三个环形进度 + 一句现实评估。
  环用 stroke-dasharray/dashoffset 画，周长只跟 RING_R 有关，跟容器无关。
-->
<template>
  <section class="mt-card">
    <div class="mt-card__hd"><b>离「能看」还差多少</b><span>三项都够才值得做星座视图</span></div>
    <div class="mt-rings">
      <div v-for="r in rings" :key="r.label" class="mt-ring">
        <svg viewBox="0 0 74 74">
          <circle cx="37" cy="37" :r="RING_R" fill="none" stroke="rgb(0 0 0 / 7%)" stroke-width="6" />
          <circle
            cx="37" cy="37" :r="RING_R" fill="none" :stroke="r.color" stroke-width="6"
            stroke-linecap="round" :stroke-dasharray="r.dash" :stroke-dashoffset="r.offset"
            transform="rotate(-90 37 37)"
          />
          <text x="37" y="41" text-anchor="middle" class="mt-ring__v">{{ r.now }}</text>
        </svg>
        <div class="mt-ring__l">{{ r.label }}<b>{{ r.now }} / {{ r.target }}</b></div>
      </div>
    </div>
    <p class="mt-tip">
      事实这一项按当前速度 <b>{{ toTargetDays }} 天</b>能到；天数靠等；<b>关联事实</b>加图层也涨不了——那要有「事件→事件」的边。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  health: any;
  toTargetDays: number;
}>();

const RING_R = 30;

const rings = computed(() => {
  const t = props.health?.threshold;
  if (!t) return [];
  const C2 = 2 * Math.PI * RING_R;
  const one = (label: string, now: number, target: number, color: string) => {
    const pct = Math.min(100, Math.round((now / target) * 100));
    return { label, now, target, color, dash: C2.toFixed(1), offset: (C2 * (1 - pct / 100)).toFixed(1) };
  };
  return [
    one('事实条数', t.facts.now, t.facts.target, '#3f8ef7'),
    one('运行天数', t.days.now, t.days.target, '#3fa67a'),
    one('关联事实', t.linked.now, t.linked.target, '#d9a13a'),
  ];
});
</script>

<style scoped>
  /* ---------- 环 ---------- */
  .mt-rings {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  .mt-ring {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .mt-ring svg {
    width: 74px;
    height: 74px;
  }
  .mt-ring__v {
    font-size: var(--ui-fs-2);
    font-family: Consolas, monospace;
    fill: var(--g-text, #16212e);
  }
  .mt-ring__l {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
    text-align: center;
    line-height: 1.4;
  }
  .mt-ring__l b {
    display: block;
    font-size: var(--ui-fs-2);
    font-weight: 600;
    font-family: Consolas, monospace;
    color: var(--g-text-sub, #3f5a75);
  }
</style>
