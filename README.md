# 荧崽管理后台（前端）

> TRSS-Yunzai Lumina 端（荧）的专属管理后台前端。起步于 Guoba-Plugin 前端，经过大量自研重构，如今已是**荧自己的后台系统**——不再跟随锅巴上游，只对 Lumina 端负责。
>
> 兼容说明：`/guoba` 路由、`guoba-access-token`、`guoba.support.js` 等仅作历史技术标识保留；本项目基于 [guoba-yunzai/guoba-plugin-web](https://github.com/guoba-yunzai/guoba-plugin-web) 二次开发，原始版权归上游作者所有。

![Vue](https://img.shields.io/badge/Vue-3.2-42b883) ![Vite](https://img.shields.io/badge/Vite-5-646cff) ![AntD](https://img.shields.io/badge/Ant%20Design%20Vue-3-1677ff)

## 它做了什么

不只是配置表单，而是一整套围绕「荧」的运营、记忆与商业授权工作台：

| 模块 | 能干什么 |
|---|---|
| **授权总控**（Vue 融合板块） | 按群期限/激活码/16 模块开关/252 插件开关管理出租授权；到期锁群（含 AI），只留运维通道；到期预警队列按到期紧迫度 × 活跃度排序，一键按建议档位发码并复制 |
| **记忆体检自动化** | 每日 21:30 自动生成体检日报，7 日趋势 + 8 指标基线 + 阈值告警与建议处置（一键补日报/重建摘要/老师审核/晚间自省），全部走带审计接口 |
| 荧 · 状态大屏 / 星图 / 生活页 | 实时三维状态、记忆星图独立页、生活与关系面板、可视化星系动画（`design/viz`） |
| 记忆域外挂页 | 原话证据回查、群记忆、召回、风格、关系、对话质量等独立页，免 build 热更新 |
| 群数据 / 用户数据 | 全群趋势、单群收发结构、活跃榜、数据新鲜度；用户维度消息量、收发占比 |
| 账号管理 / 游戏 UID | CK 状态与失效台账、UID 归属表、批量校验、失效清理、删除可恢复；UID 表直显 CK 列 |
| 数据管理 / 配置管理 | Redis 键与插件 data 文件浏览编辑（带备份与审计）；分组导航 + 双栏工作台 + 配置块折叠总控 |
| 插件管理 / 插件健康 | KPI 概览、作者/状态筛选、结构化表格、批量操作 |
| 登录 / 锁屏 / 异常页 | 统一设计语言，深浅双主题，403/404/500 不再是 antd 裸 `Result` |

所有页面**深浅双主题**，配色走一套设计令牌（`--g-*`），换主题不需要改组件；侧栏按 `meta.group` 分六组，新增菜单由后端自声明分组。

## 快速开始

```bash
# 前端开发
yarn install
yarn dev            # 前端热更新，代理到本地荧后台

# 构建 + 部署
npm run build
bash deploy-to-guoba.sh
```

构建流水线：`prepare-outdir.cjs`（自动把旧 `dist` 原子改名为 `.dist-trash-*`，绕开安全守卫的批量删除拦截）→ `vite build`（`vite.config.ts` 的 `lumiParityPlugin` 强制 `fallBackAPISources=[]` 并把 `build/lumi-body-inject.html` 注入 `</body>`）→ `postBuild.ts` 生成 `_app.config.js` → `verify-dist.cjs` 53 项产物守门（任一不过即禁止部署，可单独跑 `npm run verify:dist` 复检）。

`deploy-to-guoba.sh` 指向 `D:/trss-yunzai-lumina/plugins/Guoba-Plugin/server/static`：部署前暂存当前线上的非 dist 资产（`lumi-memory/*`、`lumi-cockpit/*` 含实时 json，所以 `lumi-memory` 刻意不放进 `public/`），替换 `dist` 后原样搬回，旧版备份成 `static.bak.<时间戳>`，并做入口 bundle、iframe 页与 HTTP 200 冒烟验收。**浏览器强刷生效，无需重启 Bot。**

> ⚠️ `VITE_PUBLIC_PATH` 必须保持 `/guoba`，否则静态资源 404。
>
> ⚠️ 后台与 Bot 共享端口 2536，地址是 `http://<IP>:2536/guoba/`。

## 目录介绍

### 顶层

```
YingPanel-Web/
├── build/                     # Vite 构建配置（purgeIconsOffline、styleImport 等插件）
├── docs/upstream/             # 历史变更日志（已归档，不再更新）
├── src/                       # 源码（见下方）
├── CHANGELOG.md               # 本项目的版本记录
├── FORK-NOTES.md              # 逐页实现说明 + 踩坑记录（最详细的文档）
└── deploy-to-guoba.sh         # 构建产物部署脚本（资产暂存 + 改名备份 + 冒烟验收）
```

### `src/` 源码

```
src/
├── design/                    # ★ 设计层（本项目最重要的一层）
│   ├── guoba-admin.less       #   全局令牌 --g-*（页面底/卡片/边框/文字/语义六色）
│   │                          #   + 布局外壳 + 暗色浮层接管
│   ├── guoba-modules.less     #   页面级模块样式（.db-* 工作台 / .gm-* 弹窗 / .g-card）
│   ├── viz/                   #   可视化引擎（星系粒子、调度器、registry）
│   ├── menuIcons.ts           #   菜单图标名白名单（离线图标按需收集，新增菜单要同步这里）
│   └── var/ index.less        #   上游 vben 原有的变量与入口（引入本项目的两个 less）
│
├── views/
│   ├── guoba/                 # ★ 后台页面（本项目的主战场）
│   │   ├── system/            #   后台数据模块
│   │   │   ├── lumi/          #     荧面板：LiveTab / LifeTab / MemoryTab / StarMapPage / ConsoleTab
│   │   │   ├── dashboard/     #     数据总览 /dashboard
│   │   │   ├── groups/        #     群数据 /groups
│   │   │   ├── users/         #     用户数据 /users
│   │   │   ├── uids/          #     游戏 UID /uid（含 CK 状态列）
│   │   │   ├── sign/          #     游戏签到 /sign
│   │   │   ├── data/          #     数据管理 /data（Redis 键 + 插件文件）
│   │   │   └── _shared/       #     共享组件（弹窗、空态、游戏图标）
│   │   ├── config/            #   配置管理 /config（双栏工作台 + 折叠总控）
│   │   ├── plugins/           #   插件管理 /plugins + 插件配置 /plugin/@/:name
│   │   │   └── extra-config/  #     喵喵帮助 v1 / v2
│   │   ├── home/  about/  v2/ #   首页 / 关于页 / 迁移页
│   │   └── login/             #   群聊登录入口 /ml/:code
│   │
│   └── sys/                   # 框架级页面（登录/锁屏/异常）
│       ├── login/             #   登录页（品牌区 + 登录卡 + 三步引导）
│       ├── lock/              #   锁屏（毛玻璃时钟 + 解锁面板）
│       ├── exception/         #   403 / 404 / 500
│       ├── iframe/            #   内嵌页容器
│       └── error-log/         #   错误日志（开发者调试页，不在菜单）
│
├── components/                # 业务组件（ErrorBoundary、VizCanvas、Guoba 弹窗等）
├── layouts/                   # 框架布局（六组侧栏 + 分组面包屑）
├── router/                    # 路由（菜单由后端 systemMenus.js 下发）
├── store/                     # Pinia 状态
├── api/                       # 接口封装
└── logics/                    # 应用初始化与错误守卫
```

> 另有不在打包产物内的线上资产：`plugins/Guoba-Plugin/data/boards/`（Vue 融合板块与独立板块页，如 `vue/license.js`）与 `server/static/lumi-memory/`（记忆域外挂页），改动强刷即生效。

### 约定速览

| 约定 | 说明 |
|---|---|
| 类名前缀 | 全局组件用 `g-`，后台工作台 `db-`，弹窗 `gm-`，页面特例用页面缩写（`pf-` 插件管理、`mh-` 喵喵帮助、`glf-` 登录表单） |
| 颜色 | 一律走 `--g-*` 令牌，**禁止硬编码**；深浅两套主题靠同一令牌切换 |
| 全局 less | 不能用 `:deep()`，它只允许出现在页面 scoped 样式里 |
| antd 组件 | `a-table` / `a-pagination` 未全局注册，用到必须显式 `import { Table, Pagination } from 'ant-design-vue'` |
| 新增菜单 | 后端 `systemMenus.js` 下发 + `menuIcons.ts` 同步图标名，缺图标会导致整批图标收集失败 |

## 文档与维护

- **[FORK-NOTES.md](./FORK-NOTES.md)** —— 逐页实现说明与踩过的坑
- **[CHANGELOG.md](./CHANGELOG.md)** —— 本项目的版本记录
- 本仓库已高度自研，**不再跟随锅巴上游前端合并**；改动攒批构建，部署后强刷即可。

## 许可

沿用上游 MIT License；本项目自研部分的版权归作者所有。
