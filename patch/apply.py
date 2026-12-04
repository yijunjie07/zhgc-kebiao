#!/usr/bin/env python3
"""把补丁打进 apktool 解包出来的目录。

用法：python3 patch/apply.py build/apktool_out

做这几件事（重复执行没关系，已经打过的会先去掉再重打）：
  1. assets/schedule_beautify.js        课表页面（复制 patch/schedule_beautify.js）
  2. smali*/.../SchedulePatch.smali     注入器；并在 MyWebViewClient.onPageFinished 里调用它；
                                        patch/smali/ 里我们的 Java 类（补丁开关 ZhgcSwitch、增量更新 ZhgcDelta）
  3. packagesWebpage/webPage/webPage.js 网页标题事件后面插 patch/webpage_week.js（向校历要本周）
  4. app-service.js                     一键更新（只在设置了环境变量 UPDATE_URL 时）：
                                        最前面插 patch/app_update.js，「关于」页的版本行和「检查更新」接上它；
                                        「检查更新」下面加一行「补丁功能」开关；
                                        这次打包的地址、版本号、打包编号写在 www/zhgc-patch.json（app-service.js 不用每次都变）
                                        （PATCH_SEMVER / PATCH_PRE / PATCH_BUILD / PATCH_VER：版本号、是不是测试版、
                                         打包编号、显示用的版本，build.sh 会设置）

找不到插入位置（一般是 App 更新了）就报错退出，见 docs/NOTES.md「App 更新以后」。
"""
import glob
import json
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

# 「我的 → 关于」页（packagesMy/my/aboutApp）：点「检查更新」、打开页面时设置版本号
ABOUT_CLICK = 'showModal:()=>{n.value.open("about")}'
ABOUT_CLICK_NEW = 'showModal:()=>{typeof __YHKJ_UPD__!=="undefined"?__YHKJ_UPD__.click(o):n.value.open("about")}'
ABOUT_MOUNT = 'o.versionName=e.appWgtVersion,'
ABOUT_MOUNT_NEW = 'o.versionName=e.appWgtVersion,typeof __YHKJ_UPD__!=="undefined"&&__YHKJ_UPD__.mount(o),'
# 「检查更新」那一行后面加「补丁功能」开关（写法照抄 App 自己别的页面里的 switch）
ABOUT_ROW = '"检查更新"),e.createElementVNode("view",{class:"iconfont icon-liebiaoyoujiantou-16",style:{color:"#D8D8D8"}})])'
ABOUT_ROW_NEW = (ABOUT_ROW + ',e.createElementVNode("view",{class:"flex flex-sb flex-vc aboutApp-custom-box"'
                 '+("YES"===o.NOT_IMPLEMENTS_ABILITY_ENABLE_STATUS?" aboutApp-custom-box-border":"")},'
                 '[e.createElementVNode("view",{class:"aboutApp-custom-box-font"},"补丁功能"),'
                 'e.createElementVNode("switch",{checked:o.zhgcOn!==!1,style:{transform:"scale(0.7)"},'
                 'onChange:x=>{typeof __YHKJ_UPD__!=="undefined"&&__YHKJ_UPD__.toggle(o,x.detail.value)}},null,40,["checked","onChange"])])')
UPD_START = "/*YHKJ-UPD-START*/"
UPD_END = "/*YHKJ-UPD-END*/\n"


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
    copy_java_smali(os.path.join(root, os.path.relpath(client, root).split(os.sep)[0]))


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


