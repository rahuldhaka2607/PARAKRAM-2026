#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
if [[ -z "$SDK" ]]; then echo "Android SDK not configured"; exit 1; fi
PLATFORM="$(find "$SDK/platforms" -maxdepth 1 -type d -name 'android-[0-9]*' | sort -V | tail -1)"
TOOLS="$(find "$SDK/build-tools" -maxdepth 1 -type d -name '[0-9]*' | sort -V | tail -1)"
JAR="$PLATFORM/android.jar"
test -f "$JAR"; test -x "$TOOLS/aapt2"; test -x "$TOOLS/d8"
OUT="$PWD/build"; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex"
mkdir -p src/main/res/drawable-nodpi
if [[ ! -f src/main/res/drawable-nodpi/icon.png ]]; then base64 -d icon.png.base64 > src/main/res/drawable-nodpi/icon.png; fi
"$TOOLS/aapt2" compile --dir src/main/res -o "$OUT/resources.zip"
"$TOOLS/aapt2" link --manifest src/main/AndroidManifest.xml -I "$JAR" --version-code 1 --version-name 1.0.0 --min-sdk-version 29 --target-sdk-version 34 -o "$OUT/base.apk" "$OUT/resources.zip"
javac -source 8 -target 8 -encoding UTF-8 -classpath "$JAR" -d "$OUT/classes" $(find src/main/java -name '*.java')
jar cf "$OUT/app.jar" -C "$OUT/classes" .
"$TOOLS/d8" --min-api 29 --lib "$JAR" --output "$OUT/dex" "$OUT/app.jar"
( cd "$OUT/dex"; zip -q "$OUT/base.apk" classes*.dex )
"$TOOLS/zipalign" -p -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
KEY="${ROADWATCH_KEYSTORE:-$OUT/demo-signing.jks}"
if [[ ! -f "$KEY" ]]; then
  keytool -genkeypair -keystore "$KEY" -storepass android -keypass android -alias roadwatch -dname "CN=RoadWatch Demo,O=RoadWatch" -keyalg RSA -keysize 2048 -validity 3650 -noprompt
fi
"$TOOLS/apksigner" sign --ks "$KEY" --ks-pass pass:android --key-pass pass:android --ks-key-alias roadwatch --out "$OUT/RoadWatch-AI.apk" "$OUT/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$OUT/RoadWatch-AI.apk"
"$TOOLS/aapt2" dump badging "$OUT/RoadWatch-AI.apk" | sed -n '1,15p'
( cd "$OUT"; sha256sum RoadWatch-AI.apk > RoadWatch-AI.apk.sha256 )
