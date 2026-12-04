#!/usr/bin/env python3
"""测更新服务器 server/server.py：
- 连 GitHub：连不上时重试、显示成「连不上 GitHub」（橙色）、过 1 分钟、2 分钟……再试；地址写错这种才算出错（红色）；连上以后清掉
- 打包被打断（打包时服务器重启了）：下次还会再打；重启时清掉以前版本留下的「记了看过、其实没打完」；「马上检查」把每个版本重看一遍
git 命令、打包都是假的，不联网。

用法：python3 dev/core/test-server.py
"""
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = tempfile.mkdtemp()
os.environ.update(DATA_DIR=DATA, KS_PASS="123456", BASE_API="http://127.0.0.1:9/", POLL_SECONDS="180", GIT_TRIES="3")
sys.path.insert(0, os.path.join(ROOT, "server"))
import server as sv  # noqa: E402

for name, data in (("local-patch.keystore", b"ks"), ("base.apk", b"PK base")):
    with open(os.path.join(DATA, name), "wb") as f:
        f.write(data)
sv.state["school_checked"] = time.time()  # 不去问学校的版本接口
sv.BRANCHES = {"stable": "main", "test": ""}
time.sleep = lambda s: None  # 重试之间不用真的等

failed = 0


def check(name, ok, info=""):
    global failed
    print(("✓ " if ok else "✗ ") + name + ("" if ok or not info else f"\n    {info}"))
    if not ok:
        failed += 1


ls_calls = []
ls_plan = []  # 每次 ls-remote 依次：("timeout",) / ("err", 输出) / ("ok", 输出)
HEADS = {}    # 分支 → 提交（checkout 以后 rev-parse 返回它）
FILES = {}    # 分支 → git ls-files -s 的输出（决定打包输入指纹）
fetched = {"branch": ""}


def fake_run(cmd, cwd=None, env=None, timeout=600):
    if cmd[:2] == ["git", "-C"]:
        sub = cmd[3]
        if sub == "fetch":
            fetched["branch"] = cmd[-1].rsplit("/", 1)[-1]
        elif sub == "rev-parse":
            return HEADS[fetched["branch"]] + "\n"
        elif sub == "ls-files":
            return FILES[fetched["branch"]]
        return ""
    if cmd[:2] == ["git", "ls-remote"]:
        ls_calls.append((cmd, env, timeout))
        kind, *rest = ls_plan.pop(0) if ls_plan else ("ok", "")
        if kind == "timeout":
            raise subprocess.TimeoutExpired(cmd, timeout)
        if kind == "err":
            raise RuntimeError(f"git ls-remote --heads 失败：{rest[0]}")
        return rest[0]
    if cmd[:1] == ["apktool"]:
        return "3.0.3"
    return ""


sv.run = fake_run

# 1. 三次都超时
ls_plan[:] = [("timeout",)] * 3
d = sv.check_round()
check("超时：一轮里试了 3 次", len(ls_calls) == 3, len(ls_calls))
check("超时：git 不会弹出要密码、卡住的连接会断开", ls_calls[0][1].get("GIT_TERMINAL_PROMPT") == "0" and ls_calls[0][1].get("GIT_HTTP_LOW_SPEED_TIME") == "30")
check("超时：算「连不上 GitHub」（橙色），不算出错（红色）", sv.state["net"].get("count") == 1 and sv.state["error"] == "", sv.state)
check("超时：上次检查写「连不上 GitHub」", sv.state["last_result"] == "连不上 GitHub", sv.state["last_result"])
check("超时：1 分钟后再试", d == 60, d)
view = sv.status_view()
check("页面能拿到「连续几次」", view["net"].get("count") == 1 and "last_ok_ts" in view, view["net"])

# 2. 网络报错（不是超时），第二次
ls_calls.clear()
ls_plan[:] = [("err", "fatal: unable to access 'https://github.com/x.git/': Could not resolve host: github.com")] * 3
d = sv.check_round()
check("解析不了域名：也算连不上，已连续 2 次，2 分钟后再试", sv.state["net"].get("count") == 2 and d == 120 and sv.state["error"] == "", (sv.state["net"], d))
for _ in range(5):
    ls_plan[:] = [("timeout",)] * 3
    d = sv.check_round()
check("一直连不上：最多隔 POLL（3 分钟）再试", d == 180, d)

# 3. 地址写错：不是网络问题，不重试，算出错（红色）
ls_calls.clear()
ls_plan[:] = [("err", "remote: Repository not found.\nfatal: repository 'https://github.com/x/nope.git/' not found")]
d = sv.check_round()
check("仓库不存在：只试 1 次，算出错（红色）", len(ls_calls) == 1 and "not found" in sv.state["error"], (len(ls_calls), sv.state["error"][:80]))

