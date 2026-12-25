<template>
  <PageWrapper title="">
    <div class="ai g-page">
      <!-- ============================ 页头 ============================ -->
      <section class="db-hero">
        <div class="db-hero__main">
          <div class="db-hero__eyebrow">ATLAS GALLERY</div>
          <div class="db-hero__title">攻略图库</div>
          <div class="db-hero__desc">
            Atlas 全量攻略图与资源：原神 / 星铁 / 绝区零 / 荷花图鉴（角色·武器·圣遗物）/ 本地覆盖
            <span class="db-hero__time">· 共 {{ stats.totalImgs }} 张</span>
          </div>
        </div>
        <div class="db-hero__side">
          <Button size="small" :loading="loadingCatalog" @click="loadCatalog(true)">
            <Icon :icon="$gm('refresh')" :size="13" style="margin-right: 4px" />
            刷新图库
          </Button>
        </div>
      </section>

      <!-- ============================ 筛选行 ============================ -->
      <section class="ai-filters g-card">
        <div class="ai-filters__row">
          <span class="ai-filters__label">游戏</span>
          <GSegmented
            :model-value="game"
            :options="gameOptions"
            size="sm"
            label="游戏筛选"
            @change="switchGame"
          />
        </div>
        <div class="ai-filters__row">
          <span class="ai-filters__label">分类</span>
          <div class="ai-filters__cats">
            <button
              v-for="c in curGame?.cats || []"
              :key="c.name"
              type="button"
              class="ai-cat"
              :class="{ 'is-active': cat === c.name }"
              @click="pickCat(c.name)"
            >
              {{ c.label }}
              <span class="ai-cat__n">{{ c.count }}</span>
            </button>
          </div>
        </div>
        <div class="ai-filters__row ai-filters__row--last">
          <span class="ai-filters__label">搜索</span>
          <GSearch v-model="keyword" size="small" width="260px" placeholder="按图片名 / 子目录筛选" @search="noop" />
          <span class="ai-filters__count">
            {{ curCatLabel || '未选择分类' }} · 符合 {{ filtered.length }} 张
          </span>
        </div>
      </section>

      <!-- ============================ 图片网格 ============================ -->
      <section class="ai-main g-card">
        <div class="gm-panel__head">
          <div class="gm-panel__title">
            <i><Icon :icon="$gm('atlas')" :size="13" /></i>
            {{ curCatLabel ? `${curGame?.label} · ${curCatLabel}` : '请在上方选择一个分类' }}
            <span v-if="curDir" class="gm-panel__extra" style="margin-left: 8px">{{ curDir }}</span>
          </div>
        </div>

        <div v-if="loadingList" class="ai-grid">
          <div v-for="i in 12" :key="i" class="g-skeleton" style="height: 220px" />
        </div>
        <div v-else-if="filtered.length" class="ai-grid">
          <div v-for="im in filtered" :key="im.rel" class="ai-card">
            <img class="ai-card__img" :src="imgUrl(im.rel)" loading="lazy" @click="preview = im" />
            <div class="ai-card__meta">
              <span class="ai-card__name" :title="im.name">{{ im.name }}</span>
              <span class="ai-card__size">{{ fmtSize(im.size) }}</span>
            </div>
            <span v-if="im.sub" class="ai-card__sub" :title="im.sub">{{ im.sub }}</span>
          </div>
        </div>
        <GEmpty
          v-else
          :title="cat ? '该分类下没有匹配的图片' : '请在上方选择一个分类'"
          :desc="cat ? '换个关键词试试，或点右上角「刷新图库」' : '分类来自 Genshin-Atlas / star-rail-atlas / zzz-atlas / 荷花图鉴 / 本地覆盖'"
          height="260px"
        />
      </section>

      <!-- ============================ 大图预览 ============================ -->
      <GModal :visible="!!preview" :title="preview?.name || ''" size="lg" @close="preview = null">
        <div class="ai-preview">
          <img v-if="preview" :src="imgUrl(preview.rel)" />
          <div v-if="preview" class="ai-preview__meta">
            {{ preview.rel }} · {{ fmtSize(preview.size) }}
          </div>
        </div>
      </GModal>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue';
  import { Button, message } from 'ant-design-vue';
  import { PageWrapper } from '/@/components/Page';
  import { Icon } from '/@/components/Icon';
  import GModal from '../_shared/dialog/GModal.vue';
  import GSearch from '../_shared/form/GSearch.vue';
  import GSegmented from '../_shared/form/GSegmented.vue';
  import GEmpty from '../_shared/GEmpty.vue';
  import type { AtlasGame, AtlasImgItem, AtlasListResult } from './api';
  import { atlasImgApi, imgUrl } from './api';

  defineOptions({ name: 'AtlasImg' });

  const games = ref<AtlasGame[]>([]);
  const stats = ref({ totalImgs: 0, games: 0 });
  const loadingCatalog = ref(false);

  const game = ref('');
  const cat = ref('');
  const keyword = ref('');

  const list = ref<AtlasImgItem[]>([]);
  const catLabel = ref('');
  const loadingList = ref(false);
  const preview = ref<AtlasImgItem | null>(null);

  function noop() {}

  const gameOptions = computed(() =>
    games.value.map((g) => ({ value: g.key, label: g.label, count: g.imgs })),
  );
  const curGame = computed(() => games.value.find((g) => g.key === game.value) || null);
  const curCatLabel = computed(() => {
    const c = curGame.value?.cats.find((x) => x.name === cat.value);
    return c ? c.label : catLabel.value && cat.value ? catLabel.value : cat.value;
  });
  const curDir = computed(() => {
    const c = curGame.value?.cats.find((x) => x.name === cat.value);
    return c ? `${curGame.value?.dir}/${c.dir}/` : '';
  });

  /** 关键词同时匹配文件名与子目录（如 weapon/单手剑/xx.png） */
  const filtered = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    if (!kw) return list.value;
    return list.value.filter(
      (im) => im.name.toLowerCase().includes(kw) || im.sub.toLowerCase().includes(kw),
    );
  });

  function fmtSize(n: number) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
  }

  async function loadCatalog(showTip = false) {
    loadingCatalog.value = true;
    try {
      const res = await atlasImgApi.catalog();
      games.value = res?.games || [];
      stats.value = res?.stats || { totalImgs: 0, games: 0 };
      if (showTip) message.success('图库已刷新');
      // 维持当前选中；没有选中则默认第一个游戏 + 第一个分类
      if (!game.value || !games.value.some((g) => g.key === game.value)) {
        const first = games.value.find((g) => g.exists && g.cats.length);
        if (first) await pickGame(first.key);
      } else if (!cat.value || !curGame.value?.cats.some((c) => c.name === cat.value)) {
        const firstCat = curGame.value?.cats[0];
        if (firstCat) await pickCat(firstCat.name);
      }
    } catch (e: any) {
      message.error(e?.message || '加载图库失败');
    } finally {
      loadingCatalog.value = false;
    }
  }

  async function switchGame(v: string | number) {
    await pickGame(String(v));
  }

  async function pickGame(key: string) {
    if (game.value === key && list.value.length) return;
    game.value = key;
    const firstCat = curGame.value?.cats[0];
    if (firstCat) {
      await pickCat(firstCat.name);
    } else {
      cat.value = '';
      list.value = [];
      catLabel.value = '';
    }
  }

  async function pickCat(name: string) {
    if (cat.value === name && list.value.length) return;
    cat.value = name;
    await loadList().catch((e) => message.error(e?.message || '加载失败'));
  }

  async function loadList() {
    if (!game.value || !cat.value) return;
    loadingList.value = true;
    try {
      const res: AtlasListResult = await atlasImgApi.list(game.value, cat.value);
      list.value = res?.list || [];
      catLabel.value = res?.catLabel || cat.value;
    } finally {
      loadingList.value = false;
    }
  }

  onMounted(() => loadCatalog());
