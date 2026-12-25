/**
 * 本地隔离预览：用 dist 静态产物 + 线上真实后端 API 跑新前端，完全不改动线上 server/static。
 * 用法：
 *   set PREVIEW_PORT=41739            (可选，默认 41739)
 *   set PREVIEW_UPSTREAM=http://127.0.0.1:2536   (可选)
 *   set PREVIEW_TOKEN_FILE=<含有效 guoba-access-token 的文件>  (可选；设置后代理 API 请求自动补鉴权头)
 *   npm run preview:live
 * 打开 http://127.0.0.1:41739/guoba/ 即可查看。预览结束后 Ctrl+C。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PREVIEW_PORT || 41739);
const UPSTREAM = process.env.PREVIEW_UPSTREAM || 'http://127.0.0.1:2536';
const BASE_PREFIX = process.env.PREVIEW_BASE_PREFIX || '/guoba';
const TOKEN_FILE = process.env.PREVIEW_TOKEN_FILE || '';

function readToken() {
  try {
    return TOKEN_FILE && fs.existsSync(TOKEN_FILE) ? fs.readFileSync(TOKEN_FILE, 'utf8').trim() : '';
  } catch {
    return '';
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function proxyToUpstream(req, res, bodyBuf) {
  const up = new URL(UPSTREAM);
  const headers = { ...req.headers, host: up.host };
  delete headers['accept-encoding']; // 简化代理，避免压缩体处理问题
  const tok = readToken();
  if (tok) {
    const cur = headers['guoba-access-token'];
    if (!cur || String(cur).length < 8) headers['guoba-access-token'] = tok;
  }
  if (bodyBuf && bodyBuf.length) headers['content-length'] = bodyBuf.length;
  const upReq = http.request(
    {
      protocol: up.protocol,
      hostname: up.hostname,
      port: up.port || (up.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: req.url,
      headers,
      timeout: 60000,
    },
    (upRes) => {
      const h = { ...upRes.headers };
      // 去掉 CSP 防拦截本机跨源预览限制（同源时本身无影响）
      delete h['content-security-policy'];
      res.writeHead(upRes.statusCode || 502, h);
      upRes.pipe(res);
    }
  );
  upReq.on('timeout', () => upReq.destroy(new Error('upstream timeout')));
  upReq.on('error', (e) => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, message: 'preview upstream error: ' + e.message }));
  });
  if (bodyBuf && bodyBuf.length) upReq.write(bodyBuf);
  upReq.end();
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  let pathname;
  try {
    pathname = decodeURIComponent(u.pathname);
  } catch {
    res.writeHead(400).end('bad path');
    return;
  }

  if (pathname === '/' || pathname === '') {
    res.writeHead(302, { location: BASE_PREFIX + '/' + u.search }).end();
    return;
  }
  if (!pathname.startsWith(BASE_PREFIX + '/') && pathname !== BASE_PREFIX) {
    proxyToUpstream(req, res, null);
    return;
  }

  const rel = pathname.slice(BASE_PREFIX.length).replace(/^\/+/, '');
  const isApi = /^(api|v2|v3)\//.test(rel) || rel === 'api';

  if (isApi || req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => proxyToUpstream(req, res, Buffer.concat(chunks)));
    return;
  }

  const full = path.resolve(DIST, rel || 'index.html');
  if (full.startsWith(DIST + path.sep) || full === DIST) {
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      if (path.basename(full).toLowerCase() === 'index.html') {
        const html = fs.readFileSync(full, 'utf8').replace(
          '<!--#GUO{PRELOAD_JS}BA#-->',
          `<script src="${BASE_PREFIX}/preload/_app.guoba.preload.js"></script>`
        );
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
        res.end(html);
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-cache' });
      fs.createReadStream(full).pipe(res);
      return;
    }
  }
  // dist 里没有的（如运行时生成的 lumi-cockpit 数据 / 后端动态接口）透传给上游
  proxyToUpstream(req, res, null);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[preview:live] serving ${DIST} at http://127.0.0.1:${PORT}${BASE_PREFIX}/ (API -> ${UPSTREAM}, token inject: ${readToken() ? 'yes' : 'no'})`);
});
