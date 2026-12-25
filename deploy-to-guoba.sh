#!/usr/bin/env bash
# 部署前端产物到 YingPanel（荧后台）的静态目录 server/static
# 用法：bash deploy-to-guoba.sh
# 2026-12-26: 不再依赖已废弃旧端路径；部署前暂存当前 static 的 lumi-memory / lumi-cockpit，
#             替换 dist 后原样搬回（含运行时 json），并做部署后冒烟验收。
set -euo pipefail

FORK_DIR="$(cd "$(dirname "$0")" && pwd)"
STATIC="D:/trss-yunzai-lumina/plugins/Guoba-Plugin/server/static"
BASE_URL="http://127.0.0.1:2536/guoba"

if [ ! -d "$FORK_DIR/dist" ]; then
  echo "✗ dist 不存在，请先执行: npm run build"
  exit 1
fi
if [ ! -d "$STATIC" ]; then
  echo "✗ 找不到锅巴静态目录: $STATIC"
  exit 1
fi

# 部署前把线上非 dist 资产整体暂存（运行时 json 会持续更新，必须取当前 static 而非旧备份）
# 注：宿主 safe-delete 守卫禁止清理 /tmp 映射路径，暂存副本（<1MB）保留在系统临时目录
STAGE="$(mktemp -d)"
cleanup() { :; }
trap cleanup EXIT
for extra in lumi-memory lumi-cockpit; do
  if [ -d "$STATIC/$extra" ]; then
    cp -r "$STATIC/$extra" "$STAGE/$extra"
  fi
done

# 用改名代替批量删除（避免一次性删大量文件），同时天然完成备份
BACKUP="${STATIC}.bak.$(date +%Y%m%d-%H%M%S)"
mv "$STATIC" "$BACKUP"
mkdir -p "$STATIC"
cp -r "$FORK_DIR/dist/." "$STATIC/"

# 原样搬回非 dist 资产
for extra in lumi-memory lumi-cockpit; do
  if [ -d "$STAGE/$extra" ]; then
    cp -r "$STAGE/$extra" "$STATIC/$extra"
    echo "  → $extra 已从当前线上资产保留（未依赖旧端路径）"
  fi
done
echo "✓ 已备份旧版本: $BACKUP"
echo "✓ 部署完成 -> $STATIC"

# ── 部署后冒烟验收 ──
fail=0
MAIN_JS="$(grep -oE 'assets/index\.[A-Za-z0-9_-]+\.js' "$STATIC/index.html" | head -n 1 || true)"
if [ -z "$MAIN_JS" ] || [ ! -f "$STATIC/$MAIN_JS" ]; then
  echo "✗ 冒烟失败: 入口主 bundle 缺失 ($MAIN_JS)"
  fail=1
else
  echo "✓ 入口 bundle: $MAIN_JS"
fi
for f in lumi-memory/evidence.html lumi-memory/groups.html lumi-memory/recall.html \
         lumi-cockpit/atlas.html lumi-cockpit/works.html \
         lumi-cockpit/assets/lumi_data.json lumi-cockpit/assets/status.json; do
  if [ ! -f "$STATIC/$f" ]; then
    echo "✗ 冒烟失败: 缺少 $f"
    fail=1
  fi
done
if command -v curl >/dev/null 2>&1; then
  for p in "/" "/lumi-memory/evidence.html" "/lumi-cockpit/atlas.html"; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "${BASE_URL}${p}" || true)"
    if [ "$code" != "200" ]; then
      echo "✗ 冒烟失败: HTTP $code ${BASE_URL}${p}"
      fail=1
    else
      echo "✓ HTTP 200 ${BASE_URL}${p}"
    fi
  done
else
  echo "  → 未找到 curl，跳过 HTTP 冒烟"
fi

# 备份保留策略：冒烟通过后才清理，失败时保留全部备份便于回滚
if [ "$fail" -eq 0 ]; then
  KEEP=5
  OLD="$(ls -d "${STATIC}".bak.* 2>/dev/null | sort | head -n -${KEEP} || true)"
  if [ -n "$OLD" ]; then
    OLD_N="$(echo "$OLD" | wc -l)"
    echo "$OLD" | while read -r d; do rm -rf "$d"; done
    echo "  → 已清理 ${OLD_N} 份过期备份（保留最近 ${KEEP} 份）"
  fi
  echo "✓ 冒烟验收通过"
else
  echo "✗ 冒烟未通过，请检查或回滚: mv '$STATIC' '$STATIC.failed' && mv '$BACKUP' '$STATIC'"
  exit 1
fi

echo "  → 浏览器强刷生效（无需重启 Bot）"
echo "  → 回滚: mv '$STATIC' '$STATIC.failed' && mv '$BACKUP' '$STATIC'"
