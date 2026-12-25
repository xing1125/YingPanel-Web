<!--
  形象域（bot 个人形象，单开一级页签）。
  立绘 / 表情包 / 设定图（含三视图）的统一管理入口——这块原本埋在「记忆体检」03 区块，难触达。
  数据来自 GET /api/admin/lumi/gallery；写动作（换立绘/传表情/改标注/删）全在 GalleryGrid 内部。
-->
<template>
  <section class="asset">
    <GalleryGrid :gallery="gallery" @refresh="load" />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import GalleryGrid from './GalleryGrid.vue';
import { lumiApi } from './api';

const gallery = ref<any>(null);

function load() {
  lumiApi
    .gallery()
    .then((g: any) => (gallery.value = g ?? null))
    .catch(() => (gallery.value = null));
}

onMounted(load);
</script>
