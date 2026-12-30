#!/usr/bin/env bash
# Rehearses overlapping deployments in a repository of its own; deploys nothing.
set -euo pipefail

script=$(cd "$(dirname "$0")" && pwd)/plan-deployment.sh
directory=$(mktemp -d)
trap 'rm -rf "$directory"' EXIT
cd "$directory"

git init --quiet
git config user.name test
git config user.email test@example.com
git config core.autocrlf false

commit() {
  mkdir -p deploy/app
  echo "$1" > deploy/app/compose.yaml
  git add .
  git commit --quiet --message "$1"
  git rev-parse HEAD
}
first=$(commit first)
second=$(commit second)
third=$(commit third)

record=$directory/record

# deploy <run> <commit> <image>...: what a run would do, as `needed`, the tags
# and the commit its files are from.
deploy() {
  local run=$1 commit=$2 image tags="" output
  shift 2
  for image; do
    tags+="${image}_IMAGE_TAG=sha-$commit"$'\n\n'
  done
  git checkout --quiet --force "$commit"
  output=$(IMAGE_TAGS=$tags GITHUB_SHA=$commit GITHUB_RUN_ID=$run bash "$script" app "$record" 2> /dev/null)
  echo "$(cut -d= -f2- <<< "$output" | tr '\n' ' ')$(cat deploy/app/compose.yaml)"
}

expect() {
  local name=$1 expected=$2 actual=$3
  if [ "$actual" != "$expected" ]; then
    printf 'FAILED: %s\n  expected: %s\n  actual:   %s\n' "$name" "$expected" "$actual" >&2
    exit 1
  fi
  echo "ok: $name"
}

client() { echo "CLIENT_IMAGE_TAG=sha-$1"; }
server() { echo "SERVER_IMAGE_TAG=sha-$1"; }

expect "without a record, everything is deployed" \
  "true $(server "$first") $(client "$first") first" "$(deploy 1 "$first" SERVER CLIENT)"
expect "a newer web app overtakes" \
  "true $(client "$third") third" "$(deploy 3 "$third" CLIENT)"
cp "$record" overtaken
expect "the older push deploys its API, but not its web app or files" \
  "true $(server "$second") third" "$(deploy 2 "$second" SERVER CLIENT)"
expect "starting a run again that deployed goes back to it" \
  "true $(server "$first") $(client "$first") first" "$(deploy 1 "$first" SERVER CLIENT)"
expect "the next push deploys after going back" \
  "true $(client "$third") third" "$(deploy 4 "$third" CLIENT)"

cp overtaken "$record"
expect "an older push that changed only the API deploys it" \
  "true $(server "$second") third" "$(deploy 2 "$second" SERVER)"
cp overtaken "$record"
expect "an older push with nothing left deploys nothing" \
  "false  third" "$(deploy 2 "$second" CLIENT)"
cp overtaken "$record"
expect "the same commit deploys again" \
  "true $(client "$third") third" "$(deploy 5 "$third" CLIENT)"
expect "a deployment of only the files needs no tags" \
  "true  third" "$(deploy 6 "$third")"

printf 'CLIENT_IMAGE_TAG=%040d\nFILES=%040d\n' 1 1 > "$record"
expect "a commit that no longer exists holds nothing back" \
  "true $(client "$second") second" "$(deploy 7 "$second" CLIENT)"
