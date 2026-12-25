<!--
  记忆体检总览（阶段 1）。四宫格 KPI + 旧结构提示 + 到目标的距离。
  星尘是固定种子的伪随机，一次性生成——别改成 Math.random，每帧都会跳。
-->
<template>
  <section class="mt-hero">
    <svg class="mt-hero__stars" viewBox="0 0 1440 200" preserveAspectRatio="none">
      <circle v-for="(s, i) in stars" :key="i" :cx="s.x" :cy="s.y" :r="s.r" fill="#cfe6ff" :opacity="s.o" />
    </svg>
    <div class="mt-hero__in">
      <div>
        <div class="mt-kick">记忆体检 · 数据来自 profile.json</div>
        <div class="mt-figs">
          <div v-for="f in figures" :key="f.label" class="mt-fig">
            <b>{{ f.value }}<em v-if="f.unit">{{ f.unit }}</em></b>
            <span>{{ f.label }}</span>
          </div>
        </div>
      </div>
      <p v-if="health.legacy?.keys" class="mt-legacy">
        还有 {{ health.legacy.keys }} 个档案是旧结构（按群分），
        其中 {{ health.legacy.merged }} 张卡可以并进同一个人 —— 跑
        <code>node tools/migrate-person.mjs</code> 合并。
      </p>
      <p class="mt-hero__note">
        {{ health.peers.empty }} 个人在她眼里还是空白；<br />
        按现在速度约 <b>{{ toTargetDays }} 天</b>到 {{ health.threshold.facts.target }} 条事实，<br />
        但「同一人的关联事实」还是 <b>{{ health.threshold.linked.now }}</b>。
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  health: any;
  toTargetDays: number;
}>();

/** 星尘：一次性生成，别用随机数让每次渲染都跳 */
const stars = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 120 }, () => ({
    x: Math.round(rnd() * 1440),
    y: Math.round(rnd() * 200),
    r: (rnd() * 1.3 + 0.3).toFixed(1),
    o: (rnd() * 0.35 + 0.06).toFixed(2),
  }));
})();

const figures = computed(() => {
  const h = props.health;
  if (!h) return [];
  // 这四张卡的标签必须自带单位与口径——「条消息换一条」「天 · 每天 14 条」这种写法没人看得懂
  return [
    { label: `有记忆的人 · ${h.peers.withMemory} / ${h.peers.total}`, value: h.peers.pct, unit: '%' },
    { label: `事实总量 · 人均 ${h.facts.avgPerPeer} 条`, value: h.facts.total, unit: '条' },
    { label: `采集密度 · 每 ${h.messages.perFact} 条消息记 1 条`, value: h.messages.perFact, unit: '条' },
    { label: `记忆龄 ${h.days} 天 · 日均 ${h.perDay} 条消息`, value: h.days, unit: '天' },
    { label: `可回查原话 · ${h.evidence?.raw?.messages ?? 0} 条`, value: h.evidence?.raw?.sessions ?? 0, unit: '会话' },
    { label: `抽取空转 · ${h.evidence?.extract?.empty ?? 0}/${h.evidence?.extract?.logTotal ?? 0} 轮`, value: h.evidence?.extract?.emptyRate ?? 0, unit: '%' },
    { label: `事实出处 · ${h.evidence?.source?.withSource ?? 0} 有据`, value: h.evidence?.source?.rate ?? 0, unit: '%' },
    { label: `群摘要覆盖 · ${h.evidence?.groups?.digests ?? 0} 个群`, value: h.evidence?.groups?.digests ?? 0, unit: '群' },
  ];
});
</script>

<style scoped>
  /* ---------- 总览 ---------- */
  .mt-hero {
    position: relative;
    overflow: hidden;
    border-radius: var(--ui-r-m);
    padding: 20px 22px 18px;
    background: linear-gradient(155deg, #08192a 0%, #0c2740 46%, #0a1c2e 100%);
    box-shadow: 0 10px 26px rgb(12 30 48 / 18%);
  }
  .mt-hero__stars {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .mt-hero__in {
    position: relative;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
  }
  .mt-kick {
    font-size: var(--ui-fs-1);
    letter-spacing: 0.18em;
    color: #5f87a6;
    font-family: Consolas, monospace;
  }
  .mt-figs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 22px 36px;
    margin-top: 12px;
  }
  @media (max-width: 900px) {
    .mt-figs {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .mt-fig b {
    font-size: 38px;
    font-weight: 600;
    line-height: 1;
    color: #eaf4ff;
    font-family: Consolas, monospace;
  }
  .mt-fig b em {
    font-size: var(--ui-fs-4);
    font-style: normal;
    color: #7fb2d4;
    margin-left: 2px;
  }
  .mt-fig span {
    display: block;
    margin-top: 9px;
    font-size: 11.5px;
    letter-spacing: .02em;
    color: #7d9cb5;
  }
  .mt-legacy {
    margin: 10px 0 0;
    padding: 7px 10px;
    border-radius: var(--ui-r-s);
    font-size: var(--ui-fs-1);
    line-height: 1.6;
    color: #ffd166;
    background: rgb(255 209 102 / 10%);
    border: 1px solid rgb(255 209 102 / 26%);
  }
  .mt-legacy code {
    font-family: Consolas, monospace;
    color: #ffe6a8;
  }
  .mt-hero__note {
    max-width: 330px;
    margin: 0;
    font-size: 11.5px;
    line-height: 1.8;
    text-align: right;
    color: #87a8c2;
  }
  .mt-hero__note b {
    color: #ffd166;
    font-weight: 500;
  }

  /* 窄屏：四宫格挤不下，间距收窄（断点与 MemoryTab 主栅格保持一致：1100px） */
  @media (max-width: 1100px) {
    .mt-figs {
      gap: 26px;
    }
  }
</style>
