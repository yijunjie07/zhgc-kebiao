#!/usr/bin/env python3
"""zhgc-kebiao 更新服务器（在 Docker 里跑，见 server/README.md）。

做两件事：
1. 每隔 POLL_SECONDS 看一次 GitHub 仓库：main 分支（正式版）、test 分支（测试版）有新提交，
   就拉代码、用仓库里的 build.sh 打包签名，放到对外的目录里。
2. 提供 HTTP（只在 PUBLIC_URL 的路径下面）：
     latest.json / test/latest.json      App「我的 → 关于 → 检查更新」读这两个，装编号大的那个
     zhgc-kebiao-<编号>.apk               安装包
     （首页）                             状态、安装包下载链接（第一次装用手机浏览器打开）
     check（POST）                        马上去看一次 GitHub

/data 里放：
  local-patch.keystore   签名文件（从 Mac 上拷过来，必须跟手机上装的是同一个）
  base.apk               学校原版 APK（没有就从学校官网的下载接口下载）
  repo/  www/  logs/  state.json   程序自己用
"""
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

DATA = os.environ.get("DATA_DIR", "/data")
PUBLIC_URL = os.environ.get("PUBLIC_URL", "").strip()
REPO_URL = os.environ.get("REPO_URL", "https://github.com/yijunjie07/zhgc-kebiao.git").strip()
BRANCHES = {"stable": os.environ.get("STABLE_BRANCH", "main").strip(),
            "test": os.environ.get("TEST_BRANCH", "test").strip()}
POLL = max(30, int(os.environ.get("POLL_SECONDS", "180")))
PORT = int(os.environ.get("PORT", "8090"))
KS_PASS = os.environ.get("KS_PASS", "")
KS_ALIAS = os.environ.get("KS_ALIAS", "schedulepatch")
KEEP = max(1, int(os.environ.get("KEEP", "3")))
BASE_API = os.environ.get("BASE_API", "https://i.cqpue.edu.cn/business-center-front/cConfigInfo/getLatestVersion")
BUILD_TOOLS = os.environ.get("BUILD_TOOLS", "/usr/bin")

KEYSTORE = os.path.join(DATA, "local-patch.keystore")
BASE_APK = os.path.join(DATA, "base.apk")
REPO = os.path.join(DATA, "repo")
WWW = os.path.join(DATA, "www")
LOGS = os.path.join(DATA, "logs")
STATE_FILE = os.path.join(DATA, "state.json")
CHANNEL_NAME = {"stable": "正式版", "test": "测试版"}
APK_RE = re.compile(r"zhgc-kebiao-\d+\.apk")

lock = threading.Lock()
wake = threading.Event()
state = {"channels": {}, "last_check": "", "error": "", "building": "", "base_version": "", "school_version": ""}


def log(msg):
    print(time.strftime("%m-%d %H:%M:%S"), msg, flush=True)


def now():
    return time.strftime("%Y-%m-%d %H:%M:%S")


def chan(ch):
    return state["channels"].setdefault(ch, {"commit": "", "base": "", "error": "", "log": "", "built_at": ""})


def save_state():
    with lock:
        tmp = STATE_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(state, f, ensure_ascii=False, indent=2)
        os.replace(tmp, STATE_FILE)


def load_state():
    try:
        with open(STATE_FILE, encoding="utf-8") as f:
            state.update(json.load(f))
    except (OSError, ValueError):
        pass
    state["building"] = ""


def www_dir(ch):
    return WWW if ch == "stable" else os.path.join(WWW, "test")


def published(ch):
    try:
        with open(os.path.join(www_dir(ch), "latest.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def run(cmd, cwd=None, env=None, timeout=600):
    p = subprocess.run(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       text=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd[:3])} 失败：{p.stdout.strip()[-600:]}")
    return p.stdout


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "zhgc-update"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def ensure_base():
    """没有 base.apk 就从学校官网的下载接口下载；顺便记下学校最新的版本号（6 小时问一次）。"""
    have = os.path.isfile(BASE_APK)
    if have and time.time() - state.get("school_checked", 0) < 6 * 3600:
        return
    state["school_checked"] = time.time()  # 成功失败都隔 6 小时再问，别老去敲学校的服务器
    try:
        info = fetch_json(BASE_API).get("content") or {}
        state["school_version"] = str(info.get("version") or "")
    except Exception as e:  # 学校接口连不上不影响打包
        info = {}
        log(f"学校版本接口：{e}")
    if have:
        return
    url = info.get("androidUrl")
    if not url:
        raise RuntimeError("没有 /data/base.apk，学校官网接口也没拿到下载地址。把原版 APK 放到 data/base.apk")
    log(f"下载学校原版 APK {state['school_version']}：{url}")
    tmp = BASE_APK + ".tmp"
    req = urllib.request.Request(url, headers={"User-Agent": "zhgc-update"})
    with urllib.request.urlopen(req, timeout=300) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f)
    with open(tmp, "rb") as f:
        if f.read(2) != b"PK":
            os.remove(tmp)
            raise RuntimeError("下载的原版 APK 不对（不是 zip 文件）")
    os.replace(tmp, BASE_APK)


