<!--
  实时数据流 —— 星图下方的「数据滚动」面板。

  设计目标：让记忆域「活着」。底层 10s 轮询已存在（MemoryTab.tick → pull），
  这里只负责把轮询到的 health / graph / diary 合成一条持续向上滚动的流，
  用可见的运动传达「实时」——而不是等数字自己变。

  - 列表首尾相接做无缝循环滚动；hover / 系统 reduced-motion 时暂停（门禁确定性需要）
  - 数据来自 props（已在轮询中刷新），不引入新请求，零后端风险
  - 真实环境轮询到新条目时，feed 会自然换上新内容；沙箱/基线环境则循环展示当前快照
-->
<template>
  <section class="lf" :class="{ 'is-paused': paused }">
    <header class="lf__hd">
      <b><i class="lf-no">05</i>实时数据流</b>
      <span class="lf-live"><i class="lf-dot" />实时</span>
      <span class="lf-sub">每 10s 刷新 · 持续滚动</span>
    </header>

    <div class="lf-view" @mouseenter="paused = true" @mouseleave="paused = false">
      <div v-if="items.length" class="lf-track">
        <div v-for="it in loopItems" :key="it.key" class="lf-row" :style="{ borderLeftColor: it.color }">
          <span class="lf-dotc" :style="{ background: it.color }" />
          <span class="lf-kind">{{ it.kind }}</span>
          <span class="lf-text">{{ it.text }}</span>
        </div>
      </div>
      <div v-else class="lf-empty">还没有可流动的记忆数据</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

const props = defineProps<{
  health?: any;
  graph?: any;
  diary?: any;
}>();

const paused = ref(false);

const CAT: Record<string, string> = {
  人: '#6b9ec4',
  事件: '#ffbb70',
  突发: '#e24b4a',
  回话: '#57c2b4',
  其他: '#8fa3bf',
  未完的事: '#e0a24f',
  旅行: '#5dc9b0',
  场景: '#9680ff',
  服务: '#7f77dd',
};
function catColor(k: string) {
  return CAT[k] || '#8fa3bf';
}

const items = computed(() => {
  const out: { key: string; kind: string; text: string; color: string }[] = [];
  const d = props.diary;
  if (d?.days?.length) {
    d.days.slice(0, 3).forEach((day: any) =>
      out.push({ key: 'd-' + day.day, kind: '日记', text: `写了日记 · ${day.label}`, color: '#9680ff' }),
    );
  }
  const kinds = props.health?.kinds ?? [];
  kinds.slice(0, 6).forEach((x: any) =>
    out.push({ key: 'k-' + x.k, kind: x.k, text: `记了 ${x.n} 条「${x.k}」`, color: catColor(x.k) }),
  );
  const fading = props.health?.fading ?? [];
  fading.slice(0, 4).forEach((x: any) =>
    out.push({ key: 'f-' + x.v, kind: '沉底', text: `快沉底：${x.k} · ${x.days}天没提`, color: '#e0a24f' }),
  );
  const nodes = (props.graph?.nodes ?? []).filter((n: any) => n.category === 0 && n.raw);
  nodes.slice(0, 4).forEach((n: any) =>
    out.push({
      key: 'a-' + n.id,
      kind: '好感',
      text: `${String(n.name).replace(/^群·/, '')} 好感 ${Number(n.raw?.affinity) || 0}`,
      color: '#57c2b4',
    }),
  );
  return out;
});

// 首尾相接：复制一份，translateY -50% 无缝循环
const loopItems = computed(() => (items.value.length ? [...items.value, ...items.value] : []));
</script>

<style scoped>
.lf {
  background: #0f1e2c;
  border: 1px solid #1c2f3f;
  border-radius: var(--ui-r-m);
  padding: 13px 16px 14px;
  overflow: hidden;
}
.lf__hd {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.lf__hd b {
  font-size: var(--ui-fs-3);
  font-weight: 600;
  color: #dbeaf7;
}
.lf-no {
  font-style: normal;
  font-size: var(--ui-fs-1);
  color: #6f9ab8;
  background: #16273a;
  border: 1px solid #1c2f3f;
  border-radius: var(--ui-r-s);
  padding: 1px 6px;
  margin-right: 2px;
}
.lf-live {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--ui-fs-1);
  color: #57c2b4;
  border: 1px solid #1c3a36;
  border-radius: var(--ui-r-pill);
  padding: 2px 8px;
}
.lf-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #57c2b4;
  animation: lf-pulse 1.8s ease-in-out infinite;
}
@keyframes lf-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.7); }
}
.lf-sub {
  margin-left: auto;
  font-size: var(--ui-fs-1);
  color: var(--ui-dim);
}
.lf-view {
  height: 190px;
  overflow: hidden;
  position: relative;
  -webkit-mask-image: linear-gradient(180deg, transparent, #000 12%, #000 88%, transparent);
  mask-image: linear-gradient(180deg, transparent, #000 12%, #000 88%, transparent);
}
.lf-track {
  display: flex;
  flex-direction: column;
  gap: 7px;
  animation: lf-scroll 22s linear infinite;
}
.lf.is-paused .lf-track { animation-play-state: paused; }
@keyframes lf-scroll {
  from { transform: translateY(0); }
  to { transform: translateY(-50%); }
}
.lf-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 10px;
  border-radius: var(--ui-r-s);
  background: #12222f;
  border-left: 3px solid #6b9ec4;
}
.lf-dotc {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}
.lf-kind {
  font-size: var(--ui-fs-1);
  color: #9fb3c8;
  flex: none;
  width: 38px;
}
.lf-text {
  font-size: 12.5px;
  color: #d7e5f2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lf-empty {
  height: 100%;
  display: grid;
  place-items: center;
  font-size: var(--ui-fs-2);
  color: var(--ui-dim);
}
@media (prefers-reduced-motion: reduce) {
  .lf-track { animation: none; }
  .lf-dot { animation: none; }
}
</style>