</script>

<style lang="less" scoped>
  /* ---------------- 筛选行 ---------------- */
  .ai-filters {
    margin-top: 12px;
    padding: 12px 16px;

    &__row {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
      padding: 6px 0;

      &--last {
        border-top: 1px solid var(--g-card-border);
        margin-top: 4px;
        padding-top: 10px;
      }
    }
    &__label {
      flex-shrink: 0;
      width: 42px;
      font-size: 12px;
      color: var(--g-text-mute);
    }
    &__cats {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      flex: 1;
      min-width: 0;
    }
    &__count {
      margin-left: auto;
      font-size: 12px;
      color: var(--g-text-sub);
    }
  }

  .ai-cat {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    padding: 3px 10px;
    border: 1px solid var(--g-card-border);
    border-radius: 999px;
    font-size: 12px;
    line-height: 18px;
    color: var(--g-text-sub);
    background: transparent;
    cursor: pointer;
    transition: all 0.15s;

    &:hover {
      border-color: var(--g-card-border-strong);
      color: var(--g-text);
    }
    &.is-active {
      background: var(--g-chip-bg);
      border-color: var(--g-blue);
      color: var(--g-blue);
      font-weight: 600;
    }
    &__n {
      font-size: 10.5px;
      opacity: 0.65;
    }
  }

  /* ---------------- 图片网格 ---------------- */
  .ai-main {
    margin-top: 12px;
    padding: 14px 16px;
    min-height: 320px;
  }

  .ai-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 12px;
    margin-top: 12px;
  }

  .ai-card {
    position: relative;
    overflow: hidden;
    border: 1px solid var(--g-card-border);
    border-radius: 10px;
    background: var(--g-card-bg-soft);

    &__img {
      display: block;
      width: 100%;
      height: 230px;
      object-fit: cover;
      object-position: top;
      cursor: zoom-in;
      background: var(--g-chip-bg);
    }
    &__meta {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      padding: 5px 8px;
      font-size: 11px;
      color: var(--g-text-mute);
    }
    &__name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    &__sub {
      position: absolute;
      top: 6px;
      left: 6px;
      max-width: calc(100% - 12px);
      overflow: hidden;
      padding: 1px 7px;
      border-radius: 8px;
      font-size: 10px;
      line-height: 16px;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: #fff;
      background: rgb(15 23 42 / 62%);
    }
  }

  .ai-preview {
    text-align: center;

    img {
      max-width: 100%;
      max-height: 74vh;
      border-radius: 8px;
    }
    &__meta {
      margin-top: 8px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      color: var(--g-text-mute);
      word-break: break-all;
    }
  }

  /* ---------------- 移动端 ---------------- */
  @media (max-width: 900px) {
    .ai-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .ai-card__img {
      height: 170px;
    }

    .ai-filters__count {
      width: 100%;
      margin-left: 0;
    }
  }
</style>
