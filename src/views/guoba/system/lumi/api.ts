import { defHttp } from '/@/utils/http/axios';
import { usePermissionStore } from '/@/store/modules/permission';

/**
 * <img>/<iframe>/<video> 带不上 Authorization header，只能把 token 放 query。
 * 用短时效的 liteToken（启动期生成、仅放行只读静态资源白名单）而非完整 JWT，
 * 避免长期凭据泄漏到浏览器历史 / 代理日志 / Referer。
 */
function liteToken(): string {
  return usePermissionStore().liteToken || '';
}

/** 荧（lumi）面板接口封装 —— 除群主动开口开关外只读 */
const enum LumiApi {
  overview = '/admin/lumi/overview',
  info = '/admin/lumi/info',
  stats = '/admin/lumi/stats',
  bot = '/admin/lumi/bot',
  friend = '/admin/lumi/friend',
  group = '/admin/lumi/group',
  messages = '/admin/lumi/messages',
  metrics = '/admin/lumi/metrics',
  memory = '/admin/lumi/memory',
  memoryFact = '/admin/lumi/memory/fact',
  memoryLoop = '/admin/lumi/memory/loop',
  memoryGallery = '/admin/lumi/memory/gallery',
  memoryPortraitSave = '/admin/lumi/memory/portrait/save',
  memoryReferenceSave = '/admin/lumi/memory/reference/save',
  memoryStickerUpload = '/admin/lumi/memory/sticker/upload',
  memoryStickerCaption = '/admin/lumi/memory/sticker/caption',
  memoryStickerDelete = '/admin/lumi/memory/sticker/delete',
  // 图片本体不走 defHttp：<img> 带不上鉴权头，token 放 query（与图库 atlas-img 同一做法）
  memoryMedia = '/guoba/api/admin/lumi/memory/media',
  // 房间页（自包含 html，iframe 加载，token 走 query 同图库）
  memoryRoom = '/guoba/api/admin/lumi/memory/room',
  live = '/admin/lumi/live',
  diary = '/admin/lumi/diary',
  diarySave = '/admin/lumi/diary/save',
  drift = '/admin/lumi/drift',
  driftAction = '/admin/lumi/drift/action',
  day = '/admin/lumi/day',
  life = '/admin/lumi/life',
  longterm = '/admin/lumi/longterm',
  proactiveGroup = '/admin/lumi/proactive-group',
  gateUser = '/admin/lumi/gate-user',
  gateGroup = '/admin/lumi/gate-group',
  proactiveUser = '/admin/lumi/proactive-user',
}

export interface LumiCheck {
  key: string;
  label: string;
  level: 'ok' | 'warn' | 'error';
  detail: string;
}

export interface LumiChainItem {
  tag: string;
  baseUrl: string;
  model: string;
  keyed: boolean;
}

export interface LumiNamed {
  id: string;
  name: string;
}

/** 补读队列：两个都是「对方说了、当时没接上」的消息（只数 TTL 内还认的回来的） */
export interface LumiBacklog {
  pending: { items: number; peers: number };
  unread: { items: number; peers: number };
}

/** 主动开口状态（proactive.json） */
export interface LumiProactive {
  enabled: boolean;
  windowStart: number;
  windowEnd: number;
  dailyMax: number;
  sent: number;
  remaining: number;
  isToday: boolean;
  lastPeer: string;
  lastName: string;
  lastAt: number;
}

