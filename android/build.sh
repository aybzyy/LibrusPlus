#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
bt=${ANDROID_BUILD_TOOLS:-${ANDROID_HOME:?Ustaw ANDROID_HOME}/build-tools/35.0.0}
jar=${ANDROID_JAR:-${ANDROID_HOME:?}/platforms/android-35/android.jar}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/assets" "$tmp/classes"
cp public/*.js public/*.html public/*.css "$tmp/assets/"
cp LICENSE THIRD_PARTY_NOTICES.md public/icon.svg "$tmp/assets/"
"$bt/aapt" package -f -M android/AndroidManifest.xml -S android/res -I "$jar" -A "$tmp/assets" -F "$tmp/base.apk"
javac --release 8 -classpath "$jar" -d "$tmp/classes" android/src/pl/librusplus/app/*.java
jar cf "$tmp/classes.jar" -C "$tmp/classes" .
"$bt/d8" --min-api 26 --lib "$jar" --output "$tmp" "$tmp/classes.jar"
jar uf "$tmp/base.apk" -C "$tmp" classes.dex
"$bt/zipalign" -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
key=${APK_KEYSTORE:-"$HOME/.android/librusplus-debug.jks"}
if [ ! -f "$key" ]; then
  mkdir -p "$(dirname "$key")"
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=LibrusPlus Debug"
fi
"$bt/apksigner" sign --ks "$key" --ks-pass pass:android --v4-signing-enabled false --out "$tmp/LibrusPlus.apk" "$tmp/aligned.apk"
"$bt/apksigner" verify --verbose "$tmp/LibrusPlus.apk"
cp "$tmp/LibrusPlus.apk" public/LibrusPlus.apk