# 4. 连上了：清掉，记下上次连上的时间
sha = "a" * 40
c = sv.chan("stable")
c.update(head=sha, base=sv.sha256_file(sv.BASE_APK), env=sv.env_fp(), note="没变")  # 什么都不用做
ls_plan[:] = [("timeout",), ("ok", f"{sha}\trefs/heads/main\n")]
t0 = time.time()
d = sv.check_round()
check("第一次超时、第二次连上：这一轮成功，不算连不上", sv.state["net"] == {} and sv.state["error"] == "" and d == 180, (sv.state["net"], sv.state["error"], d))
check("连上了：记下上次连上的时间，上次检查写「没有新提交」", sv.state["last_ok_ts"] >= t0 and sv.state["last_result"] == "没有新提交", sv.state["last_result"])

# 5. 打包被打断（服务器在打包时重启）
import json  # noqa: E402

builds = []
interrupt = {"on": True}


def fake_build(ch, branch, sha, fp, done):
    builds.append(sha)
    if interrupt["on"]:
        return  # 进程被杀掉了：什么都没来得及记
    sv.chan(ch).update(done, commit=sha, fp=fp, error="", note="")


sv.build = fake_build
sv.state["channels"] = {}
os.makedirs(sv.WWW, exist_ok=True)
with open(os.path.join(sv.WWW, "latest.json"), "w") as f:
    f.write('{"build": 1, "apk": "zhgc-kebiao-1.apk"}')  # 正式版已经发布过一个
s1 = "b" * 40
HEADS["main"] = s1
FILES["main"] = "100644 1111 0\tpatch/features/schedule/page.js\n"
heads_out = lambda: f"{HEADS['main']}\trefs/heads/main\n"  # noqa: E731
ls_plan[:] = [("ok", heads_out())]
sv.check_round()
check("打包被打断：没记下看过这个提交", len(builds) == 1 and sv.chan("stable").get("head", "") != s1, sv.chan("stable"))
interrupt["on"] = False
ls_plan[:] = [("ok", heads_out())]
sv.check_round()
check("打包被打断：下一轮重新打", builds == [s1, s1] and sv.chan("stable")["head"] == s1 and sv.chan("stable")["commit"] == s1, builds)
ls_plan[:] = [("ok", heads_out())]
sv.check_round()
check("打完了：下一轮不再打", len(builds) == 2, builds)

# 6. 「马上检查」：每个版本重看一遍，打包用的东西没变就不打，也不写「只改了不影响 App 的文件」
sv.force_recheck()
ls_plan[:] = [("ok", heads_out())]
sv.check_round()
check("马上检查：重看一遍，没变就不打，不写多余的说明", len(builds) == 2 and sv.chan("stable")["head"] == s1 and not sv.chan("stable").get("note"), sv.chan("stable"))

# 7. 只改了文档的新提交：不打，写说明
s2 = "c" * 40
HEADS["main"] = s2
ls_plan[:] = [("ok", heads_out())]
sv.check_round()
check("只改了文档的新提交：不打包，写说明", len(builds) == 2 and "只改了不影响 App 的文件" in sv.chan("stable").get("note", ""), sv.chan("stable"))
FILES["main"] = "100644 2222 0\tpatch/features/schedule/page.js\n"
s3 = "d" * 40
HEADS["main"] = s3
ls_plan[:] = [("ok", heads_out())]
sv.check_round()
check("改了 App 的新提交：打包", builds[-1] == s3 and len(builds) == 3, builds)

# 8. 重启时：以前版本留下的「记了看过、其实没打完」清掉；确定不用打（有说明）、失败过的不动
with open(sv.STATE_FILE, "w", encoding="utf-8") as f:
    json.dump({"channels": {
        "test": {"head": "x" * 40, "commit": "y" * 40, "error": "", "note": ""},
        "stable": {"head": "a" * 40, "commit": "z" * 40, "error": "", "note": "最新提交 aaaaaaa 只改了不影响 App 的文件"},
        "other": {"head": "e" * 40, "commit": "f" * 40, "error": "build.sh 失败", "note": ""},
    }}, f)
sv.state["channels"] = {}
sv.load_state()
ch = sv.state["channels"]
check("重启：没打完的清掉（会重新打），有说明的、失败过的不动",
      ch["test"]["head"] == "" and ch["stable"]["head"] == "a" * 40 and ch["other"]["head"] == "e" * 40, ch)

print(f"\n{failed} 项失败" if failed else "\n全部通过")
sys.exit(1 if failed else 0)