def remote_heads():
    out = run(["git", "ls-remote", "--heads", REPO_URL], timeout=90)
    heads = {}
    for line in out.splitlines():
        sha, _, ref = line.partition("\t")
        if ref.startswith("refs/heads/"):
            heads[ref[len("refs/heads/"):]] = sha
    return heads


def checkout(branch):
    if not os.path.isdir(os.path.join(REPO, ".git")):
        shutil.rmtree(REPO, ignore_errors=True)
        run(["git", "init", "-q", REPO])
        run(["git", "-C", REPO, "remote", "add", "origin", REPO_URL])
    run(["git", "-C", REPO, "remote", "set-url", "origin", REPO_URL])
    run(["git", "-C", REPO, "fetch", "-q", "--depth", "1", "origin", f"refs/heads/{branch}"], timeout=300)
    run(["git", "-C", REPO, "checkout", "-q", "-f", "--detach", "FETCH_HEAD"])
    # 删掉没被跟踪的文件，但留着 build/（解包缓存，省时间）这类被忽略的
    run(["git", "-C", REPO, "clean", "-q", "-f", "-d"])
    return run(["git", "-C", REPO, "rev-parse", "HEAD"]).strip()


def build(ch, branch, base_sha):
    c = chan(ch)
    sha = ""
    state["building"] = f"{CHANNEL_NAME[ch]}（{branch}）"
    save_state()
    os.makedirs(LOGS, exist_ok=True)
    logfile = os.path.join(LOGS, f"{time.strftime('%Y%m%d-%H%M%S')}-{ch}.log")
    try:
        sha = checkout(branch)
        log(f"打包 {CHANNEL_NAME[ch]}：{branch} {sha[:7]}")
        env = dict(os.environ, UPDATE_URL=PUBLIC_URL, KEYSTORE=KEYSTORE, KS_ALIAS=KS_ALIAS, KS_PASS=KS_PASS,
                   BUILD_TOOLS=BUILD_TOOLS, ZHGC_CONF="/nonexistent",
                   PATCH_LABEL="测试版" if ch == "test" else "")
        p = subprocess.run(["bash", "build.sh", BASE_APK], cwd=REPO, env=env, stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT, text=True, timeout=1800)
        with open(logfile, "w", encoding="utf-8") as f:
            f.write(p.stdout)
        if p.returncode != 0:
            raise RuntimeError("build.sh 失败，看日志：" + "\n".join(p.stdout.strip().splitlines()[-12:]))
        info_path = os.path.join(REPO, "dist", "latest.json")
        apk = os.path.join(REPO, "dist", "zhgc-kebiao.apk")
        if not os.path.isfile(info_path):
            raise RuntimeError("这个版本的代码还没有一键更新（build.sh 没生成 dist/latest.json），不发布")
        with open(info_path, encoding="utf-8") as f:
            info = json.load(f)
        if info.get("update_url") != PUBLIC_URL or info.get("sha256") != sha256_file(apk) or not APK_RE.fullmatch(info.get("apk", "")):
            raise RuntimeError("打出来的 latest.json 跟 APK / PUBLIC_URL 对不上，不发布")
        publish(ch, info, apk, branch, sha)
        try:
            with open(os.path.join(REPO, "build", "decoded", "apktool.yml"), encoding="utf-8") as f:
                m = re.search(r"versionName:\s*'?([\w.]+)", f.read())
                state["base_version"] = m.group(1) if m else ""
        except OSError:
            pass
        c.update(commit=sha, base=base_sha, error="", log=os.path.basename(logfile), built_at=now())
        log(f"✓ 发布 {CHANNEL_NAME[ch]} {info['version']}（{info['build']}）")
    except Exception as e:
        # 记下失败的提交，同一个提交不反复打包；有新提交或者点「马上检查」会再试
        c.update(commit=sha or c.get("commit", ""), base=base_sha, error=str(e)[-1500:],
                 log=os.path.basename(logfile), built_at=now())
        log(f"✗ {CHANNEL_NAME[ch]}：{e}")
    finally:
        state["building"] = ""
        prune_logs()
        save_state()


