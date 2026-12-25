<template>
  <ConfigProvider :locale="getAntdLocale">
    <AppProvider>
      <ErrorBoundary>
        <RouterView />
      </ErrorBoundary>
    </AppProvider>
  </ConfigProvider>
</template>

<script lang="ts" setup>
  import { ConfigProvider } from 'ant-design-vue';
  import { AppProvider } from '/@/components/Application';
  import ErrorBoundary from '/@/components/ErrorBoundary/index.vue';
  import { useTitle } from '/@/hooks/web/useTitle';
  import { useLocale } from '/@/locales/useLocale';
  import { MenuModeEnum, MenuTypeEnum } from '/@/enums/menuEnum';
  import { useMenuSetting } from '/@/hooks/setting/useMenuSetting';

  import 'dayjs/locale/zh-cn';
  // support Multi-language
  const { getAntdLocale } = useLocale();

  // Listening to page changes and dynamically changing site titles
  useTitle();

  // 一级菜单置顶（主人指定）：boot 后强制一次，防止 localStorage 旧配置覆盖
  useMenuSetting().setMenuSetting({ mode: MenuModeEnum.HORIZONTAL, type: MenuTypeEnum.TOP_MENU });
</script>