export interface LumiOverview {
  checks: LumiCheck[];
  cfg: {
    name: string;
    enabled: boolean;
    owner: string;
    ownerName: string;
    dataDir: string;
    dirOk: boolean;
    dirWritable: boolean;
    groupWake: string;
    wakeProbability: number;
    delivery: string;
    maxChars: number;
    historyLimit: number;
    temperature: number;
    maxTokens: number;
  };
  gate: {
    users: string[];
    groups: string[];
    usersDetail: LumiNamed[];
    groupsDetail: LumiNamed[];
  };
  llm: { chain: LumiChainItem[] };
  counts: {
    friends: number;
    groups: number;
    peers: number;
    privatePeers: number;
    groupPeers: number;
    facts: number;
    loops: number;
    stickers: number;
  };
  budget: {
    days: Array<{ day: string; tokens: number; calls: number }>;
    used: number;
    limit: number;
    ratio: number;
    mode: 'normal' | 'short' | 'stop';
    calls: number;
  };
  /** 补读队列（pending / unread） */
  backlog?: LumiBacklog;
  /** 主动开口今天的状态 */
  proactive?: LumiProactive;
  /** 日记摘要（正文走 /diary） */
  diary?: LumiDiaryBrief;
  /** 副库摘要（正文走 /longterm） */
  longterm?: LumiLongtermBrief;
  /** 告状积压与群动静开关 */
  notify?: LumiNotify;
}

/** 一条没送出去的告状（notify.js 发不出去时留在 reports.json） */
export interface LumiReportItem {
  scene: string;
  groupName: string;
  peerId: string;
  quote: string;
  score: number;
  at: number;
}

export interface LumiNotify {
  /** 告状通道：private / group / off */
  channel: string;
  /** TTL 内还剩几条没送出去 */
  pending: number;
  /** 文件里总共几条（含过期） */
  total: number;
  ttlDays: number;
  max: number;
  items: LumiReportItem[];
  /** 私聊时「顺便看一眼群里」的开关 */
  ambient: { enabled: boolean; hours: number; groups: number; lines: number };
}

/** 日记摘要 */
export interface LumiDiaryBrief {
  enabled: boolean;
  total: number;
  keepDays: number;
  injectDays: number;
  minMessages: number;
  from: string;
  to: string;
  label: string;
  lastAt: number;
}

/** 副库（长期记忆）摘要 */
export interface LumiLongtermBrief {
  enabled: boolean;
  total: number;
  peers: number;
  bytes: number;
  reasons: LumiLongtermReasons;
  sampled: boolean;
  counted: number;
  lastAt: number;
}

export interface LumiLongtermReasons {
  evicted: number;
  dropped: number;
  pinned: number;
  other: number;
}

export interface LumiFriend {
  id: string;
  name: string;
  remark: string;
  nickname: string;
  inWhitelist: boolean;
  isOwner: boolean;
  /** 是否进私聊白名单（gate.users）—— 即「AI 开启」 */
  aiOn: boolean;
  /** 是否会被主动开口找话（proactive.users，名单空时默认全开） */
  proactiveOn: boolean;
}

export interface LumiGroup {
  id: string;
  name: string;
  memberCount: number;
  inWhitelist: boolean;
  /** 是否进群白名单（gate.groups）—— 即「AI 开启」 */
  aiOn: boolean;
  /** 全局开关 + 本群点名，两个都满足才为 true */
  proactiveOn: boolean;
}

export interface LumiInfo {
  friends: LumiFriend[];
  groups: LumiGroup[];
  owner: string;
  gate: { users: string[]; groups: string[] };
  /** 主动开口的全局开关与逐群 / 逐人名单（前端据此提示「全局关着」） */
  proactive?: { enabled: boolean; groups: string[]; users: string[]; usersEmpty: boolean };
  missing: { users: string[]; groups: string[] };
  dataDir: string;
}

/** POST /proactive-group 的返回 */
export interface LumiProactiveGroupResult {
  id: string;
  enabled: boolean;
  groups: string[];
  backup: string;
}

/** 通用列表开关（gate.users / gate.groups / proactive.users / proactive.groups）的返回 */
export interface LumiListResult {
  id: string;
  enabled: boolean;
  list: string[];
  backup: string;
}

export interface LumiAffinity {
  id: string;
  name: string;
  score: number;
  level: number;
  label: string;
  tone: string;
  todayGain: number;
  isOwner: boolean;
}

export interface LumiPeer {
  peer: string;
  scene: string;
  name: string;
  messages: number;
  lastAt: number;
  facts: number;
  loops: number;
}

