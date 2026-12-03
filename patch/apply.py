#!/usr/bin/env python3
"""把补丁打进 apktool 解包出来的目录。

用法：python3 patch/apply.py build/apktool_out

做三件事（重复执行没关系，已经打过的会先去掉再重打）：
  1. assets/schedule_beautify.js        课表页面（复制 patch/schedule_beautify.js）
  2. smali*/.../SchedulePatch.smali     注入器；并在 MyWebViewClient.onPageFinished 里调用它
  3. packagesWebpage/webPage/webPage.js 网页标题事件后面插 patch/webpage_week.js（向校历要本周）

找不到插入位置（一般是 App 更新了）就报错退出，见 docs/NOTES.md「App 更新以后」。
"""
import glob
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TESTED_VERSION = "7.09.0202"  # 做补丁时用的 App 版本

SMALI_ANCHOR = ("    invoke-super {p0, p1, p2}, Landroid/webkit/WebViewClient;"
                "->onPageFinished(Landroid/webkit/WebView;Ljava/lang/String;)V\n")
SMALI_CALL = ("\n    invoke-static {p1, p2}, Luts/sdk/modules/appWebview/SchedulePatch;"
              "->inject(Landroid/webkit/WebView;Ljava/lang/String;)V\n")

WEB_ANCHOR = 'i.name==="title"&&(uni.setNavigationBarTitle({title:i.data}),this.title=i.data'
WEB_START = "/*YHKJ-WEEK-START*/"
WEB_END = "/*YHKJ-WEEK-END*/"


def fail(msg):
    sys.exit("打补丁失败：" + msg)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def check_version(root):
    yml = read(os.path.join(root, "apktool.yml"))
    m = re.search(r"versionName:\s*'?([\w.]+)", yml)
    ver = m.group(1) if m else "?"
    if ver != TESTED_VERSION:
        print(f"注意：这个 APK 是 {ver}，补丁是按 {TESTED_VERSION} 做的。下面哪一步报错，就按 docs/NOTES.md 更新插入位置。")
    return ver


def patch_assets(root):
    dst = os.path.join(root, "assets", "schedule_beautify.js")
    shutil.copyfile(os.path.join(HERE, "schedule_beautify.js"), dst)
    print("  ✓ assets/schedule_beautify.js")


def patch_smali(root):
    hits = glob.glob(os.path.join(root, "smali*", "uts", "sdk", "modules", "appWebview", "MyWebViewClient.smali"))
    if len(hits) != 1:
        fail(f"找到 {len(hits)} 个 MyWebViewClient.smali（应该正好 1 个）")
    client = hits[0]
    shutil.copyfile(os.path.join(HERE, "SchedulePatch.smali"), os.path.join(os.path.dirname(client), "SchedulePatch.smali"))
    text = read(client).replace(SMALI_CALL, "")
    if text.count(SMALI_ANCHOR) != 1:
        fail(f"MyWebViewClient.smali 里 onPageFinished 的 invoke-super 出现 {text.count(SMALI_ANCHOR)} 次（应该 1 次）")
    write(client, text.replace(SMALI_ANCHOR, SMALI_ANCHOR + SMALI_CALL))
    print("  ✓ " + os.path.relpath(client, root) + "（onPageFinished 调用 SchedulePatch.inject）")


def load_week_snippet():
    # 去掉整行 // 注释；其余原样保留（换行在 JS 表达式里没问题）
    lines = [ln.rstrip() for ln in read(os.path.join(HERE, "webpage_week.js")).splitlines()]
    body = "\n".join(ln for ln in lines if ln.strip() and not ln.lstrip().startswith("//"))
    return WEB_START + "," + body + WEB_END


def patch_webpage(root):
    hits = glob.glob(os.path.join(root, "assets", "apps", "*", "www", "packagesWebpage", "webPage", "webPage.js"))
    if len(hits) != 1:
        fail(f"找到 {len(hits)} 个 webPage.js（应该正好 1 个）")
    path = hits[0]
    text = read(path)
    text = re.sub(re.escape(WEB_START) + r".*?" + re.escape(WEB_END), "", text, flags=re.S)
    if text.count(WEB_ANCHOR) != 1:
        fail(f"webPage.js 里标题事件处理出现 {text.count(WEB_ANCHOR)} 次（应该 1 次）")
    write(path, text.replace(WEB_ANCHOR, WEB_ANCHOR + load_week_snippet()))
    print("  ✓ " + os.path.relpath(path, root) + "（标题事件后向校历要本周）")


def main():
    if len(sys.argv) != 2 or not os.path.isfile(os.path.join(sys.argv[1], "apktool.yml")):
        sys.exit("用法：python3 patch/apply.py <apktool 解包目录>")
    root = sys.argv[1]
    ver = check_version(root)
    print(f"打补丁（App {ver}）：")
    patch_assets(root)
    patch_smali(root)
    patch_webpage(root)


if __name__ == "__main__":
    main()
