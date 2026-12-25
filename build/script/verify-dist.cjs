/**
 * LUMI 构建产物守门（每次 npm run build 末尾自动执行）
 * 目的：防止历史「第 2 层 bundle 手补丁 / 第 3 层外挂资源」在源码重构或重新部署时被静默冲掉。
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(process.cwd(), 'dist');
let pass = 0;
const errors = [];
function check(name, ok, detail = '') {
  if (ok) {
    pass++;
    console.log(`  OK  ${name}`);
  } else {
    errors.push(`${name}${detail ? ': ' + detail : ''}`);
    console.log(`  FAIL ${name}${detail ? ' -> ' + detail : ''}`);
  }
}

console.log('[verify-dist] 检查构建产物完整性...');
check('dist 目录存在', fs.existsSync(dist));

const indexPath = path.join(dist, 'index.html');
const html = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
check('index.html 标题为荧 · LUMI', html.includes('<title>荧 · LUMI</title>'));
check('index.html 保留 PRELOAD_JS 注入占位（服务端 ConfigPreload 依赖）', html.includes('<!--#GUO{PRELOAD_JS}BA#-->'));
check('index.html 保留 chunk 熔断自愈', html.includes('__lumi_chunk_heal'));
check('index.html 保留白屏巡检自愈', html.includes('__lumi_blank_heal_at'));
check('index.html 保留构建标记角标脚本', html.includes('__lumi_build_badge__'));

const bodyRefs = [
  '/guoba/lumi-memory/life-enhance.css',
  '/guoba/lumi-memory/life-enhance.js',
  '/guoba/lumi-memory/readability.css',
  '/guoba/lumi-memory/tabnav.css',
  '/guoba/lumi-memory/tabnav.js',
  '/guoba/lumi-memory/nav-system.css',
  '/guoba/lumi-memory/nav-system.js',
  '/guoba/lumi-memory/menu-rename.js',
  '/guoba/lumi-memory/hero-cards.css',
  '/guoba/lumi-memory/hero-cards.js',
  '/guoba/lumi-memory/growth-badge.css',
  '/guoba/lumi-memory/growth-badge.js',
  '/guoba/lumi-memory/section-cards.css',
  '/guoba/lumi-memory/life-refactor.css',
  '/guoba/lumi-memory/life-refactor.js',
  '/guoba/lumi-memory/overview-perf.js',
  '/guoba/lumi-memory/scheduler-fix.css',
  '/guoba/lumi-memory/users-redesign.css',
  '/guoba/lumi-memory/help-panel-override.css',
  '/guoba/lumi-memory/help-panel-override.js',
];
for (const ref of bodyRefs) {
  check(`index.html 引用 ${ref}`, html.includes(ref));
}

// YingPanel-Web 架构：lumi-memory 不放进 public/dist，由 deploy-to-guoba.sh 部署时保留线上目录。
// 这里校验部署目标（或 dist）里的实际外挂文件齐全，避免引用了线上却没有的文件。
const liveStatic = process.env.LUMI_STATIC_DIR || 'D:/trss-yunzai-lumina/plugins/Guoba-Plugin/server/static';
const memDir = fs.existsSync(path.join(dist, 'lumi-memory'))
  ? path.join(dist, 'lumi-memory')
  : path.join(liveStatic, 'lumi-memory');
const mustMemFiles = [
  'groups.html', 'weibo.html', 'evidence.html', 'quality.html', 'recall.html',
  'daily.html', 'agency.html', 'forget.html', 'rp.html', 'styles.html', 'who.html',
  'theme.css', 'theme-sync.js', 'help-bg.webp', 'menu-rename.js', 'nav-system.js',
];
check('lumi-memory 目录存在（dist 或线上 static）', fs.existsSync(memDir), memDir);
for (const f of mustMemFiles) {
  check(`lumi-memory/${f} 已就绪`, fs.existsSync(path.join(memDir, f)));
}

const cfgPath = path.join(dist, '_app.config.js');
const cfgJs = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, 'utf8') : '';
check('_app.config.js 使用 LUMIWEB 配置键', cfgJs.includes('__PRODUCTION__LUMIWEB__CONF__'));
check('_app.config.js API 指向 /guoba/api', cfgJs.includes('"/guoba/api"'));

check('静态图片 21ae6624.webp 在包内',
  fs.existsSync(path.join(dist, 'resource/img/21ae6624.webp')));

// 读构建后的 JS / CSS 检查运行期补丁
const assetsDir = path.join(dist, 'assets');
const assets = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
let jsAll = '';
let cssAll = '';
for (const f of assets) {
  const p = path.join(assetsDir, f);
  if (!fs.statSync(p).isFile()) continue;
  if (f.endsWith('.js')) jsAll += fs.readFileSync(p, 'utf8') + '\n';
  if (f.endsWith('.css')) cssAll += fs.readFileSync(p, 'utf8') + '\n';
}
check('Iconify 外部图标源兜底已置空（fallBackAPISources=[]）', /fallBackAPISources\s*=\s*\[\]/.test(jsAll));
check('CSS 覆盖已入包：DriftCard 12-02 卡片', cssAll.includes('.dr__block') && cssAll.includes('--g-card-bg'));
check('CSS 覆盖已入包：LifeTab 双栏比例', cssAll.includes('minmax(0,1.4fr)') && cssAll.includes('minmax(0,1fr)'));
check('CSS 覆盖已入包：HelpPanel Lumina 三列网格', cssAll.includes('grid-template-columns:repeat(3,minmax(0,1fr))') || cssAll.includes('repeat(3, minmax(0, 1fr))'));
check('CSS 覆盖已入包：MemoryHero v2 token 卡片', cssAll.includes('font-variant-numeric:tabular-nums') || cssAll.includes('font-variant-numeric: tabular-nums'));
check('CSS 覆盖已入包：Gallery 立绘 210px 定高', /210px/.test(cssAll));
check('CSS 覆盖已入包：登录页隐藏圆徽', cssAll.includes('.db-login__mark') && cssAll.includes('display:none'));

console.log(`[verify-dist] ${pass} pass, ${errors.length} fail`);
if (errors.length) {
  console.error('[verify-dist] 产物不完整，禁止部署：\n - ' + errors.join('\n - '));
  process.exit(1);
}