export interface LumiCard {
  peer: string;
  name: string;
  items: Array<{ k: string; v: string; t: string; importance: number; pinned: boolean }>;
}

export interface LumiLoop {
  peer: string;
  name: string;
  v: string;
  due: string;
  at: number;
}

export interface LumiDigest {
  peer: string;
  name: string;
  days: Array<{ day: string; label: string; text: string; n: number }>;
}

export interface LumiRecent {
  peer: string;
  name: string;
  rows: Array<{ role: 'user' | 'assistant'; who: string; text: string; t: number }>;
}

export interface LumiStats {
  affinity: LumiAffinity[];
  peers: LumiPeer[];
  cards: LumiCard[];
  loops: LumiLoop[];
  digests: LumiDigest[];
  recent: LumiRecent[];
  usage: Array<{ day: string; tokens: number; calls: number }>;
}

/** ---------------- 获取信息：bot / 好友 / 群 / 会话 ---------------- */

export interface LumiBotAccount {
  uin: string;
  name: string;
  avatar: string;
  adapter: string;
  version: string;
  onlineSince: number;
  uptimeMs: number;
  friends: number;
  groups: number;
}

export interface LumiBot {
  online: boolean;
  bots: LumiBotAccount[];
  owner: string;
  ownerName: string;
  friends: number;
  groups: number;
  gate: { users: number; groups: number; usersMissing: number; groupsMissing: number };
  cfg: {
    name: string;
    enabled: boolean;
    groupWake: string;
    wakeProbability: number;
    delivery: string;
    historyLimit: number;
    maxChars: number;
  };
  proactive: { enabled: boolean; scenes: string[]; groups: string[]; dailyMax: number; window: string };
}

export interface LumiMsg {
  role: 'user' | 'assistant';
  who: string;
  text: string;
  t: number;
}

export interface LumiFactor {
  k: string;
  v: string;
  t: string;
  importance: number;
  pinned: boolean;
}

export interface LumiLoopItem {
  v: string;
  due: string;
  at: number;
}

export interface LumiDigestDay {
  day: string;
  label: string;
  text: string;
  n: number;
}

export interface LumiAffinityInfo {
  recorded: boolean;
  score: number;
  level: number;
  label: string;
  tone: string;
  todayGain: number;
}

export interface LumiSession {
  messages: number;
  lastAt: number;
}

export interface LumiFriendDetail {
  scene: 'private';
  peer: string;
  id: string;
  found: boolean;
  name: string;
  remark: string;
  nickname: string;
  avatar: string;
  isOwner: boolean;
  inWhitelist: boolean;
  /** 是否进私聊白名单（gate.users）—— 即「AI 开启」 */
  aiOn: boolean;
  /** 是否会被主动开口找话（proactive.users，名单空时默认全开） */
  proactiveOn: boolean;
  /** names.json 里缓存的名字（bot.fl 拿不到时才有用） */
  cachedName: string;
  /** 历史别名，改过群名片也认得出是同一个人 */
  aliases: string[];
  aliasesAt: number;
  affinity: LumiAffinityInfo;
  facts: LumiFactor[];
  loops: LumiLoopItem[];
  turns: number;
  digest: LumiDigestDay[];
  session: LumiSession | null;
  recent: LumiMsg[];
}

export interface LumiGroupMember {
  id: string;
  name: string;
  isOwner: boolean;
}

export interface LumiGroupDetail {
  scene: 'group';
  peer: string;
  id: string;
  found: boolean;
  name: string;
  memberCount: number;
  inWhitelist: boolean;
  /** 是否进群白名单（gate.groups）—— 即「AI 开启」 */
  aiOn: boolean;
  proactiveOn: boolean;
  /** 全局开关；false 时单群开关点了也不会生效 */
  proactiveEnabled: boolean;
  cachedName: string;
  aliases: string[];
  aliasesAt: number;
  groupWake: string;
  wakeProbability: number;
  members: LumiGroupMember[];
  memberTotal: number;
  facts: LumiFactor[];
  loops: LumiLoopItem[];
  digest: LumiDigestDay[];
  session: LumiSession | null;
  recent: LumiMsg[];
}

