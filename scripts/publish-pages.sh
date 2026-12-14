#!/usr/bin/env bash
# Publishes the demo: builds the verified commit for GitHub Pages and pushes the
# result to the gh-pages branch, as a single commit (build output has no history).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

head=$(git rev-parse HEAD)
if [ -n "$(git status --porcelain)" ] || [ "$(cat "$(git rev-parse --git-dir)/verified" 2> /dev/null)" != "$head" ]; then
    echo "Commit everything and run scripts/verify.sh first." >&2
    exit 1
fi

remote=$(git remote get-url origin)
name=$(git config user.name)
email=$(git config user.email)
npm run --silent build:pages

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cp -r dist/. "$out"
touch "$out/.nojekyll"
cd "$out"
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Publish ${head:0:7}"
git push -q --force "$remote" gh-pages
echo "Published ${head:0:7} to gh-pages."
