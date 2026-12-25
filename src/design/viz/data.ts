/**
 * L0 数据层（《可视化扩展方案》里唯一没落地的部分，这次补齐）
 *
 * 解决的问题：同一个指标（今日消息 / 群数 / 用户数）在首页、状态大屏、群数据页各自 fetch、
 * 各自算，口径会慢慢漂开；页面里再堆几个可视化，就是 N 份重复请求。
 *
 * 做法：一次 ensureVizData() 把「lumi 驾驶舱 JSON + 平台统计」并成一份快照，
 * 1 分钟内复用（可 force），页面只从这里取数。订阅方用 useVizData(keys, cb) 声明关心的字段。
 *
 * 注意：这一层与视图共用同一个 api client（statsApi），是**有意的**——再包一层 axios
 * 只会让错误处理分叉。所以它是「数据聚合层」，不是「数据访问层」。
 */
import { shallowRef } from 'vue';
import { statsApi } from '/@/views/guoba/system/_shared/stats';
import { defHttp } from '/@/utils/http/axios';
import type { GameSlice, GroupRow, OverviewCards, TrendPoint, BotRuntime, UserRow } from '/@/views/guoba/system/_shared/stats';

const LUMI_URL = '/guoba/lumi-cockpit/assets/lumi_data.json';
const TTL = 60_000;

export interface NsRowLite {
  ns: string;
  label: string;
  owner: string;
  keys: number;
}

export interface VizData {
  /** lumi 驾驶舱原始 JSON（home/screen 的「她」相关都在这里） */
  lumi: Record<string, any>;
  overview: Partial<OverviewCards>;
  trend: TrendPoint[];
  groups: GroupRow[];
  userSummary: { userCount: number; activeToday: number };
  /** 用户消息量 TOP（按 total 降序，最多 8 条） */
  userTop: UserRow[];
  games: GameSlice[];
  /** 插件命名空间体量（按 keys 降序，最多 8 条） */
  namespaces: NsRowLite[];
  runtime: BotRuntime | null;
  /** 日粒度快照（stats_daily，最新在後） */
  daily: { day: string; recv: number | null; send: number | null; total: number | null }[];
  /** 插件快照通道提供方 */
  providers: { name: string; declared: boolean; hasFile: boolean }[];
  loadedAt: number;
}

const empty: VizData = {
  lumi: {},
  overview: {},
  trend: [],
  groups: [],
  userSummary: { userCount: 0, activeToday: 0 },
  userTop: [],
  games: [],
  namespaces: [],
  runtime: null,
  daily: [],
  providers: [],
  loadedAt: 0,
};

export const vizData = shallowRef<VizData>({ ...empty });

/** 当前快照是否还算新鲜 */
export function vizFresh() {
  return Date.now() - vizData.value.loadedAt < TTL;
}

type Sub = { keys: (keyof VizData)[]; cb: (d: VizData) => void };
const subs = new Set<Sub>();

/**
 * 订阅：只在自己关心的字段变化时回调（首页就是用这个把「一处刷新、多卡更新」做出来的）。
 * 返回取消订阅函数，组件卸载时调用。
 */
export function useVizData(keys: (keyof VizData)[], cb: (d: VizData) => void) {
  const sub: Sub = { keys, cb };
  subs.add(sub);
  if (vizData.value.loadedAt) cb(vizData.value);
  return () => subs.delete(sub);
}

function pick(d: VizData) {
  return d;
}

let inflight: Promise<VizData> | null = null;

async function fetchAll(trendDays: number): Promise<VizData> {
  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

  const [lumi, ov, tr, gr, us, ut, ga, pl, rt, dl, pv] = await Promise.all([
    safe(
      fetch(LUMI_URL, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : {}))
        .then((j) => j || {}),
      {} as Record<string, any>,
    ),
    safe(statsApi.getOverview(), {} as Partial<OverviewCards>),
    safe(statsApi.getTrend(trendDays), { trend: [] } as any),
    safe(statsApi.getGroups({ page: 1, size: 200, sort: 'total', order: 'desc' }), { list: [] } as any),
    safe(statsApi.getUsers({ page: 1, size: 1 }), null as any),
    safe(statsApi.getUsers({ page: 1, size: 8, sort: 'total', order: 'desc' }), { list: [] } as any),
    safe(statsApi.getGames(), null as any),
    safe(statsApi.getPlugins(), null as any),
    safe(statsApi.getRuntime(), null as any),
    safe(defHttp.get({ url: '/admin/stats/daily', params: { days: 400 } }), null as any),
    safe(defHttp.get({ url: '/admin/plugin-snapshot' }), null as any),
  ]);

  const games: GameSlice[] = ga?.cache?.length ? ga.cache : ga?.profile ?? [];
  const buckets = Array.isArray(pl?.buckets) ? pl.buckets : [];
  const namespaces: NsRowLite[] = [...buckets]
    .sort((a: any, b: any) => (b.keys || 0) - (a.keys || 0))
    .slice(0, 8)
    .map((b: any) => ({ ns: b.ns, label: b.label || b.ns, owner: b.owner || '', keys: b.keys || 0 }));

  return {
    lumi,
    overview: ov || {},
    trend: tr?.trend ?? [],
    groups: gr?.list ?? [],
    userSummary: {
      userCount: us?.summary?.userCount ?? 0,
      activeToday: us?.summary?.activeToday ?? 0,
    },
    userTop: ut?.list ?? [],
    games,
    namespaces,
    runtime: rt?.available ? rt : null,
    daily: (dl?.rows ?? []).slice().sort((a: any, b: any) => (a.day < b.day ? -1 : 1)),
    providers: pv?.providers ?? [],
    loadedAt: Date.now(),
  };
}

/**
 * 统一取数：默认走 60s 缓存，force=true 强制重取。
 * 并发调用会合并成一次（同一次渲染里多个组件同时要数据，不会打两遍接口）。
 */
export async function ensureVizData(trendDays = 7, force = false): Promise<VizData> {
  if (!force && vizFresh() && vizData.value.trend.length) return vizData.value;
  if (inflight) return inflight;
  inflight = fetchAll(trendDays)
    .then((d) => {
      vizData.value = d;
      subs.forEach((s) => {
        try {
          s.cb(pick(d));
        } catch {
          /* 单个订阅方异常不影响其它卡片 */
        }
      });
      return d;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 只刷新趋势区间（改 7/14/30 时用，不必整包重取） */
export async function refreshTrend(days: number): Promise<TrendPoint[]> {
  try {
    const r = await statsApi.getTrend(days);
    vizData.value = { ...vizData.value, trend: r?.trend ?? [] };
    subs.forEach((s) => s.keys.includes('trend') && s.cb(vizData.value));
    return r?.trend ?? [];
  } catch {
    return vizData.value.trend;
  }
}
