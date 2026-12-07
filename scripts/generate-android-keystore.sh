#!/usr/bin/env bash
set -euo pipefail

KEYSTORE_FILE="${1:-upload-keystore.jks}"
KEY_ALIAS="${2:-gsglobal-upload}"

echo "Generating Android upload keystore: $KEYSTORE_FILE (alias: $KEY_ALIAS)"
keytool -genkey -v \
  -keystore "$KEYSTORE_FILE" \
  -alias "$KEY_ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

echo ""
echo "Base64 output for GitHub Secret ANDROID_KEYSTORE_BASE64:"
base64 -w 0 "$KEYSTORE_FILE" 2>/dev/null || base64 "$KEYSTORE_FILE"
echo ""
