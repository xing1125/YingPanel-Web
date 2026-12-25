<!--
 * @Author: Vben
 * @Description: logo component
-->
<template>
  <div class="anticon" :class="getAppLogoClass" @click="goHome">
    <svg viewBox="0 0 52 52" role="img" aria-label="荧" class="app-logo__mark">
      <defs>
        <linearGradient id="lgiIce" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#C9E2FF" />
          <stop offset="1" stop-color="#5A9BE0" />
        </linearGradient>
      </defs>
      <circle cx="26" cy="26" r="24" fill="rgba(143,192,245,.12)" stroke="url(#lgiIce)" stroke-width="1.5" />
      <circle cx="26" cy="26" r="19" fill="none" stroke="rgba(143,192,245,.35)" stroke-width="1" stroke-dasharray="3 4" />
      <path d="M 24 13 Q 25.8 22.2 35 24 Q 25.8 25.8 24 35 Q 22.2 25.8 13 24 Q 22.2 22.2 24 13 Z" fill="url(#lgiIce)" />
      <path d="M 35 31 Q 35.9 35.1 40 36 Q 35.9 36.9 35 41 Q 34.1 36.9 30 36 Q 34.1 35.1 35 31 Z" fill="rgba(201,226,255,.85)" />
    </svg>
    <div class="ml-2 truncate md:opacity-100" :class="getTitleClass" v-show="showTitle">
      {{ shortTitle }}
    </div>
  </div>
</template>
<script lang="ts" setup>
  import { computed, unref } from 'vue';
  import { useGlobSetting } from '/@/hooks/setting';
  import { useGo } from '/@/hooks/web/usePage';
  import { useMenuSetting } from '/@/hooks/setting/useMenuSetting';
  import { useDesign } from '/@/hooks/web/useDesign';
  import { PageEnum } from '/@/enums/pageEnum';
  import { useUserStore } from '/@/store/modules/user';

  const props = defineProps({
    /**
     * The theme of the current parent component
     */
    theme: { type: String, validator: (v: string) => ['light', 'dark'].includes(v) },
    /**
     * Whether to show title
     */
    showTitle: { type: Boolean, default: true },
    /**
     * The title is also displayed when the menu is collapsed
     */
    alwaysShowTitle: { type: Boolean },
  });

  const { prefixCls } = useDesign('app-logo');
  const { getCollapsedShowTitle } = useMenuSetting();
  const userStore = useUserStore();
  const { title } = useGlobSetting();
  // 顶部导航布局下标题空间有限：只保留主名（如「荧 · LUMI」→「荧」）
  const shortTitle = computed(() => String(unref(title) || '').split(/[·|]/)[0].trim() || unref(title));
  const go = useGo();

  const getAppLogoClass = computed(() => [prefixCls, props.theme, { 'collapsed-show-title': unref(getCollapsedShowTitle) }]);

  const getTitleClass = computed(() => [
    `${prefixCls}__title`,
    {
      'xs:opacity-0': !props.alwaysShowTitle,
    },
  ]);

  function goHome() {
    go(userStore.getUserInfo.homePath || PageEnum.BASE_HOME);
  }
</script>
<style lang="less" scoped>
  @prefix-cls: ~'@{namespace}-app-logo';

  .@{prefix-cls} {
    display: flex;
    align-items: center;
    padding-left: 7px;
    cursor: pointer;
    transition: all 0.2s ease;

    /* 图标尺寸必须显式约束：img 默认按原始像素渲染，换成分辨率更高的实心图标后
     * 会直接撑破侧栏/登录页的 logo 槽位。用变量让各处按需覆盖。 */
    svg.app-logo__mark {
    width: 30px;
    height: 30px;
    flex: 0 0 30px;
  }

  img {
      flex: 0 0 auto;
      width: var(--app-logo-size, 32px);
      height: var(--app-logo-size, 32px);
      object-fit: contain;
    }

    &.light {
      border-bottom: 1px solid @border-color-base;
    }

    &.collapsed-show-title {
      padding-left: 20px;
    }

    /* 品牌名用正文色，不再占用品牌蓝：侧栏的蓝色只留给选中态，视觉重心才稳
     * （换 荧 头像图标后，蓝色文字 + 彩色头像会变成两处高饱和争夺视线） */
    &.light &__title {
      color: var(--g-text, @primary-color);
    }

    &.dark &__title {
      color: var(--g-text, @white);
    }

    &__title {
      font-size: 15px;
      font-weight: 700;
      transition: all 0.5s;
      line-height: normal;
      letter-spacing: 0.2px;
    }
  }
</style>
