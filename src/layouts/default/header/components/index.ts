import { createAsyncComponent } from '/@/utils/factory/createAsyncComponent';
import FullScreen from './FullScreen.vue';

export const UserDropDown = createAsyncComponent(() => import('./user-dropdown/index.vue'), {
  loading: true,
});

export const LayoutBreadcrumb = createAsyncComponent(() => import('./Breadcrumb.vue'));

export const Notify = createAsyncComponent(() => import('./notify/index.vue'));

export const ErrorAction = createAsyncComponent(() => import('./ErrorAction.vue'));

export const GuobaNotice = createAsyncComponent(() => import('./GuobaNotice.vue'));

export const GuobaShortcuts = createAsyncComponent(() => import('./GuobaShortcuts.vue'));

export { FullScreen };
export { default as GroupBreadcrumb } from './GroupBreadcrumb';  // h() 版，防 JSX 丢失