export interface LumiMessages {
  peer: string;
  name: string;
  rows: LumiMsg[];
  hasMore: boolean;
  total: number;
}

/** ---------------- 可视化：metrics / live ---------------- */

export interface LumiModelRow {
  model: string;
  tokens: number;
  calls: number;
  pct?: number;
  tags: Record<string, number>;
}

export interface LumiUsageDay {
  day: string;
  tokens: number;
  calls: number;
}

export interface LumiMetrics {
  at: number;
  usage: {
    days: LumiUsageDay[];
    used: number;
    calls: number;
    limit: number;
    ratio: number;
    mode: 'normal' | 'short' | 'stop';
    models: LumiModelRow[];
    modelsToday: LumiModelRow[];
    tags: Array<{ tag: string; calls: number }>;
    fallback: number;
  };
  messages: {
    total: number;
    avgChars: number;
    avgPerPeer: number;
    byDay: Array<{ day: string; count: number }>;
    byHour: Array<{ hour: number; count: number }>;
    top: Array<{ peer: string; name: string; scene: string; count: number; lastAt: number }>;
  };
  scenes: { private: number; group: number };
  affinity: {
    total: number;
    avg: number;
    buckets: Array<{ label: string; count: number }>;
    top: Array<{ id: string; name: string; score: number; level: number; label: string; todayGain: number; isOwner: boolean }>;
  };
  memory: {
    facts: number;
    loops: number;
    turns: number;
    digestDays: number;
    cards: Array<{ peer: string; name: string; count: number }>;
    funnel: { rounds: number; keep: number; loops: number; closed: number; drop: number };
  };
  stickers: { total: number; today: number };
  relation: {
    friends: number;
    groups: number;
    gateUsers: number;
    gateGroups: number;
    missingUsers: number;
    missingGroups: number;
  };
  llm: { chain: LumiChainItem[] };
}

export interface LumiLive {
  at: number;
  online: boolean;
  uptimeMs: number;
  todayTokens: number;
  todayCalls: number;
  ratio: number;
  mode: 'normal' | 'short' | 'stop';
  peers: number;
  lastAt: number;
  stickersToday: number;
  models: LumiModelRow[];
}

/** ---------------- 副库：日记 / 长期记忆 ---------------- */

/** 日记（第一人称，一天一条，次日补写昨天） */
export interface LumiDiaryDay {
  /** YYYYMMDD */
  day: string;
  /** 10月24日 */
  label: string;
  text: string;
  at: number;
  chars: number;
}

export interface LumiDiary {
  at: number;
  enabled: boolean;
  minMessages: number;
  injectDays: number;
  keepDays: number;
  total: number;
  from: string;
  to: string;
  chars: number;
  avgChars: number;
  lastAt: number;
  /** 新的在前 */
  days: LumiDiaryDay[];
  /** 昨天（YYYYMMDD） */
  yesterday: string;
  /** 昨天那篇写好没——她写的是「昨天」，今天这本本来就该是空的 */
  yesterdayWritten: boolean;
}

