#!/usr/bin/env bash
# Puts what the local stack runs on into ~/.olauda-dev/tools, without root:
# production's Postgres 18 with pg_cron, Redis, Node and the OpenSSL headers.
# Prints nothing and changes nothing once everything is there.
set -euo pipefail

NODE_VERSION=24.8.0
HOME_DIR="${OLAUDA_DEV_HOME:-$HOME/.olauda-dev}"
TOOLS="$HOME_DIR/tools"
# Raise this whenever the script installs something else, so that everyone's
# next start runs it again.
STAMP="$TOOLS/.installed-1"

[ -f "$STAMP" ] && exit 0

if ! command -v apt-get >/dev/null; then
  echo "The local stack needs Debian or Ubuntu (on Windows: in WSL)." >&2
  exit 1
fi

echo "First start: installing Postgres 18, Redis and Node into $TOOLS"
rm -rf "$TOOLS"
mkdir -p "$TOOLS"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# --- Node -------------------------------------------------------------------
case "$(uname -m)" in
  x86_64) arch=x64 ;;
  aarch64) arch=arm64 ;;
  *) echo "Unsupported processor: $(uname -m)" >&2; exit 1 ;;
esac
node_file="node-v$NODE_VERSION-linux-$arch.tar.xz"
curl -fsSL --retry 3 -o "$work/$node_file" "https://nodejs.org/dist/v$NODE_VERSION/$node_file" &
node_download=$!
curl -fsSL --retry 3 -o "$work/SHASUMS256.txt" "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
wait "$node_download"
(cd "$work" && grep " $node_file\$" SHASUMS256.txt | sha256sum --check --quiet)
mkdir -p "$TOOLS/node"
tar -xJf "$work/$node_file" -C "$TOOLS/node" --strip-components=1

# --- Debian packages --------------------------------------------------------
# An apt of its own beside the system's, so nothing here needs root and
# signatures are still checked.
apt="$work/apt"
mkdir -p "$apt"/{lists/partial,cache/archives/partial,sources,debs}
cp /etc/apt/sources.list.d/*.sources /etc/apt/sources.list.d/*.list "$apt/sources/" 2>/dev/null || true
curl -fsSL --retry 3 -o "$apt/pgdg.asc" https://www.postgresql.org/media/keys/ACCC4CF8.asc
. /etc/os-release
echo "deb [signed-by=$apt/pgdg.asc] https://apt.postgresql.org/pub/repos/apt $VERSION_CODENAME-pgdg main" \
  >"$apt/sources/pgdg.list"
options=(
  -o "Dir::State::lists=$apt/lists"
  -o "Dir::Cache=$apt/cache"
  -o "Dir::Etc::sourceparts=$apt/sources"
  -o "APT::Install-Recommends=false"
  -o "APT::Sandbox::User="
  -qq
)
apt-get "${options[@]}" update

# What an installation would add to this system, dependencies included.
wanted=(postgresql-18 postgresql-client-18 postgresql-18-cron redis-server redis-tools libssl-dev)
mapfile -t packages < <(
  {
    printf '%s\n' "${wanted[@]}"
    apt-get "${options[@]}" --simulate install "${wanted[@]}" | awk '$1 == "Inst" { print $2 }'
  } | sort -u
)
(cd "$apt/debs" && apt-get "${options[@]}" download "${packages[@]}")
for deb in "$apt"/debs/*.deb; do
  dpkg -x "$deb" "$TOOLS/system"
done

# OpenSSL's headers are split by architecture, and its links point at
# libraries the system has, not this folder.
multiarch=$(dpkg-architecture -qDEB_HOST_MULTIARCH 2>/dev/null || echo "$(uname -m)-linux-gnu")
mkdir -p "$TOOLS/openssl/include" "$TOOLS/openssl/lib"
cp -r "$TOOLS/system/usr/include/openssl" "$TOOLS/openssl/include/"
cp "$TOOLS/system/usr/include/$multiarch/openssl/"*.h "$TOOLS/openssl/include/openssl/"
for lib in ssl crypto; do
  found=$(find "$TOOLS/system/usr/lib" "/usr/lib/$multiarch" -name "lib$lib.so.3" -print -quit 2>/dev/null)
  ln -sf "$found" "$TOOLS/openssl/lib/lib$lib.so"
done
echo "$multiarch" >"$TOOLS/multiarch"

touch "$STAMP"
