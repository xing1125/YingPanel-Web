<!--
  记忆生长曲线（阶段 1 第二刀）。
  边界很干净：只接一个 growth 数组（{ day, ts, total, added }），其余全是派生量。
  坐标是固定 viewBox（560×150）+ preserveAspectRatio="none"，跟容器宽度解耦——
  所以这里不需要任何 DOM 测量，纯函数式渲染，截图可复现。
-->
<template>
  <div class="mt-chart">
    <svg v-if="growth.length > 1" :key="drawKey" viewBox="0 0 560 150" preserveAspectRatio="none">
      <defs>
        <linearGradient id="mt-fill" x1="0" y1="0" x2="0" y2="1">
          <!-- var() 只在 style 属性里生效，SVG presentation attribute 不解析 -->
          <stop offset="0%" style="stop-color: var(--ui-accent)" stop-opacity=".28" />
          <stop offset="100%" style="stop-color: var(--ui-accent)" stop-opacity=".02" />
        </linearGradient>
      </defs>
      <line v-for="g in grid" :key="g.y" :x1="0" :y1="g.y" :x2="560" :y2="g.y"
            stroke="rgb(0 0 0 / 6%)" stroke-width="1" />
      <path :d="area" class="mt-chart__area" fill="url(#mt-fill)" />
      <path :d="line" class="mt-chart__line" pathLength="1" fill="none" style="stroke: var(--ui-accent)" stroke-width="1.8" />
      <circle v-for="(p, i) in pts" :key="i" :cx="p.x" :cy="p.y" r="2.6" class="mt-chart__pt"
              fill="#fff" style="stroke: var(--ui-accent)" stroke-width="1.6" />
    </svg>
    <div v-else class="mt-dim mt-chart__empty">至少要有两天的数据才画得出来</div>
    <div v-if="growth.length > 1" class="mt-chart__axis">
      <span>{{ shortDay(growth[0].day) }}</span>
      <span>{{ shortDay(growth[growth.length - 1].day) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  growth: any[];
}>();

const CHART_W = 560;
const CHART_H = 150;

const pts = computed(() => {
  const g = props.growth ?? [];
  if (g.length < 2) return [];
  const max = Math.max(1, ...g.map((p: any) => p.total));
  return g.map((p: any, i: number) => ({
    x: (i / (g.length - 1)) * CHART_W,
    y: CHART_H - (p.total / max) * (CHART_H - 12) - 4,
  }));
});

const line = computed(() =>
  pts.value.map((p: any, i: number) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
);

const area = computed(() => (pts.value.length ? `${line.value} L${CHART_W},${CHART_H} L0,${CHART_H} Z` : ''));

const grid = computed(() => [0.25, 0.5, 0.75].map((r) => ({ y: CHART_H * r })));

// 与 MemoryTab 里的同名函数保持一致（阶段 2 收进公共 utils）
const shortDay = (d: string) => String(d ?? '').slice(5);

// 数据指纹：变了就重挂 SVG，画线动画随之重播（实时刷新时曲线会重新"画一遍"）
const drawKey = computed(() => (props.growth ?? []).map((p: any) => `${p.day}:${p.total}`).join('|'));
</script>

<style scoped>
  .mt-chart {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
  }
  .mt-chart svg {
    display: block;
    width: 100%;
    height: 150px;
    overflow: visible;
  }
  .mt-chart__empty {
    height: 150px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11.5px;
  }
  .mt-chart__axis {
    display: flex;
    justify-content: space-between;
    margin-top: 4px;
    font-size: var(--ui-fs-1);
    font-family: Consolas, monospace;
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  /* 画线动效：pathLength=1 归一，dashoffset 1→0 画出折线；面积与圆点随后淡入 */
  .mt-chart__line {
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: mt-chart-draw 1.1s ease-out forwards;
  }
  .mt-chart__area {
    opacity: 0;
    animation: mt-chart-fade 0.7s ease 0.55s forwards;
  }
  .mt-chart__pt {
    opacity: 0;
    animation: mt-chart-fade 0.4s ease 0.75s forwards;
  }
  @keyframes mt-chart-draw { to { stroke-dashoffset: 0; } }
  @keyframes mt-chart-fade { to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .mt-chart__line, .mt-chart__area, .mt-chart__pt {
      animation: none;
      stroke-dashoffset: 0;
      opacity: 1;
    }
  }
</style>