/** 今天：她这一天怎么过的（生活层日志） */
export interface LumiLife {
  at: number;
  day: string;
  plan: {
    items: Array<{ from: number; to: number; what: string; note: string; now: boolean }>;
    doing: { from: number; to: number; what: string; note: string } | null;
    /** 这几条是她自己排的（true）还是程序抽的（false） */
    self?: boolean;
    /** 她排的时候给的理由 */
    why?: string;
    /** 她自己去搜的关键词 */
    query?: string;
    /** 休息日她挑的书 */
    book?: string;
    /** 最近一次排计划的结果码：ok / bad-course / llm-failed … */
    lastResult?: string;
    /** 今天是什么日子：normal / light（减负）/ reset（重置） */
    mode?: 'normal' | 'light' | 'reset';
    /** 为什么是减负/重置日（normal 时为空） */
    reason?: string;
  };
  study: {
    days: Array<{ day: string; topic?: string; title?: string; learned: string; source?: string; url?: string }>;
  };
  wish: Array<{ id?: string; v: string; why?: string; at?: number }>;
  world: {
    today: { replied: number; noReply: number };
    recent: Array<{ at: number; kind: string; mine: string }>;
  };
  selftime: Array<{ at: number; from?: string; to?: string; line?: string }>;
  topics: Array<{ cat: string; w: number; at: number }>;
  /** 兴趣：实刷（taste.json 视频口径，占比合计 100%）与设定（config.video.interests）对照 */
  interest: {
    at: number;
    windowDays: number;
    halfLife: number;
    rows: number;
    classified: number;
    items: Array<{ topic: string; share: number; n: number; pm: number }>;
    set: Array<{ name: string; share: number; n: number }>;
    never: string[];
    learned: Array<{ cat: string; w: number; at: number }>;
  };
  /** 她最近刷到的（轻量入口，全量在记忆页「她刷了啥」）：最近 3 条 */
  watch: Array<{ v: string; title?: string; source: string; url?: string; at: number; content?: string; why?: string; day?: string; used?: boolean }>;
  /** 在读：reading.json 的真实进度 + 她写下的原话（没书时 title 为空，只给书架数量） */
  reading: {
    title: string;
    author: string;
    why: string;
    chars: number;
    offset: number;
    pct: number;
    chunks: number;
    startedAt: number;
    lastAt: number;
    lines: Array<{ at: number; line: string }>;
    dropped: number;
    finished: number;
    shelfCount: number;
    shelfNames: string[];
  };
  mood: {
    /** 底子：一天算一次，跟发生过什么无关的那层 */
    base: { day: string; valence: number; note: string; parts: any[] } | null;
    /** 此刻：被对话打出来的，6h 半衰期衰减回底子 */
    now?: { valence: number; cause: string; at: number };
    /** 最近 7 天每天最后一个值 */
    trend?: Array<{ day: string; v: number }>;
  };
  /** 她的作品：atlas 目录里最新那张图（没有就是 null，前端不画入口） */
  atlas: {
    book: string;
    nodes: number;
    met: number;
    edges: number;
    pct: number;
    at: number;
    url: string;
  } | null;
}

export interface LumiDay {
  at: number;
  day: string;
  /** 她说了几句 */
  mine: number;
  /** 对方说了几句 */
  theirs: number;
  peers: number;
  first: number;
  last: number;
  proactive: {
    sent: number;
    last: { hit: boolean; drop: string; text: string } | null;
  };
  greet: { morning: boolean; night: boolean };
  /** 今天为什么安静（说了话就是空串） */
  quiet: string;
}

/** 说法演化：她养成的说话习惯（生效中）+ 待批准的提案 */
export interface LumiDriftItem {
  id: string;
  kind: 'wording' | 'length';
  text: string;
  why: string;
  at: number;
  /** 支撑这条说法的原话（已在原文里核对过） */
  evidence: string[];
}

export interface LumiDrift {
  at: number;
  /** 上次复盘时间 */
  last: number;
  /** 最多同时生效几条 */
  max: number;
  traits: LumiDriftItem[];
  items: LumiDriftItem[];
}

export interface LumiLongtermRow {
  k: string;
  v: string;
  importance: number;
  reason: 'evicted' | 'dropped' | 'pinned' | string;
  day: string;
  at: number;
}

export interface LumiLongtermFile {
  file: string;
  peer: string;
  scene: 'private' | 'group';
  id: string;
  groupId: string;
  name: string;
  group: string;
  bytes: number;
  /** 精确条数（按换行数） */
  rows: number;
  /** 实际解析到的条数（文件大了就只有尾部一截） */
  counted: number;
  /** 是否只统计了尾部 */
  sampled: boolean;
  reasons: LumiLongtermReasons;
  lastDay: string;
  lastAt: number;
  sample: LumiLongtermRow[];
}