def publish(ch, info, apk, branch, sha):
    d = www_dir(ch)
    os.makedirs(d, exist_ok=True)
    name = info["apk"]
    shutil.copyfile(apk, os.path.join(d, name + ".tmp"))
    os.replace(os.path.join(d, name + ".tmp"), os.path.join(d, name))
    info = dict(info, channel=ch, branch=branch, commit=sha[:7])
    if ch == "test":
        info["apk"] = "test/" + name  # 地址相对 PUBLIC_URL
    tmp = os.path.join(d, "latest.json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(info, f, ensure_ascii=False, indent=2)
    os.replace(tmp, os.path.join(d, "latest.json"))
    # 只留最近 KEEP 个安装包
    apks = sorted((n for n in os.listdir(d) if APK_RE.fullmatch(n)), reverse=True)
    for old in apks[KEEP:]:
        if old != name:
            os.remove(os.path.join(d, old))


def unpublish(ch):
    path = os.path.join(www_dir(ch), "latest.json")
    if os.path.exists(path):
        os.remove(path)
        log(f"撤下{CHANNEL_NAME[ch]}")


def prune_logs():
    try:
        logs = sorted(os.listdir(LOGS), reverse=True)
        for old in logs[20:]:
            os.remove(os.path.join(LOGS, old))
    except OSError:
        pass


def check_once():
    if not os.path.isfile(KEYSTORE):
        raise RuntimeError("没有签名文件：把 Mac 上仓库里的 local-patch.keystore 拷到 data/local-patch.keystore（必须是同一个，不然手机装不上）")
    if not KS_PASS:
        raise RuntimeError("没设置 KS_PASS（签名文件密码）")
    ensure_base()
    heads = remote_heads()
    base_sha = sha256_file(BASE_APK)
    for ch, branch in BRANCHES.items():
        if not branch:
            continue
        sha = heads.get(branch)
        if not sha:
            if ch == "test":
                unpublish(ch)
                chan(ch).update(commit="", error="")
            else:
                chan(ch)["error"] = f"仓库里没有 {branch} 分支"
            continue
        c = chan(ch)
        if ch == "test" and sha == heads.get(BRANCHES["stable"]):
            # test 跟 main 一样（已经合并了）：不用单独的测试版
            unpublish(ch)
            c.update(commit=sha, base=base_sha, error="")
            continue
        if c["commit"] == sha and c["base"] == base_sha and (published(ch) or c["error"]):
            continue
        build(ch, branch, base_sha)


def loop():
    while True:
        try:
            state["error"] = ""
            check_once()
        except Exception as e:
            state["error"] = str(e)[-800:]
            log(f"✗ {e}")
        state["last_check"] = now()
        save_state()
        wake.wait(POLL)
        if wake.is_set():
            # 点了「马上检查」：同一个提交打包失败过的也重试一次
            for c in state["channels"].values():
                if c.get("error"):
                    c["commit"] = ""
        wake.clear()


# ---------------- HTTP ----------------
PAGE = """<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>补丁更新</title>
<style>
body{{font:15px/1.6 -apple-system,"PingFang SC",sans-serif;margin:0;padding:16px;color:#1c1c1e;background:#fff;max-width:560px}}
h1{{font-size:20px;margin:4px 0 12px}} h2{{font-size:16px;margin:20px 0 4px}}
.m{{color:#8e8e93;font-size:13px}} .err{{color:#d70015;white-space:pre-wrap;font-size:13px}}
a.btn,button{{display:inline-block;margin-top:6px;padding:8px 14px;border:0;border-radius:8px;background:#2f6fec;color:#fff;font-size:15px;text-decoration:none}}
button{{background:#e5e5ea;color:#1c1c1e}}
</style></head><body>
<h1>智慧重工程补丁 · 更新</h1>
<div class="m">App 里「我的 → 关于 → 检查更新」从这里拉新版。第一次装：在手机浏览器里打开这个页面，下载正式版安装包。</div>
{channels}
<h2>服务器</h2>
<div class="m">最近检查：{last_check}{building}<br>学校 App：打包用 {base_version}，官网最新 {school_version}</div>
{error}
<form method="post" action="check"><button>马上检查</button></form>
</body></html>"""


def render_page():
    parts = []
    for ch in ("stable", "test"):
        if not BRANCHES.get(ch):
            continue
        info = published(ch)
        c = state["channels"].get(ch, {})
        s = f"<h2>{CHANNEL_NAME[ch]}（{html.escape(BRANCHES[ch])} 分支）</h2>"
        if info:
            s += (f"<div>补丁 {html.escape(str(info.get('version')))} · {html.escape(str(info.get('commit')))}"
                  f" · {int(info.get('size', 0)) // 1048576} MB</div>"
                  f"<a class='btn' href='{html.escape(info['apk'])}'>下载安装包</a>")
        else:
            s += "<div class='m'>还没有</div>"
        if c.get("error"):
            s += f"<div class='err'>上次打包失败（{html.escape(c.get('built_at', ''))}）：{html.escape(c['error'])}</div>"
        parts.append(s)
    school = state.get("school_version") or "?"
    base = state.get("base_version") or "?"
    if school != "?" and base != "?" and school.lstrip("Vv") != base:
        school += "（有新版本：补丁可能要更新，删掉 data/base.apk 再点马上检查就会用新版打包）"
    return PAGE.format(
        channels="".join(parts),
        last_check=html.escape(state.get("last_check") or "还没有"),
        building=html.escape(f" · 正在打包{state['building']}" if state.get("building") else ""),
        base_version=html.escape(base), school_version=html.escape(school),
        error=f"<div class='err'>{html.escape(state['error'])}</div>" if state.get("error") else "",
    ).encode("utf-8")


class Handler(BaseHTTPRequestHandler):
    server_version = "zhgc-update"

    def log_message(self, fmt, *args):
        pass

    def rel(self):
        path = urlsplit(self.path).path
        return path[len(PREFIX):] if path.startswith(PREFIX) else None

    def send(self, code, body=b"", ctype="text/plain; charset=utf-8", head=False, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if not head:
            self.wfile.write(body)

    def do_HEAD(self):
        self.do_GET(head=True)

    def do_GET(self, head=False):
        rel = self.rel()
        if rel is None:
            if urlsplit(self.path).path + "/" == PREFIX:
                return self.send(301, b"", head=head, extra={"Location": PREFIX})
            return self.send(404, b"not found", head=head)
        if rel in ("", "index.html"):
            return self.send(200, render_page(), "text/html; charset=utf-8", head, {"Cache-Control": "no-store"})
        if rel == "status.json":
            body = json.dumps(state, ensure_ascii=False, indent=2).encode("utf-8")
            return self.send(200, body, "application/json; charset=utf-8", head, {"Cache-Control": "no-store"})
        m = re.fullmatch(r"(test/)?(latest\.json|zhgc-kebiao-\d+\.apk)", rel)
        if not m:
            return self.send(404, b"not found", head=head)
        path = os.path.join(WWW, rel)
        if not os.path.isfile(path):
            return self.send(404, b"not found", head=head)
        is_json = rel.endswith(".json")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8" if is_json else "application/vnd.android.package-archive")
        self.send_header("Content-Length", str(os.path.getsize(path)))
        self.send_header("Cache-Control", "no-store" if is_json else "public, max-age=86400")
        self.end_headers()
        if not head:
            with open(path, "rb") as f:
                shutil.copyfileobj(f, self.wfile)

    def do_POST(self):
        if self.rel() != "check":
            return self.send(404, b"not found")
        wake.set()
        self.send(303, b"", extra={"Location": PREFIX})


def main():
    global PREFIX
    u = urlsplit(PUBLIC_URL)
    if u.scheme not in ("http", "https") or not u.hostname or not PUBLIC_URL.endswith("/"):
        raise SystemExit("PUBLIC_URL 要像 http://1.2.3.4:8090/随机字母/ 这样，结尾要有 /")
    PREFIX = u.path or "/"
    for d in (WWW, LOGS):
        os.makedirs(d, exist_ok=True)
    load_state()
    threading.Thread(target=loop, daemon=True).start()
    log(f"更新服务器：端口 {PORT}，对外地址 {PUBLIC_URL}，代码 {REPO_URL}（{BRANCHES}），每 {POLL} 秒检查")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()


PREFIX = "/"
if __name__ == "__main__":
    main()
