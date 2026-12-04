#!/usr/bin/env bash
# patch/delta/ZhgcDelta.java → patch/smali/com/zhgc/kebiao/*.smali（apply.py 把它们放进 App）。
# 改了 ZhgcDelta.java 以后运行一次，把生成的 smali 一起提交。要 JDK（javac）、Android build-tools（d8）、apktool。
set -euo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
D8="${D8:-$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)/d8}"
[ -x "$D8" ] || { echo "找不到 d8：设置 D8 或 ANDROID_HOME"; exit 1; }
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
javac --release 8 -nowarn -encoding UTF-8 -d "$T/classes" patch/delta/ZhgcDelta.java 2>&1 | grep -v -E '^warning|警告|^注意|^Note' || true
# 只用到 Java 7 的写法（匿名类，没有 lambda），不用 d8 的语法转换
"$D8" --release --min-api 21 --no-desugaring --output "$T" $(find "$T/classes" -name '*.class')
# 只有 classes.dex 的 zip，apktool 照样能反编译出 smali
(cd "$T" && zip -q dex.zip classes.dex)
apktool d -f -r -o "$T/out" "$T/dex.zip" >/dev/null
rm -rf patch/smali
mkdir -p patch/smali
cp -R "$T/out/smali/com" patch/smali/
find patch/smali -name '*.smali' | sort
