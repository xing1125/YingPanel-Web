import { defHttp } from '/@/utils/http/axios';
import { getToken } from '/@/utils/auth';

/**
 * 图库槽位 —— 与 miao-plugin 的真实链路一一对应：
 *   profile 面板图     resources/profile/normal-character/<角色>/   只喂 #角色面板
 *   root    插画根层   character-img/<角色>/ + miao-res-plus/.../<角色>/
 *   upload  我上传的   character-img/<角色>/upload/
 *   se      私藏       character-img/<角色>/se/ + miao-res-plus/.../<角色>/se/
 * root / upload / se 在聊天时混合抽取，#角色图片 = #角色写真
 */
export type MiaoKind = 'profile' | 'root' | 'upload' | 'se';

export interface MiaoImgItem {
  name: string;
  size: number;
  mtime: string | null;
  ext: string;
  /** 相对 miao-plugin/resources 的路径，预览 / 定位用 */
  rel: string;
  /** 来源图包：main=本地，plus=扩展包 */
  src: string;
  srcLabel: string;
  /** true = 只读图包（git 分发），不允许改名 / 删除 */
  ro: boolean;
  /** 同名图片在另一个图包里也有一份 */
  dup: boolean;
  dupSrc?: string;
}

export interface MiaoSourceInfo {
  key: string;
  label: string;
  writable: boolean;
  rel: string;
  /** 该角色在这个源下的张数（list 接口才有） */
  count?: number;
  exists?: boolean;
}

/** 角色总表条目（官方角色 + 磁盘自定义目录合并） */
export interface MiaoCatalogChar {
  name: string;
  /** 当前槽位下的图片数（0 = 还没上传） */
  count: number;
  /** 同名重复副本数（本地 + 扩展包各有一份） */
  dup: number;
  /** 该角色整个插画池的张数（根层+上传+私藏），面板图槽位等于 count */
  pool: number;
  /** '' | 'gs' | 'sr' */
  game: string;
  gameLabel: string;
  /** 星级 0（无官方档案）/ 4 / 5 */
  star: number;
  elem: string;
  /** true = 不在官方角色表里（自定义目录） */
  custom: boolean;
}

export interface MiaoSlotStat {
  chars: number;
  files: number;
}

export interface MiaoCatalogResult {
  kind: MiaoKind;
  label: string;
  note: string;
  galleryNote: string;
  sources: MiaoSourceInfo[];
  list: MiaoCatalogChar[];
  stats: {
    gs: number;
    sr: number;
    custom: number;
    total: number;
    withImages: number;
    dupFiles: number;
    slots: Record<MiaoKind, MiaoSlotStat>;
  };
}

export interface MiaoListResult {
  kind: MiaoKind;
  label: string;
  note: string;
  name: string;
  pool: number;
  sources: MiaoSourceInfo[];
  list: MiaoImgItem[];
}

export interface MiaoSaveItem {
  kind: MiaoKind;
  name: string;
  file: string;
  rel: string;
  existed: boolean;
  bytes: number;
}

const Api = {
  characters: '/admin/miao-img/characters',
  catalog: '/admin/miao-img/catalog',
  list: '/admin/miao-img/list',
  upload: '/admin/miao-img/upload',
  mkdir: '/admin/miao-img/mkdir',
  rename: '/admin/miao-img/rename',
  renameDir: '/admin/miao-img/rename-dir',
  remove: '/admin/miao-img/delete',
  /** 图片直出走 /guoba 前缀（与 defHttp 基址等价），token 走 query 便于 <img> 引用 */
  img: '/guoba/api/admin/miao-img/img',
};

export function imgUrl(rel: string) {
  return `${Api.img}?rel=${encodeURIComponent(rel)}&token=${getToken() || ''}`;
}

export const miaoImgApi = {
  catalog: (kind: MiaoKind) => defHttp.get<MiaoCatalogResult>({ url: Api.catalog, params: { kind } }),
  list: (kind: MiaoKind, name: string) =>
    defHttp.get<MiaoListResult>({ url: Api.list, params: { kind, name } }),
  upload: (kind: MiaoKind, name: string, files: File[]) => {
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('name', name);
    for (const f of files) fd.append('files', f);
    return defHttp.post<{ saved: MiaoSaveItem[]; failed: { file: string; reason: string }[]; count: number }>({
      url: Api.upload,
      params: fd,
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60 * 1000,
    });
  },
  remove: (kind: MiaoKind, name: string, file: string, src: string) =>
    defHttp.post<{ trash: string }>({ url: Api.remove, params: { kind, name, file, src, confirm: true } }),
  mkdir: (kind: MiaoKind, name: string) =>
    defHttp.post<{ kind: MiaoKind; name: string; existed: boolean; dir: string }>({
      url: Api.mkdir,
      params: { kind, name },
    }),
  rename: (kind: MiaoKind, name: string, from: string, to: string, src: string) =>
    defHttp.post<{ kind: MiaoKind; name: string; from: string; to: string; rel: string }>({
      url: Api.rename,
      params: { kind, name, from, to, src },
    }),
  renameDir: (kind: MiaoKind, from: string, to: string) =>
    defHttp.post<{ kind: MiaoKind; from: string; to: string; moved: number }>({
      url: Api.renameDir,
      params: { kind, from, to },
    }),
};
