#!/usr/bin/env bash
# Installs what is missing and hands over to Node: run.sh <command> [options]
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
bash "$here/install-tools.sh"
exec "${OLAUDA_DEV_HOME:-$HOME/.olauda-dev}/tools/node/bin/node" "$here/main.mjs" "$@"
