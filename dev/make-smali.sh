#!/usr/bin/env bash
# patch/core/java/*.java → patch/core/smali/com/zhgc/kebiao/*.smali（apply.py 把它们放进 App）。
# 改了 patch/core/java/ 里的文件以后运行一次，把生成的 smali 一起提交。
# 要 JDK（javac）、Android SDK（build-tools 里的 d8、platforms 里的 android.jar）、apktool。
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
D8="${D8:-$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)/d8}"
ANDROID_JAR="${ANDROID_JAR:-$(ls -d "$SDK"/platforms/android-* 2>/dev/null | sort -V | tail -1)/android.jar}"
[ -x "$D8" ] || { echo "找不到 d8：设置 D8 或 ANDROID_HOME"; exit 1; }
[ -f "$ANDROID_JAR" ] || { echo "找不到 android.jar：设置 ANDROID_JAR 或 ANDROID_HOME"; exit 1; }
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
javac --release 8 -nowarn -encoding UTF-8 -cp "$ANDROID_JAR" -d "$T/classes" patch/core/java/*.java 2>&1 | grep -v -E '^warning|警告|^注意|^Note' || true
# 只用到 Java 7 的写法（匿名类，没有 lambda），不用 d8 的语法转换
"$D8" --release --min-api 21 --no-desugaring --lib "$ANDROID_JAR" --output "$T" $(find "$T/classes" -name '*.class')
# 只有 classes.dex 的 zip，apktool 照样能反编译出 smali
(cd "$T" && zip -q dex.zip classes.dex)
apktool d -f -r -o "$T/out" "$T/dex.zip" >/dev/null
rm -rf patch/core/smali
mkdir -p patch/core/smali
cp -R "$T/out/smali/com" patch/core/smali/
find patch/core/smali -name '*.smali' | sort
