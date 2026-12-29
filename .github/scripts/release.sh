#!/usr/bin/env bash
set -euo pipefail
export TZ=Asia/Shanghai
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export BUNDLE_GEMFILE="$PWD/Gemfile"
# A release commit has one parent, the original master commit.
tag=''
while read -r candidate; do
  [[ $candidate =~ ^[0-9]{8}(-[0-9]+)?$ ]] || continue
  [[ $(git log -1 --format=%s "$candidate") == "Static assets "* ]] || continue
  if git merge-base --is-ancestor "$candidate^" HEAD; then
    tag=$candidate
    break
  fi
done < <(git tag --sort=-version:refname)

# Walk first-parent history to catch multi-commit pushes and skipped queued runs.
if [[ -n $tag ]]; then
  base=$(git rev-parse "$tag^")
else
  base=$(git log --first-parent --diff-filter=A --format=%H -- static/search.json | tail -1)
  base=$(git rev-parse "$base^" 2>/dev/null || true)
  git cat-file -e "$base" 2>/dev/null || base=''
fi
range=HEAD
if [[ -n $base ]]; then range="$base..HEAD"; fi
git rev-list --first-parent --reverse "$range" > "$tmp/commits"
while read -r sha; do
  if [[ -n $tag ]] && git diff --quiet "$sha^" "$sha" -- static _posts _config.yml Gemfile.lock; then
    continue
  fi
  source_dir="$tmp/$sha"
  mkdir "$source_dir"
  git archive "$sha" | tar -x -C "$source_dir"
  bundle exec jekyll build -s "$source_dir" --config "$source_dir/_config.yml" -d "$tmp/site"
  file="$tmp/site/static/search.json"
  ruby -rjson -e 'abort unless JSON.parse(File.read(ARGV.first)).is_a?(Array)' "$file"
  blob=$(git hash-object -w "$file")
  if [[ -n $tag && $(git rev-parse "$tag:static/search.json") == "$blob" ]] &&
     git diff --quiet "$sha^" "$sha" -- static; then
    continue
  fi
  export GIT_INDEX_FILE="$tmp/index"
  git read-tree "$sha"
  git update-index --add --cacheinfo "100644,$blob,static/search.json"
  release=$(git commit-tree "$(git write-tree)" -p "$sha" -m "Static assets $sha")
  unset GIT_INDEX_FILE
  day=$(date +%Y%m%d)
  tag=$day
  n=1
  while git show-ref --verify --quiet "refs/tags/$tag"; do
    tag="$day-$n"
    n=$((n+1))
  done
  git tag "$tag" "$release"
  git push origin "refs/tags/$tag"
done < "$tmp/commits"

test -n "$tag"
echo "asset_version: '$tag'" > "$tmp/version.yml"
bundle exec jekyll build --config "_config.yml,$tmp/version.yml"
git show "$tag:static/search.json" | cmp - _site/static/search.json
if [[ -f static/cmq/release.json ]]; then
  # 普通博文更新不改变 CMQ 下载 URL。取包含同一发布清单的首个静态标签。
  asset_tag=$tag
  source=$(git log -1 --format=%H -- static/cmq/release.json)
  while read -r candidate; do
    [[ $candidate =~ ^[0-9]{8}(-[0-9]+)?$ ]] || continue
    if [[ $(git rev-parse "$candidate^" 2>/dev/null || true) == "$source" ]] &&
       git diff --quiet "$candidate" HEAD -- static/cmq; then
      asset_tag=$candidate
      break
    fi
  done < <(git tag --sort=-version:refname)
  git diff --exit-code "$asset_tag" HEAD -- static/cmq
  python3 .github/scripts/cmq_cdn.py "$asset_tag" --publish
  test -s _site/static/cmq/latest.json
fi
