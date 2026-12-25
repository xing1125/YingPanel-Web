import { defHttp } from '/@/utils/http/axios';
import { getToken } from '/@/utils/auth';
import { useGlobSetting } from '/@/hooks/setting';

/** 日志文件条目 */
export interface LogFile {
  file: string;
  kind: 'error' | 'command' | 'console' | 'other';
  /** 控制台虚拟文件（进程 stdout/stderr 重定向，含完整启动过程） */
  console?: boolean;
  desc?: string;
  gz: boolean;
  pinned: boolean;
  date: string;
  label: string;
  size: number;
  mtime: string;
  today: boolean;
}

export interface LogFilesResult {
  dir: string;
  files: LogFile[];
  totalSize: number;
  today: string;
  available: boolean;
}

/** 单条日志（续行已并入 detail） */
export interface LogEntry {
  time: string;
  level: 'ERROR' | 'WARN' | 'MARK' | 'INFO' | 'DEBUG' | 'TRACE' | 'FATAL' | string;
  levelRaw: string;
  ctx: string;
  msg: string;
  raw: string;
  detail: string[];
  file: string;
  archive: boolean;
}

export interface LogEntriesResult {
  file: string;
  gz: boolean;
  /** 是否为控制台虚拟文件（stdout/stderr） */
  console?: boolean;
  size: number;
  mtime: string;
  /** 窗口内解析出的条目总数 */
  total: number;
  /** 过滤后命中数 */
  matched: number;
  windowed: boolean;
  windowBytes: number;
  limit: number;
  counts: Record<string, number>;
  entries: LogEntry[];
}

export interface LogSummary {
  available: boolean;
  dir: string;
  fileCount: number;
  totalSize: number;
  todayErrors: number;
  todayWarns: number;
  todayMarks: number;
  lastError: { time: string; msg: string; ctx: string; level: string } | null;
  latestFile: LogFile | null;
}

const enum LogApi {
  files = '/admin/logs/files',
  entries = '/admin/logs/entries',
  summary = '/admin/logs/summary',
  download = '/admin/logs/download',
  clear = '/admin/logs/clear',
}

export interface LogQuery {
  file: string;
  lines?: number;
  level?: string;
  q?: string;
}

/** SSE 实时流的查询参数 */
export interface LogStreamQuery {
  file: string;
  /** 订阅起点：从文件该字节偏移之后的新增内容才开始推送（通常传当前文件 size） */
  from: number;
  level?: string;
  q?: string;
}

/**
 * 构造 SSE 实时流地址。
 *
 * 两个坑，缺一个就连不上：
 *   1. 路径必须用运行时 apiUrl 前缀。站点挂在 /guoba 下，写死 `/api/...` 会打到
 *      Yunzai 根路由（实测 302 跳 GitHub），EventSource 直接 error。
 *   2. EventSource 不支持自定义请求头，拿不到 axios 拦截器塞的 token，必须把
 *      token 放到 query；否则服务端一律 401，前端只能降级成轮询（徽标永远是「轮询」）。
 */
export function logStreamUrl(opts: LogStreamQuery) {
  const p = new URLSearchParams()
  p.set('file', opts.file)
  p.set('from', String(opts.from))
  if (opts.level && opts.level !== 'ALL') p.set('level', opts.level)
  if (opts.q) p.set('q', opts.q)
  const token = getToken()
  if (token) p.set('token', String(token))
  const base = useGlobSetting().apiUrl || ''
  return `${base}/admin/logs/stream?${p.toString()}`
}

export const logApi = {
  getFiles() {
    return defHttp.get<LogFilesResult>({ url: LogApi.files });
  },
  getEntries(params: LogQuery) {
    return defHttp.get<LogEntriesResult>({ url: LogApi.entries, params });
  },
  getSummary() {
    return defHttp.get<LogSummary>({ url: LogApi.summary });
  },
  /** 下载原始日志（返回 Blob，由页面保存） */
  download(file: string) {
    return defHttp.get({ url: LogApi.download, params: { file }, responseType: 'blob', timeout: -1 }, { isTransformResponse: false, isReturnNativeResponse: true });
  },
  clear(file: string) {
    return defHttp.post({ url: LogApi.clear, data: { file, confirm: true } });
  },
};
