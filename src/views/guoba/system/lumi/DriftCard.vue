<!--
  说法演化 —— 她自己养成的说话习惯。

  数据来自 lumi 的 drift.json：traits 是已生效的，items 是等她主人批准的。
  只做两件事：看、批准/驳回。判定逻辑在插件里，这里只改状态。
-->
<template>
  <section class="dr">
    <header class="dr__head">
      <b class="dr__title">说法演化</b>
      <span class="dr__sub">从她自己的聊天里长出来的说话习惯，批准才生效</span>
      <button class="dr__refresh" type="button" @click="pull">刷新</button>
    </header>

    <div v-if="err" class="dr__err">{{ err }}</div>

    <div class="dr__block">
      <div class="dr__label">生效中 {{ traits.length }}/{{ max }}</div>
      <div v-if="!traits.length" class="dr__dim">还没有。她每两周看一次自己的说话方式，够格才提。</div>
      <div v-for="x in traits" :key="x.id" class="dr__row">
        <div class="dr__text">{{ x.text }}</div>
        <div v-if="x.evidence && x.evidence.length" class="dr__ev">「{{ x.evidence[0] }}」</div>
      </div>
    </div>

    <div class="dr__block">
      <div class="dr__label">等你决定 {{ items.length }}</div>
      <div v-if="!items.length" class="dr__dim">没有待批的。</div>
      <div v-for="x in items" :key="x.id" class="dr__row">
        <div class="dr__text">
          {{ x.text }}
          <span class="dr__kind">{{ x.kind === 'length' ? '句长' : '说法' }}</span>
        </div>
        <div v-if="x.why" class="dr__why">{{ x.why }}</div>
        <div v-if="x.evidence && x.evidence.length" class="dr__ev">
          {{ x.evidence.map((q) => `「${q}」`).join(' ') }}
        </div>
        <div class="dr__ops">
          <button type="button" :disabled="busy === x.id" @click="act(x.id, 'approve')">批准</button>
          <button type="button" :disabled="busy === x.id" @click="act(x.id, 'reject')">驳回</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue';
  import { lumiApi } from './api';

  const traits = ref<any[]>([]);
  const items = ref<any[]>([]);
  const max = ref(3);
  const err = ref('');
  const busy = ref('');

  async function pull () {
    try {
      const r: any = await lumiApi.drift();
      traits.value = r?.traits ?? [];
      items.value = r?.items ?? [];
      max.value = r?.max ?? 3;
      err.value = '';
    } catch (e: any) {
      err.value = e?.message || '读取失败';
    }
  }

  async function act (id: string, action: 'approve' | 'reject') {
    busy.value = id;
    try {
      await lumiApi.driftAction({ id, action });
      await pull();
    } catch (e: any) {
      err.value = e?.message || '操作失败';
    } finally {
      busy.value = '';
    }
  }

  onMounted(pull);
</script>

<style lang="less" scoped>
  .dr {
    padding: 12px 18px;
    margin-top: 12px;
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-m);
  }

  .dr__head {
    display: flex;
    gap: 10px;
    align-items: baseline;
    margin-bottom: 8px;
  }

  .dr__title {
    font-size: var(--ui-fs-3);
    color: var(--g-text);
  }

  .dr__sub {
    flex: 1;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  .dr__refresh {
    padding: 2px 8px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
    cursor: pointer;
    background: transparent;
    border: 1px solid var(--g-card-border);
    border-radius: 6px;
  }

  .dr__block + .dr__block {
    margin-top: 10px;
  }

  .dr__label {
    margin-bottom: 4px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  .dr__dim {
    font-size: var(--ui-fs-2);
    color: var(--g-text-mute);
  }

  .dr__row {
    padding: 6px 0;
    border-top: 1px dashed var(--g-card-border);
  }

  .dr__text {
    font-size: var(--ui-fs-2);
    color: var(--g-text);
  }

  .dr__kind {
    margin-left: 6px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  .dr__why,
  .dr__ev {
    margin-top: 2px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  .dr__ops {
    display: flex;
    gap: 8px;
    margin-top: 6px;
  }

  .dr__ops button {
    padding: 2px 10px;
    font-size: var(--ui-fs-1);
    cursor: pointer;
    background: transparent;
    border: 1px solid var(--g-card-border);
    border-radius: 6px;
  }

  .dr__err {
    margin-bottom: 6px;
    font-size: var(--ui-fs-1);
    color: #e5484d;
  }
</style>
