#!/bin/sh
# Writes the files with which iOS and Android verify that the native apps may
# open https://<app domain>/app/callback, where a sign-in comes back
# (src/api/nativeSession.ts). Either file is left out while the values it
# needs are not set, so a build without them serves no claim at all.
#
#   APPLE_TEAM_ID        the Apple Developer team, such as ABCDE12345
#   ANDROID_CERT_SHA256  the SHA-256 fingerprints of the certificates the
#                        Android app is signed with, comma-separated
set -eu

out="$1/.well-known"
bundle_id="com.olauda.app"
mkdir -p "$out"

if [ -n "${APPLE_TEAM_ID:-}" ]; then
    cat > "$out/apple-app-site-association" <<JSON
{"applinks":{"details":[{"appIDs":["${APPLE_TEAM_ID}.${bundle_id}"],"components":[{"/":"/app/callback"}]}]}}
JSON
fi

if [ -n "${ANDROID_CERT_SHA256:-}" ]; then
    fingerprints=$(printf '%s' "$ANDROID_CERT_SHA256" | tr -d ' ' | sed 's/[^,][^,]*/"&"/g')
    cat > "$out/assetlinks.json" <<JSON
[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"${bundle_id}","sha256_cert_fingerprints":[${fingerprints}]}}]
JSON
fi
