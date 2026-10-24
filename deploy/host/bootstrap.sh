#!/usr/bin/env bash
# Prepares a server to run Olauda, or brings an existing one up to date: the
# `deploy` user GitHub Actions connects as, the `olauda` command beside this
# script, a directory per stack, and the host settings the stacks rely on.
# The shared networks and the databases' volumes are created by `olauda`
# when a stack that needs them is deployed.
# Safe to run again; it never touches a stack's secrets or a running stack.
#
# Run as root, from a copy of deploy/host on the server:
#   bash bootstrap.sh '<public key of the GitHub Actions deploy key>'
# See deploy/README.md.
set -euo pipefail

readonly ROOT=/srv/olauda
readonly STACKS=(proxy converter broker app-db auth-db analytics-db app auth geoip homepage analytics)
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

# Container logs go to the systemd journal rather than a file per container,
# which a deployment recreates along with the container. The journal keeps
# them for 28 days, as the other retention periods do, and up to 1 GB.
# `Storage=persistent` keeps them across reboots.
readonly JOURNALD_CONF=/etc/systemd/journald.conf.d/olauda.conf
readonly JOURNALD_SETTINGS='[Journal]
Storage=persistent
SystemMaxUse=1G
MaxRetentionSec=28day'

# Writes a file only when its content changes, and succeeds when it did.
write_changed() {
  local path=$1 content=$2
  if [ -f "$path" ] && [ "$(cat "$path")" = "$content" ]; then
    return 1
  fi
  install -d "$(dirname "$path")"
  printf '%s\n' "$content" > "$path"
}

if write_changed "$JOURNALD_CONF" "$JOURNALD_SETTINGS"; then
  echo "Keeping container logs in the journal for 28 days."
  systemctl restart systemd-journald
fi

# Written when missing, and replaced when it still holds the json-file
# setting an earlier bootstrap wrote. Any other daemon.json is left alone.
# Changing it needs a Docker restart, which restarts every container. A
# container keeps the log driver it was created with, so it moves to the
# journal when it is next recreated (see deploy/README.md).
if [ ! -f /etc/docker/daemon.json ] || grep -q '"log-driver": "json-file"' /etc/docker/daemon.json; then
  echo "Sending container logs to the journal."
  printf '%s\n' '{' '  "log-driver": "journald"' '}' > /etc/docker/daemon.json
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

echo "Done. Fill in the secrets in $ROOT/<stack>/.env as each stack's .env.example describes (see deploy/README.md)."
