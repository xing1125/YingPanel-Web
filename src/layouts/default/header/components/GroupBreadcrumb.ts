import { computed, defineComponent, h, unref } from 'vue';
import { useRouter } from 'vue-router';
import { getGroupForPath } from '/@/layouts/default/menu/menuGroups';

/**
 * 分组面包屑：显示「所属域 / 当前页」。
 * 与 vben 自带的 LayoutBreadcrumb 不同——那个基于真实路由层级，
 * 而侧栏的分组是前端合成的（menuGroups.ts），antd 面包屑看不到。
 * 注意：这里用 h() 渲染而不是 JSX——上一版 .tsx 的渲染代码没进产物，导致整页空白。
 */
export default defineComponent({
  name: 'GroupBreadcrumb',
  setup() {
    const { currentRoute } = useRouter();
    const crumb = computed(() => {
      const path = unref(currentRoute).path;
      const g = getGroupForPath(path);
      const t = (unref(currentRoute).meta?.title || '') as string;
      if (!g || !t) return '';
      return g === t ? g : `${g} / ${t}`;
    });
    return () => (crumb.value ? h('span', { class: 'group-crumb' }, crumb.value) : null);
  },
});
