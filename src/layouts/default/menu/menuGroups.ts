import type { Menu } from '/@/router/types';
import { reactive } from 'vue';

/**
 * 侧栏分组（2026-11-04 首发，2026-11-05 改为「菜单自声明分组」）
 *
 * 背景：一级入口 30 个平铺，侧栏总高约 1500px，一屏只能看到 20 个。
 * 做法：按域分成 6 组，**只分组叶子项**；本身带 children 的项（如「插件管理」）
 * 保持原样留在顶层——避免出现三级菜单（分组 > 插件管理 > 具体插件）。
 *
 * **为什么改**（《锅巴底层建议》P1-6）：
 * 上一版是按**中文标题字符串**匹配（`items: ['群数据', ...]`）。这个方案脆得有前科——
 * 后台把「数据总览」改个名/删一条，它就直接掉进「其他」，还连带把 /home、/about 打挂过。
 * 现在：
 *   1. 后端菜单 `meta.group` 是**唯一真源**（systemMenus.js 每条都写了，
 *      插件可以在 supportGuoba() 里写 `menuGroup` 自声明）；
 *   2. 前端只按 `meta.group` 分桶，**不再猜标题**；
 *   3. 没声明 group 的（老插件 / 以后新增忘了写）走 LEGACY_TITLE 兜底，
 *      再不行落「其他」并在控制台点名——这样加菜单的人能立刻看到自己漏了。
 *
 * 匹配顺序：meta.group → LEGACY_TITLE[标题] → 「其他」兜底。
 */
interface GroupDef {
  key: string;
  title: string;
  icon: string;
  /** 旧版按标题匹配的清单，只作兜底，不再作为主判据 */
  items: string[];
}

/** 分组顺序即侧栏顺序 */
const GROUPS: GroupDef[] = [
  // 组名不能和组内任何子项同名：父子同名会让 useOpenKeys 递归到爆，整栏白屏（上一版就是这么翻的）
  { key: 'overview', title: '总览', icon: 'ant-design:home-outlined', items: ['控制台', '首页', '状态大屏', '运行大屏'] },
  { key: 'data', title: '数据', icon: 'ant-design:bar-chart-outlined', items: ['群数据', '用户数据', '群战力榜', '指令统计', '签到中心', '定时任务'] },
  { key: 'plugin', title: '插件', icon: 'ant-design:appstore-outlined', items: ['荧', '插件管理', '数据健康', '插件数据', '插件健康', '告警中心'] },
  { key: 'content', title: '内容', icon: 'ant-design:picture-outlined', items: ['文件管理', '喵喵图库', '攻略图库'] },
  { key: 'account', title: '账号', icon: 'ant-design:user-outlined', items: ['账号管理', '游戏 UID', '后台用户', '审计日志', '运行日志'] },
  { key: 'system', title: '系统', icon: 'ant-design:setting-outlined', items: ['系统信息', '导航管理', '数据管理', '配置管理', '插件配置', '关于'] },
];

/** 兜底用的「标题 → 分组 key」索引（由上面的 items 生成，保持单一来源） */
const LEGACY_TITLE: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  GROUPS.forEach((g) => g.items.forEach((t) => (map[t] = g.key)));
  return map;
})();

const GROUP_KEYS = new Set(GROUPS.map((g) => g.key));

/** 面包屑用：路由路径 → 所属分组标题（groupMenus 运行时登记） */
// 必须是响应式的：面包屑在侧栏构建前就挂载，靠它感知「路径 → 分组」登记完成
const pathGroup = reactive(new Map<string, string>());
export function getGroupForPath(path: string): string {
  return pathGroup.get(path) || '';
}

const titleOf = (m: Menu): string => {
  const meta = (m.meta || {}) as Recordable;
  return String(meta.title || m.name || '').trim();
};

/** 菜单声明的分组：meta.group 优先（后端/插件自声明），其次顶层 group（transformRouteToMenu 会把 meta 摊平） */
const declaredGroupOf = (m: Menu): string => {
  const meta = (m.meta || {}) as Recordable;
  const raw = meta.group ?? (m as Recordable).group ?? '';
  const g = String(raw).trim().toLowerCase();
  return GROUP_KEYS.has(g) ? g : '';
};

const makeGroup = (def: GroupDef, children: Menu[]): Menu => ({
  // 显示文本来自 t(item.name)，而 transformRouteToMenu 已把 name 设成中文标题，
  // 所以组名直接写中文；但要保证不与组内子项重名（见 GROUPS 注释）。
  name: def.title,
  path: `/__group_${def.key}`,
  icon: def.icon,
  children,
  meta: { title: def.title, icon: def.icon, hideMenu: false },
  hideMenu: false,
});

/**
 * 把平铺的一级菜单收成 6 组 + 原有嵌套项。
 * @param menus getMenus() 的返回值（顶层列表）
 */
/** 已并入其它页的入口：不进菜单，路由仍可直达 */
const EXCLUDED_TITLES = new Set(['数据总览', '状态大屏', '控制台']);
/** 已合并页面的路由也直接挡掉：只按标题挡的话，改个名就又冒出来了 */
const EXCLUDED_PATHS = new Set(['/dashboard', '/screen', '/console']);

export function groupMenus(menus: Menu[]): Menu[] {
  if (!menus || !menus.length) return menus;
  menus = menus.filter((m) => !EXCLUDED_TITLES.has(titleOf(m)) && !EXCLUDED_PATHS.has(m.path));

  const nested = menus.filter((m) => Array.isArray(m.children) && m.children.length > 0);
  const leaves = menus.filter((m) => !(Array.isArray(m.children) && m.children.length > 0));

  /* 分桶：声明优先，标题兜底 */
  const buckets = new Map<string, Menu[]>(GROUPS.map((g) => [g.key, []]));
  const ungrouped: Menu[] = [];
  for (const m of leaves) {
    const key = declaredGroupOf(m) || LEGACY_TITLE[titleOf(m)] || '';
    if (key && buckets.has(key)) buckets.get(key)!.push(m);
    else ungrouped.push(m);
  }

  const groups: Menu[] = [];
  for (const def of GROUPS) {
    const picked = buckets.get(def.key) || [];
    if (picked.length) groups.push(makeGroup(def, picked));
  }

  if (ungrouped.length) {
    // 兜底组：把没分组的标题打出来，方便下次补 meta.group / 更新 LEGACY_TITLE
    console.warn(
      '[menu-groups] 未声明分组的菜单（建议后端 meta.group 或 supportGuoba().menuGroup）:',
      ungrouped.map((m) => `${titleOf(m)}(${m.path})`).join(' / '),
    );
    groups.push(makeGroup({ key: 'more', title: '其他', icon: 'ant-design:ellipsis-outlined', items: [] }, ungrouped));
  }

  // 自带子菜单的项留在顶层，排在分组之后（例如「插件管理」）
  // 顺便登记「路径 → 分组」，给头部面包屑用
  groups.forEach((g) => {
    const gName = String(g.name || '');
    (g.children || []).forEach((c) => pathGroup.set(c.path, gName));
  });
  nested.forEach((n) => {
    pathGroup.set(n.path, n.name);
    (n.children || []).forEach((c) => pathGroup.set(c.path, n.name));
  });
  return [...groups, ...nested];
}
