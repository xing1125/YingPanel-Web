<!--
  她的小小房间（蓝白小鲸鱼房间）。iframe 按需加载——
  点「打开」才把 iframe 挂上去，避免进页面就吃带宽。
-->
<template>
  <section class="mt-card" id="sec-room">
    <div class="mt-card__hd">
      <b><i class="mt-no">05</i>她的小小房间</b>
      <span>可摆家具 / 切天气 · 点击打开</span>
    </div>
    <div v-if="open" class="mt-room-wrap">
      <iframe :src="src" class="mt-room" title="她的小小房间"></iframe>
    </div>
    <button v-else type="button" class="mt-room-btn" @click="open = true">打开她的小小房间</button>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { memoryRoomUrl } from './api';

const open = ref(false);
const src = memoryRoomUrl();
</script>

<style scoped>
  /* ---------- 房间 ---------- */
  .mt-room-wrap { border-radius: var(--ui-r-s); overflow: hidden; border: 1px solid rgb(0 0 0 / 8%); }
  .mt-room { display: block; width: 100%; height: 640px; border: 0; }
  .mt-room-btn { padding: 8px 14px; border-radius: var(--ui-r-s); border: 1px dashed rgb(0 0 0 / 20%);
                 background: transparent; cursor: pointer; font-size: var(--ui-fs-2); color: inherit; }
</style>
