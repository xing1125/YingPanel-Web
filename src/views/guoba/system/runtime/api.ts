import { defHttp } from '/@/utils/http/axios'
import { getToken } from '/@/utils/auth'

const enum ClientApi {
  status = '/admin/client/status',
  logs = '/admin/client/logs',
  log = '/admin/client/log',
}

export interface ClientStatus {
  running: boolean
  cwechatRunning?: boolean
  pid?: number
  name?: string
  startedAt?: string
  uptimeMs?: number
  memRssBytes?: number
  memVirtualBytes?: number
  threads?: number
  handles?: number
  cpuPercent?: number | null
  cpuCores?: number
  cwechatPid?: number
  clientDir?: string
  logDir?: string
  error?: string
}

export interface ClientLogEntry {
  level: string
  text: string
}

export interface ClientLogFile {
  file: string
  name: string
  kind: string
  size: number
  mtime: number
}

export interface ClientLogsResult {
  dir: string
  files: ClientLogFile[]
  total: number
}

export const clientApi = {
  status: () => defHttp.get<ClientStatus>({ url: ClientApi.status }),
  logs: () => defHttp.get<ClientLogsResult>({ url: ClientApi.logs }),
  log: (params: { file: string; lines?: number; level?: string; q?: string }) =>
    defHttp.get<{ file: string; size: number; count: number; entries: ClientLogEntry[] }>({
      url: ClientApi.log,
      params,
    }),
}

export function clientLogStreamUrl(opts: { file: string; from?: number; level?: string; q?: string }) {
  const p = new URLSearchParams()
  p.set('file', opts.file)
  if (typeof opts.from === 'number') p.set('from', String(opts.from))
  if (opts.level && opts.level !== 'ALL') p.set('level', opts.level)
  if (opts.q) p.set('q', opts.q)
  const token = getToken()
  if (token) p.set('token', String(token))
  const base = (import.meta as any).env?.VITE_GLOB_API_URL || ''
  return `${base}/admin/client/log-stream?${p.toString()}`
}
