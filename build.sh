#!/usr/bin/env bash
# 用原版安装包打出带课表补丁的 APK。
#
# 用法：./build.sh [原版 APK，默认 ./base.apk]
# 输出：dist/zhgc-kebiao.apk
#
# 可以用环境变量改：
#   KEYSTORE / KS_ALIAS / KS_PASS  签名文件（默认 ./local-patch.keystore，没有就生成一个）
#   BUILD_TOOLS                    Android build-tools 目录（默认找 Android SDK 里最新的）
#
# 一键更新（可选）：设置了 UPDATE_URL（环境变量或 local.conf），打出来的 App 在「我的 → 关于 → 检查更新」
# 能从这个地址拉新版，同时生成 dist/latest.json。平时由服务器上的更新容器自动打包，见 server/README.md
set -euo pipefail
cd "$(dirname "$0")"

CONF="${ZHGC_CONF:-local.conf}"
UPDATE_URL="${UPDATE_URL:-}"
if [ -f "$CONF" ]; then case "$CONF" in /*) . "$CONF" ;; *) . "./$CONF" ;; esac; fi
export UPDATE_URL
# 版本号：仓库根目录的 VERSION（比如 1.0.0）。改了 App 就加一：修 bug 加第三位，加功能加第二位。
# 测试版（PATCH_LABEL=测试版）显示成「v1.1.0 测试版」
PATCH_SEMVER="$(tr -d ' \r\n' < VERSION 2>/dev/null || true)"
if ! [[ "$PATCH_SEMVER" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "VERSION 里的版本号不对：「${PATCH_SEMVER}」（要像 1.0.0）"; exit 1
fi
export PATCH_SEMVER
if [ -n "${PATCH_LABEL:-}" ]; then export PATCH_PRE=1; else export PATCH_PRE=0; fi
export PATCH_VER="v${PATCH_SEMVER}${PATCH_LABEL:+ $PATCH_LABEL}"
# 打包编号：打包时间（到秒）。版本号一样时手机比这个，所以测试版改几次、忘了改版本号都照样能更新
export PATCH_BUILD="$(date +%Y%m%d%H%M%S)"

BASE_APK="${1:-base.apk}"
KEYSTORE="${KEYSTORE:-local-patch.keystore}"
KS_ALIAS="${KS_ALIAS:-schedulepatch}"
KS_PASS="${KS_PASS:-123456}"
OUT="dist/zhgc-kebiao.apk"

if [ -z "${BUILD_TOOLS:-}" ]; then
  SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
  BUILD_TOOLS="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)"
fi

[ -f "$BASE_APK" ] || { echo "找不到原版安装包：${BASE_APK}（见 README「准备原版 APK」）"; exit 1; }
for tool in apktool python3 keytool; do
  command -v "$tool" >/dev/null || { echo "缺少 ${tool}（见 README「需要的工具」）"; exit 1; }
done
[ -n "$BUILD_TOOLS" ] && [ -x "$BUILD_TOOLS/zipalign" ] || { echo "找不到 Android build-tools，设置 BUILD_TOOLS 或 ANDROID_HOME"; exit 1; }

if [ ! -f "$KEYSTORE" ]; then
  echo "没有签名文件，生成一个：$KEYSTORE"
  echo "（以后都要用它签名，不然手机上没法覆盖安装。别删，也别提交到仓库）"
  keytool -genkeypair -keystore "$KEYSTORE" -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=zhgc-kebiao, OU=Local, O=Local, C=CN" >/dev/null
fi

# 原版 APK 只在换了以后才重新解包（比较慢），平时复用 build/decoded
SUM="$(shasum "$BASE_APK" | cut -c1-16)"
if [ "$(cat build/decoded.sum 2>/dev/null || true)" != "$SUM" ]; then
  echo "[1/5] 解包原版 APK（第一次会慢一点）"
  rm -rf build/decoded build/decoded.sum
  mkdir -p build
  apktool d -f -q "$BASE_APK" -o build/decoded
  echo "$SUM" > build/decoded.sum
else
  echo "[1/5] 复用已解包的原版 APK"
fi

echo "[2/5] 打补丁"
rm -rf build/apktool_out
cp -R build/decoded build/apktool_out
python3 patch/apply.py build/apktool_out

echo "[3/5] 重新打包"
apktool b -q build/apktool_out -o build/unsigned.apk

echo "[4/5] 对齐"
"$BUILD_TOOLS/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk

echo "[5/5] 签名"
mkdir -p dist
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KS_ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" --out "$OUT" build/aligned.apk
"$BUILD_TOOLS/apksigner" verify "$OUT"
rm -f build/unsigned.apk build/aligned.apk "$OUT.idsig"

# 一键更新的版本信息：跟 APK 一起传到服务器
rm -f dist/latest.json
if [ -n "$UPDATE_URL" ]; then
  COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo "?")"
  git diff --quiet HEAD -- 2>/dev/null || COMMIT="$COMMIT+改动"
  python3 patch/release_info.py "$OUT" dist/latest.json "$COMMIT"
  echo "一键更新：补丁 ${PATCH_VER}（${PATCH_BUILD}），更新地址 ${UPDATE_URL}"
fi

ls -lh "$OUT"
echo "完成：$OUT"