export interface LumiLongtermRecent extends LumiLongtermRow {
  peer: string;
  name: string;
  group: string;
  scene: 'private' | 'group';
}

export interface LumiLongterm {
  at: number;
  enabled: boolean;
  total: number;
  peers: number;
  bytes: number;
  reasons: LumiLongtermReasons;
  sampled: boolean;
  counted: number;
  lastAt: number;
  files: LumiLongtermFile[];
  recent: LumiLongtermRecent[];
}

/** 记忆体检：覆盖率、产出率、星图门槛（只读，来自 profile.json） */
export interface LumiMemoryHealth {
  at: number;
  peers: { total: number; withMemory: number; empty: number; pct: number };
  facts: { total: number; avgPerPeer: number };
  loops: { total: number };
  rel: { total: number };
  turns: number;
  messages: { total: number; perFact: number };
  days: number;
  perDay: number;
  kinds: { k: string; n: number }[];
  threshold: {
    facts: { now: number; target: number };
    days: { now: number; target: number };
    linked: { now: number; target: number };
  };
  rows: { peer: string; name: string; facts: number; loops: number; rel: number; lastAt: number }[];
  /** 原话层与证据健康（12 月新增：可回查原话/抽取空转/事实出处/群摘要覆盖） */
  evidence?: {
    raw: { sessions: number; messages: number; bytes: number };
    extract: { logTotal: number; empty: number; emptyRate: number };
    source: { withSource: number; unverified: number; rate: number };
    groups: { digests: number };
  };
}

/** 记忆星图：人 / 事实 / 未完的事，两类边（归属 owns、同话题 topic） */
export interface LumiMemoryGraph {
  at: number;
  categories: string[];
  nodes: {
    id: string;
    name: string;
    category: number;
    value: number;
    symbolSize: number;
    raw?: { peer: string; k: string; v: string; importance: number; pinned: boolean };
  }[];
  links: { source: string; target: string; value: number; kind: 'owns' | 'topic' }[];
}

/** 改一条事实：action 决定是改文案、钉住还是删除 */
/** 她的表情包与立绘清单（图片本体走 memoryMedia） */
export interface LumiGallery {
  stickers: { file: string; caption: string; size: number }[];
  portrait: { file: string; size: number } | null;
  count: number;
}

export interface LumiFactEdit {
  peer: string;
  k: string;
  /** 定位用：这条事实原来的文案（同类可能有多条，光 k 认不出） */
  oldV?: string;
  v?: string;
  importance?: number;
  pinned?: boolean;
  action?: 'update' | 'pin' | 'unpin' | 'delete';
}

