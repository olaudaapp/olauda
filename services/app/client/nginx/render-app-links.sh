#!/bin/sh
# Writes the files with which iOS and Android verify that the native apps may
# open the links where a sign-in or an account action comes back
# (src/api/nativeSession.ts), and that the system's browser for signing in may
# hand those links straight back to them (iOS: webcredentials):
# https://<app domain>/app/callback for the store apps (com.olauda.app),
# /app/debug/callback for the debug builds (com.olauda.app.debug). The store
# apps also open the links people share, to an invite (/invite/...) and to a
# group's pages (/groups/...), which src/shell/utils/appLinks.ts routes; the
# debug builds leave those to the store app, so the system never asks which of
# the two should open them. Android claims the same paths in
# android/app/src/release/AndroidManifest.xml. A file, or
# a build's entry in it, is left out while the values it needs are not set,
# so a build without them serves no claim at all.
#
#   APPLE_TEAM_ID              the Apple Developer team, such as ABCDE12345;
#                              it signs both iOS builds
#   ANDROID_CERT_SHA256        the SHA-256 fingerprints of the certificates
#                              the Android store app is signed with,
#                              comma-separated
#   ANDROID_DEBUG_CERT_SHA256  the SHA-256 fingerprint of the team's debug
#                              key, which signs the Android debug builds
set -eu

out="$1/.well-known"
app_id="com.olauda.app"
debug_app_id="com.olauda.app.debug"
mkdir -p "$out"

# "A1:B2, C3:D4" -> "A1:B2","C3:D4"
quoted_list() {
    printf '%s' "$1" | tr -d ' ' | sed 's/[^,][^,]*/"&"/g'
}

android_statement() {
    printf '{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"%s","sha256_cert_fingerprints":[%s]}}' \
        "$1" "$(quoted_list "$2")"
}

if [ -n "${APPLE_TEAM_ID:-}" ]; then
    cat > "$out/apple-app-site-association" <<JSON
{"applinks":{"details":[{"appIDs":["${APPLE_TEAM_ID}.${app_id}"],"components":[{"/":"/app/callback"},{"/":"/invite/*"},{"/":"/groups"},{"/":"/groups/*"}]},{"appIDs":["${APPLE_TEAM_ID}.${debug_app_id}"],"components":[{"/":"/app/debug/callback"}]}]},"webcredentials":{"apps":["${APPLE_TEAM_ID}.${app_id}","${APPLE_TEAM_ID}.${debug_app_id}"]}}
JSON
fi

statements=""
if [ -n "${ANDROID_CERT_SHA256:-}" ]; then
    statements=$(android_statement "$app_id" "$ANDROID_CERT_SHA256")
fi
if [ -n "${ANDROID_DEBUG_CERT_SHA256:-}" ]; then
    statements="${statements:+$statements,}$(android_statement "$debug_app_id" "$ANDROID_DEBUG_CERT_SHA256")"
fi
if [ -n "$statements" ]; then
    printf '[%s]\n' "$statements" > "$out/assetlinks.json"
fi
