import { defHttp } from '/@/utils/http/axios';

/** 插件健康度接口封装 */
const enum PluginHealthApi {
  list = '/admin/plugin-health/list',
}

export interface PluginHealthRow {
  name: string;
  loaded: boolean;
  classes: number;
  appsCount: number;
  hasIndex: boolean;
  dataBytes: number;
}

export interface PluginHealthList {
  rows: PluginHealthRow[];
  /** 这份列表是什么时候扫出来的（后端缓存 5 分钟） */
  scannedAt: string | null;
  cached: boolean;
}

export const pluginHealthApi = {
  /** force=true 时后端清缓存重扫（「重新扫描」按钮） */
  list: (force = false) =>
    defHttp.get<PluginHealthList>({ url: PluginHealthApi.list, params: force ? { force: 1 } : {} }),
};
