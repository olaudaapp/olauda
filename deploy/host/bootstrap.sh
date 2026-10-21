#!/usr/bin/env bash
# Prepares a server to run Olauda, or brings an existing one up to date: the
# `deploy` user GitHub Actions connects as, the `olauda` command beside this
# script, a directory per stack, and the host settings the stacks rely on.
# Safe to run again; it never touches a stack's secrets or a running stack.
#
# Run as root, from a copy of deploy/host on the server:
#   bash bootstrap.sh '<public key of the GitHub Actions deploy key>'
# See deploy/README.md.
set -euo pipefail

readonly ROOT=/srv/olauda
readonly STACKS=(proxy database converter platform)
readonly DEPLOY_USER=deploy

[ "$(id -u)" -eq 0 ] || { echo "Run as root." >&2; exit 1; }
[ $# -eq 1 ] || { echo "Usage: bash bootstrap.sh '<deploy public key>'" >&2; exit 2; }
deploy_key=$1
[[ $deploy_key =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ .*)?$ ]] || { echo "Expected an ssh-ed25519 public key." >&2; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)

if ! command -v docker > /dev/null; then
  echo "Installing Docker Engine."
  curl -fsSL https://get.docker.com | sh
fi
docker compose version > /dev/null || { echo "The Docker Compose plugin is missing." >&2; exit 1; }

# Docker keeps container logs forever unless told otherwise. Only a missing
# file is written, as changing it needs a Docker restart, which restarts
# every container.
if [ ! -f /etc/docker/daemon.json ]; then
  echo "Limiting container logs."
  cat > /etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "5" }
}
EOF
  systemctl restart docker
fi

if command -v apt-get > /dev/null; then
  echo "Turning on automatic security updates."
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq unattended-upgrades > /dev/null
  cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
fi

# Membership in the docker group is as good as root, so the key may run
# nothing but `olauda deploy`, and gets no shell, terminal or forwarding.
if ! id "$DEPLOY_USER" > /dev/null 2>&1; then
  useradd --create-home --shell /bin/bash "$DEPLOY_USER"
fi
usermod --append --groups docker "$DEPLOY_USER"
# No password at all, rather than a locked one, which sshd refuses keys for
# when PAM is off.
usermod --password '*' "$DEPLOY_USER"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
echo "restrict,command=\"/usr/local/bin/olauda from-ssh\" $deploy_key" > "/home/$DEPLOY_USER/.ssh/authorized_keys"
chown "$DEPLOY_USER:$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh/authorized_keys"
chmod 600 "/home/$DEPLOY_USER/.ssh/authorized_keys"

install -m 755 "$here/olauda" /usr/local/bin/olauda

install -d -m 750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$ROOT"
for stack in "${STACKS[@]}"; do
  install -d -m 750 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$ROOT/$stack"
  for file in .env images.env; do
    if [ ! -f "$ROOT/$stack/$file" ]; then
      install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /dev/null "$ROOT/$stack/$file"
    fi
  done
done

echo "Done. Fill in the secrets in $ROOT/<stack>/.env (see deploy/README.md)."
