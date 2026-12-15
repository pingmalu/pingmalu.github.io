#!/usr/bin/env bash
# 把构建出的 _site/feed.xml 推到孤儿分支 rss，供 jsDelivr 免费分发：
#   https://cdn.jsdelivr.net/gh/pingmalu/pingmalu.github.io@rss/feed.xml
# 说明：jsDelivr 只能直出仓库里的原始文件，master 上的 feed.xml 是未渲染的
# Liquid 模板，所以必须把渲染结果单独发到 rss 分支。
set -euo pipefail

SRC="${1:-_site/feed.xml}"
BRANCH="${2:-rss}"

[ -f "$SRC" ] || { echo "缺少 $SRC" >&2; exit 1; }

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT
cp "$SRC" "$WORK_DIR/feed.xml"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

# 切到孤儿分支（只含渲染产物），强推覆盖 rss
git checkout --orphan rss-publish
git rm -rf . >/dev/null 2>&1 || true
cp "$WORK_DIR/feed.xml" feed.xml
cat > README.md <<'EOF'
# rss

此分支由 GitHub Actions 自动生成：Jekyll 渲染后的 feed.xml（摘要版）。
请勿直接编辑，源模板在 master 的 feed.xml。
EOF
git add feed.xml README.md
git commit -m "chore: publish rendered feed.xml (${GITHUB_SHA:-local})"
git push origin HEAD:"$BRANCH" --force

echo "已发布到分支 $BRANCH:$SRC"
