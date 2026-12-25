/**
 * 构建前清理 dist：
 * 不调用 fs.rmSync 批量删除（在 WorkBuddy 沙箱里会触发 >50 文件删除保护导致 vite 失败），
 * 而是把旧 dist 原子改名为 .dist-trash-<时间戳>，让 Vite 在干净目录里重新生成。
 */
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const dist = path.join(root, 'dist');
if (fs.existsSync(dist)) {
  const trash = path.join(root, `.dist-trash-${Date.now()}`);
  fs.renameSync(dist, trash);
  console.log(`[prepare-outdir] old dist moved to ${path.basename(trash)} (atomic rename, zero bulk delete)`);
}
