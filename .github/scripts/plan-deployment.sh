#!/usr/bin/env bash
# Decides what a run of deploy-stack.yaml may deploy. Runs deploy when they are
# ready, not in the order of the pushes, so a slow one could put its older
# image back over the one a newer commit deployed meanwhile.
#
# Usage: plan-deployment.sh <stack> <record>
#
# The record says which commit each image and the stack's files were deployed
# from, one `NAME=commit` per line, and which runs deployed (`RUN=id`). An image
# is left out when the commit it runs is a descendant of this one. The files
# then come from the newer commit, so an older API still deploys beside them.
#
# A run that has deployed before was started again to go back to it, so it
# deploys everything. One that failed is only being retried, and gets no
# precedence over newer commits.
#
# Reads IMAGE_TAGS, GITHUB_SHA and GITHUB_RUN_ID, updates the record to what the
# server runs after the deployment, and prints step outputs: `needed`, whether
# anything is left to deploy, and `image-tags`.
set -euo pipefail

stack=$1
record=$2
touch "$record"

deployed_commit() {
  sed -n "s/^$1=//p" "$record"
}

going_back=false
if grep -qx "RUN=$GITHUB_RUN_ID" "$record"; then
  going_back=true
fi

# A commit git doesn't know was rewritten away, so nothing descends from it.
is_outdated() {
  local deployed
  deployed=$(deployed_commit "$1")
  [ "$going_back" = false ] && [ -n "$deployed" ] && [ "$deployed" != "$GITHUB_SHA" ] \
    && git merge-base --is-ancestor "$GITHUB_SHA" "$deployed" 2> /dev/null
}

set_deployed() {
  { grep -v "^$1=" "$record" || true; echo "$1=$GITHUB_SHA"; } > "$record.next"
  mv "$record.next" "$record"
}

needed=false
tags=()
# Blank lines are images the push left alone.
for tag in $IMAGE_TAGS; do
  name=${tag%%=*}
  if is_outdated "$name"; then
    echo "::notice::Left out $name: the server runs the newer $(deployed_commit "$name")." >&2
  else
    needed=true
    tags+=("$tag")
    set_deployed "$name"
  fi
done

if is_outdated FILES; then
  files=$(deployed_commit FILES)
  echo "::notice::Kept the files of deploy/$stack from the newer $files." >&2
  rm -rf "deploy/$stack"
  git archive "$files" -- "deploy/$stack" | tar --extract
else
  needed=true
  set_deployed FILES
fi

[ "$going_back" = true ] || echo "RUN=$GITHUB_RUN_ID" >> "$record"

echo "needed=$needed"
echo "image-tags=${tags[*]}"
