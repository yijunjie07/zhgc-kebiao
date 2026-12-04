#!/usr/bin/env python3
"""测更新服务器 server/server.py 连 GitHub 的部分：连不上时重试、显示成「连不上 GitHub」（橙色）、
过 1 分钟、2 分钟……再试；地址写错这种才算出错（红色）；连上以后清掉。git 命令都是假的，不联网。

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


def fake_run(cmd, cwd=None, env=None, timeout=600):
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

print(f"\n{failed} 项失败" if failed else "\n全部通过")
sys.exit(1 if failed else 0)