export const lumiApi = {
  overview: () => defHttp.get<LumiOverview>({ url: LumiApi.overview }),
  info: () => defHttp.get<LumiInfo>({ url: LumiApi.info }),
  stats: () => defHttp.get<LumiStats>({ url: LumiApi.stats }),
  /** 她的内在状态：心境 / 习惯 / 自省（GET /admin/lumi/self） */
  self: () => defHttp.get<{ mood: any; habits: any[]; reflection: any }>({ url: '/admin/lumi/self' }),
  bot: () => defHttp.get<LumiBot>({ url: LumiApi.bot }),
  friend: (id: string) => defHttp.get<LumiFriendDetail>({ url: LumiApi.friend, params: { id } }),
  group: (id: string) => defHttp.get<LumiGroupDetail>({ url: LumiApi.group, params: { id } }),
  messages: (peer: string, limit = 60, before = 0) => defHttp.get<LumiMessages>({ url: LumiApi.messages, params: { peer, limit, before } }),
  metrics: () => defHttp.get<LumiMetrics>({ url: LumiApi.metrics }),
  memory: () => defHttp.get<{ health: LumiMemoryHealth; graph: LumiMemoryGraph }>({ url: LumiApi.memory }),
  saveFact: (body: LumiFactEdit) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryFact, data: body }),
  loopCall: (body: { peer: string; v: string; action: string }) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryLoop, data: body }),
  gallery: () => defHttp.get<LumiGallery>({ url: LumiApi.memoryGallery }),
  savePortrait: (dataUrl: string) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryPortraitSave, data: { dataUrl } }),
  saveReference: (dataUrl: string) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryReferenceSave, data: { dataUrl } }),
  uploadSticker: (dataUrl: string, caption: string) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryStickerUpload, data: { dataUrl, caption } }),
  setStickerCaption: (file: string, caption: string) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryStickerCaption, data: { file, caption } }),
  deleteSticker: (file: string) => defHttp.post<{ ok: boolean }>({ url: LumiApi.memoryStickerDelete, data: { file } }),
  live: () => defHttp.get<LumiLive>({ url: LumiApi.live }),
  diary: (limit = 60) => defHttp.get<LumiDiary>({ url: LumiApi.diary, params: { limit } }),
  drift: () => defHttp.get<LumiDrift>({ url: LumiApi.drift }),
  day: () => defHttp.get<LumiDay>({ url: LumiApi.day }),
  /** 生活：计划/上课/心事/世界反馈/自我时间线/话题偏好/心情底子 */
  life: () => defHttp.get<LumiLife>({ url: LumiApi.life }),
  driftAction: (body: { id: string; action: 'approve' | 'reject' }) => defHttp.post<{ ok: boolean }>({ url: LumiApi.driftAction, data: body }),
  saveDiary: (body: { day: string; text: string }) => defHttp.post<{ ok: boolean }>({ url: LumiApi.diarySave, data: body }),
  longterm: (limit = 24) => defHttp.get<LumiLongterm>({ url: LumiApi.longterm, params: { limit } }),
  /** 单个群的主动开口开关（唯一的写接口，改的是 config.override.yaml） */
  setProactiveGroup: (id: string, enabled: boolean) => defHttp.post<LumiProactiveGroupResult>({ url: LumiApi.proactiveGroup, data: { id, enabled } }),
  /** 好友 AI 开启（gate.users 白名单） */
  setGateUser: (id: string, enabled: boolean) => defHttp.post<LumiListResult>({ url: LumiApi.gateUser, data: { id, enabled } }),
  /** 群 AI 开启（gate.groups 白名单） */
  setGateGroup: (id: string, enabled: boolean) => defHttp.post<LumiListResult>({ url: LumiApi.gateGroup, data: { id, enabled } }),
  /** 好友主动开口（proactive.users） */
  setProactiveUser: (id: string, enabled: boolean) => defHttp.post<LumiListResult>({ url: LumiApi.proactiveUser, data: { id, enabled } }),
  /** 控制台：读合并后的运行配置（安全子集） */
  consoleConfig: () => defHttp.get<Record<string, any>>({ url: '/admin/lumi/config' }),
  /** 控制台：保存配置（白名单键，config.override.yaml 热重载 2s 生效） */
  saveConsoleConfig: (patch: Record<string, any>) => defHttp.post<{ ok: boolean; applied: string[]; skipped?: string[] }>({ url: '/admin/lumi/config/save', data: patch }),
  /** 控制台：受控重启（延迟退出，pm2 自动拉起） */
  restartBot: () => defHttp.post<{ ok: boolean }>({ url: '/admin/lumi/restart' }),
};

/** 表情包 / 立绘的图片地址：用 liteToken 放 query，<img> 才带得上鉴权 */
export function memoryMediaUrl(kind: 'sticker' | 'portrait' | 'reference', file: string) {
  return `${LumiApi.memoryMedia}?kind=${kind}&file=${encodeURIComponent(file)}&token=${liteToken()}`;
}

/** 房间页地址：用 liteToken 放 query，<iframe> 带不上鉴权头 */
export function memoryRoomUrl() {
  return `${LumiApi.memoryRoom}?token=${liteToken()}`;
}