def patch_app_update(root):
    hits = glob.glob(os.path.join(root, "assets", "apps", "*", "www", "app-service.js"))
    if len(hits) != 1:
        fail(f"找到 {len(hits)} 个 app-service.js（应该正好 1 个）")
    path = hits[0]
    text = read(path)
    # 先去掉以前打过的
    text = re.sub(re.escape(UPD_START) + r".*?" + re.escape(UPD_END), "", text, flags=re.S)
    text = text.replace(ABOUT_CLICK_NEW, ABOUT_CLICK).replace(ABOUT_MOUNT_NEW, ABOUT_MOUNT).replace(ABOUT_ROW_NEW, ABOUT_ROW)

    url = os.environ.get("UPDATE_URL", "").strip()
    info_json = os.path.join(os.path.dirname(path), "zhgc-patch.json")
    if os.path.exists(info_json):
        os.remove(info_json)
    if not url:
        write(path, text)
        print("  - 没设置 UPDATE_URL，不加一键更新（见 local.conf.example）")
        return
    if not url.endswith("/"):
        url += "/"
    if not re.match(r"^https?://[A-Za-z0-9.\-]+(:\d+)?/[A-Za-z0-9._~/\-]*$", url):
        fail(f"UPDATE_URL 不对：{url}（要像 http://1.2.3.4:8090/ 这样）")
    build = os.environ.get("PATCH_BUILD", "").strip()
    if not build.isdigit():
        fail("没有 PATCH_BUILD（补丁编号，build.sh 会按打包时间设置）")
    semver = os.environ.get("PATCH_SEMVER", "").strip()
    if not re.match(r"^\d+\.\d+\.\d+$", semver):
        fail(f"PATCH_SEMVER 不对：{semver!r}（版本号，build.sh 从 VERSION 读）")
    pre = "1" if os.environ.get("PATCH_PRE", "").strip() == "1" else "0"
    ver = os.environ.get("PATCH_VER", "").strip() or "v" + semver
    for anchor in (ABOUT_CLICK, ABOUT_MOUNT, ABOUT_ROW):
        if text.count(anchor) != 1:
            fail(f"app-service.js 里「关于」页的 {anchor} 出现 {text.count(anchor)} 次（应该 1 次）")

    src = read(os.path.join(HERE, "app_update.js"))
    write(os.path.join(os.path.dirname(path), "zhgc-patch.json"),
          json.dumps({"url": url, "build": int(build), "semver": semver, "pre": pre == "1", "ver": ver},
                     ensure_ascii=False) + "\n")
    text = text.replace(ABOUT_CLICK, ABOUT_CLICK_NEW).replace(ABOUT_MOUNT, ABOUT_MOUNT_NEW).replace(ABOUT_ROW, ABOUT_ROW_NEW)
    write(path, UPD_START + src.rstrip() + "\n" + UPD_END + text)
    print("  ✓ " + os.path.relpath(path, root) + f"（一键更新 + 补丁开关：{url}，补丁 {ver}）")


def copy_java_smali(smali_root):
    """我们的 Java 类（patch/smali/，由 dev/make-smali.sh 从 patch/java/ 生成：补丁开关、增量更新），
    放进注入器所在的那个 smali 目录（classes3，离 dex 上限还远）。注入器要用补丁开关，所以每次都放。"""
    src = os.path.join(HERE, "smali")
    n = 0
    for dirpath, _, files in os.walk(src):
        for f in files:
            if f.endswith(".smali"):
                rel = os.path.relpath(os.path.join(dirpath, f), src)
                dst = os.path.join(smali_root, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copyfile(os.path.join(dirpath, f), dst)
                n += 1
    if n == 0:
        fail("patch/smali/ 里没有 smali（先运行 dev/make-smali.sh）")
    print(f"  ✓ {os.path.basename(smali_root)}/com/zhgc/kebiao/（补丁开关、增量更新，{n} 个类）")


def main():
    if len(sys.argv) != 2 or not os.path.isfile(os.path.join(sys.argv[1], "apktool.yml")):
        sys.exit("用法：python3 patch/apply.py <apktool 解包目录>")
    root = sys.argv[1]
    ver = check_version(root)
    print(f"打补丁（App {ver}）：")
    patch_assets(root)
    patch_smali(root)
    patch_webpage(root)
    patch_app_update(root)


if __name__ == "__main__":
    main()
