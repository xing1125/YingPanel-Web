<template>
  <PageWrapper :title="board?.title || 'Vue 板块'" :loading="loading">
    <div class="g-page vb-page">
      <div v-if="error" class="vb-error">
        <b>板块加载失败</b>
        <span>{{ error }}</span>
        <a-button size="small" @click="load">重试</a-button>
      </div>
      <component v-else-if="Comp" :is="Comp" :ctx="ctx" />
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
  import { computed, h, markRaw, onBeforeUnmount, ref, shallowRef } from 'vue';
  import * as vue from 'vue';
  import { useRoute } from 'vue-router';
  import { Button } from 'ant-design-vue';
  import { PageWrapper } from '/@/components/Page';
  import { defHttp } from '/@/utils/http/axios';
  import { useMessage } from '/@/hooks/web/useMessage';
  import { useRootSetting } from '/@/hooks/setting/useRootSetting';
  import { useRouter } from 'vue-router';

  /**
   * Vue 板块宿主 —— 板块以 ES Module 形式从后端 /admin/boards/vue/<id> 动态加载，
   * 作为真正的 Vue 组件运行在宿主应用里（非 iframe），共享主题 / 权限 / 组件 / 登录态。
   *
   * 板块组件约定：
   *   export default defineComponent({ props: ['ctx'], setup(props) { return () => h(...) } })
   *   —— 用 h() 渲染函数，不依赖运行时模板编译（本项目 Vue runtime-only）。
   * ctx 提供：api / data / message / theme / navigate / board。
   */
  defineOptions({ name: 'VueBoardHost' });

  const route = useRoute();
  const router = useRouter();
  const { createMessage } = useMessage();
  const rootSetting = useRootSetting();

  // id 来源双保险：菜单注入走 meta.boardId，老书签/直连走 ?id=
  const boardId = computed(() => String(route.meta?.boardId || route.query?.id || ''));
  const board = ref<Recordable | null>(null);
  const Comp = shallowRef<any>(null);
  const loading = ref(true);
  const error = ref('');

  const ctx = {
    // 向板块暴露 Vue 原语：板块用 h() 写渲染函数，用 ref/computed 等做响应式
    h,
    vue,
    api: defHttp,
    /** 统一只读数据代理（18 个白名单源），走宿主登录态 */
    data: (source: string, params: Recordable = {}) =>
      defHttp.get({ url: `/admin/boards/data/${encodeURIComponent(source)}`, params }),
    message: createMessage,
    // 主题：板块直接用宿主 CSS 变量即可自动跟随；这里只提供当前值查询
    theme: {
      get: () => String(rootSetting.getDarkMode.value || 'light'),
    },
    navigate: (path: string) => router.push(path),
    get board() {
      return board.value;
    },
  };

  let disposed = false;
  async function load() {
    loading.value = true;
    error.value = '';
    Comp.value = null;
    const id = boardId.value;
    if (!id) {
      error.value = '缺少板块 id（?id=xxx）';
      loading.value = false;
      return;
    }
    try {
      // 1. 读元数据，确认这个板块确实是 Vue 模式
      const list = await defHttp.get<{ items: any[] }>({ url: '/admin/boards/list' });
      const b = (list?.items || []).find((x) => x.id === id);
      if (!b) throw new Error('板块不存在');
      if (b.renderMode !== 'vue') throw new Error('该板块不是 Vue 模式，请用 iframe 入口');
      board.value = b;

      // 2. 动态 import 板块组件（URL 由后端按 id 白名单吐出 ES Module）
      const prefix = (import.meta.env.VITE_PUBLIC_PATH || '/guoba').replace(/\/$/, '');
      const url = `${prefix}/api/admin/boards/vue/${encodeURIComponent(id)}?t=${Date.now()}`;
      const mod = await import(/* @vite-ignore */ url);
      const CompRaw = mod?.default;
      if (!CompRaw || typeof CompRaw !== 'object' && typeof CompRaw !== 'function') {
        throw new Error('板块脚本未导出 default 组件');
      }
      if (!disposed) Comp.value = markRaw(CompRaw);
    } catch (e: any) {
      error.value = e?.message || String(e);
    } finally {
      loading.value = false;
    }
  }

  onBeforeUnmount(() => {
    disposed = true;
    Comp.value = null;
  });

  load();
</script>

<style scoped lang="less">
  .vb-page { min-height: 240px; padding: 16px 18px; }
  .vb-error {
    display: flex; flex-direction: column; gap: 8px; align-items: flex-start;
    padding: 20px; border-radius: 10px; border: 1px solid var(--g-border, rgba(150,180,235,.2));
    color: var(--g-text, inherit);
    b { font-size: 14px; }
    span { font-size: 12px; opacity: .8; }
  }
</style>
