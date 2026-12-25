import { defHttp } from '/@/utils/http/axios';
import { getToken } from '/@/utils/auth';

/** 图库分类 */
export interface AtlasCat {
  /** 分类目录名（= 请求参数 cat） */
  name: string;
  /** 中文标签 */
  label: string;
  dir: string;
  count: number;
}

/** 图库（游戏）条目 */
export interface AtlasGame {
  key: string;
  label: string;
  /** 相对 Atlas 插件根的目录（展示用） */
  dir: string;
  exists: boolean;
  cats: AtlasCat[];
  imgs: number;
}

export interface AtlasCatalogResult {
  games: AtlasGame[];
  stats: {
    totalImgs: number;
    games: number;
  };
}

export interface AtlasImgItem {
  name: string;
  /** 子目录（相对分类根，posix），'' = 根层 */
  sub: string;
  rel: string;
  size: number;
  mtime: string | null;
  ext: string;
}

export interface AtlasListResult {
  game: string;
  label: string;
  cat: string;
  catLabel: string;
  list: AtlasImgItem[];
}

const Api = {
  catalog: '/admin/atlas-img/catalog',
  list: '/admin/atlas-img/list',
  /** 图片直出走 /guoba 前缀（与 defHttp 基址等价），token 走 query 便于 <img> 引用 */
  img: '/guoba/api/admin/atlas-img/img',
};

export function imgUrl(rel: string) {
  return `${Api.img}?rel=${encodeURIComponent(rel)}&token=${getToken() || ''}`;
}

export const atlasImgApi = {
  catalog: () => defHttp.get<AtlasCatalogResult>({ url: Api.catalog }),
  list: (game: string, cat: string) =>
    defHttp.get<AtlasListResult>({ url: Api.list, params: { game, cat } }),
};
