#!/usr/bin/env bash
# Builds and signs the Assistant APK. No Gradle, no downloads.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
BT="$SDK/build-tools/36.0.0"
PLATFORM="$SDK/platforms/android-37.0/android.jar"
JAVA_HOME="${JAVA_HOME:-$HOME/liberica21}"

KEYSTORE="$HOME/.assistant-release.keystore"
KEYPASS_FILE="$HOME/.assistant-release.keystore.pass"

MIN_SDK=26
TARGET_SDK=34

OUT="$HERE/build"
rm -rf "$OUT"; mkdir -p "$OUT/res" "$OUT/classes" "$OUT/gen"

echo "==> 1/7 compiling resources"
"$BT/aapt2" compile --dir "$HERE/app/res" -o "$OUT/res/res.zip"

echo "==> 2/7 linking resources"
"$BT/aapt2" link \
  -I "$PLATFORM" \
  --manifest "$HERE/app/AndroidManifest.xml" \
  --java "$OUT/gen" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  -o "$OUT/base.apk" \
  "$OUT/res/res.zip"

echo "==> 3/7 compiling java"
find "$HERE/app/src" "$OUT/gen" -name '*.java' | sed 's/.*/"&"/' > "$OUT/sources.txt"
"$JAVA_HOME/bin/javac" \
  --release 17 \
  -nowarn \
  -classpath "$PLATFORM" \
  -d "$OUT/classes" \
  "@$OUT/sources.txt"

echo "==> 4/7 dexing"
# pack into a single jar so paths containing spaces stay one argument
"$JAVA_HOME/bin/jar" --create --file "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" \
  --lib "$PLATFORM" \
  --min-api "$MIN_SDK" \
  --output "$OUT" \
  "$OUT/classes.jar"

echo "==> 5/7 packaging"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
( cd "$OUT" && zip -q unsigned.apk classes.dex )

echo "==> 6/7 aligning"
"$BT/zipalign" -p -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "==> 7/7 signing"
if [ ! -f "$KEYSTORE" ]; then
  echo "    creating a new signing key at $KEYSTORE"
  PW="$(openssl rand -hex 24)"
  printf '%s' "$PW" > "$KEYPASS_FILE"
  chmod 600 "$KEYPASS_FILE"
  "$JAVA_HOME/bin/keytool" -genkeypair \
    -keystore "$KEYSTORE" -storepass "$PW" -keypass "$PW" \
    -alias assistant -keyalg RSA -keysize 4096 -validity 10950 \
    -dname "CN=Assistant, OU=Self-hosted, O=Private, C=US"
  echo "    KEEP THIS FILE. Updates must be signed with the same key."
fi
PW="$(cat "$KEYPASS_FILE")"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-pass "pass:$PW" --key-pass "pass:$PW" \
  --ks-key-alias assistant \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$HERE/assistant.apk" \
  "$OUT/aligned.apk"

"$BT/apksigner" verify --print-certs "$HERE/assistant.apk" | head -4

echo
echo "Built: $HERE/assistant.apk  ($(du -h "$HERE/assistant.apk" | cut -f1))"
