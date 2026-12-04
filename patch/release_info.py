#!/usr/bin/env python3
"""生成一键更新用的 latest.json（build.sh 在签名之后调用）。

用法：python3 patch/release_info.py <APK> <输出 latest.json> <git 提交>
环境变量：PATCH_BUILD（补丁编号）、PATCH_VER（显示用的版本）、UPDATE_URL
手机只看 build 和 apk 两项；server/server.py 发布前用 sha256、update_url 核对，其他是给人看的。
"""
import hashlib
import json
import os
import sys
import time

apk, out, commit = sys.argv[1:4]
with open(apk, "rb") as f:
    data = f.read()
info = {
    "build": int(os.environ["PATCH_BUILD"]),
    "version": os.environ["PATCH_VER"],
    "apk": "zhgc-kebiao-%s.apk" % os.environ["PATCH_BUILD"],
    "size": len(data),
    "sha256": hashlib.sha256(data).hexdigest(),
    "update_url": os.environ["UPDATE_URL"],
    "commit": commit,
    "time": time.strftime("%Y-%m-%d %H:%M:%S"),
}
with open(out, "w", encoding="utf-8") as f:
    json.dump(info, f, ensure_ascii=False, indent=2)
    f.write("\n")
