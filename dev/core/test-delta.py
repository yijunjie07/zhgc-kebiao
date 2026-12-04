#!/usr/bin/env python3
"""测增量补丁：server/zdelta.py（生成、Python 还原）和 patch/core/java/ZhgcDelta.java（手机上还原用的）。

用法：python3 dev/core/test-delta.py [旧.apk 新.apk]
  不带参数：用自己造的 zip 测各种情况；有 javac 的话 Java 也测一遍，再看 patch/core/smali/ 是不是最新的
  带两个 APK：再拿真的 APK 测一遍，打印补丁大小
"""
import hashlib
import io
import os
import random
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "server"))
import zdelta  # noqa: E402

failed = 0


def check(name, ok, info=""):
    global failed
    print(("✓ " if ok else "✗ ") + name + ("" if ok or not info else f"\n    {info}"))
    if not ok:
        failed += 1


def make_zip(files, tail=b""):
    """files: [(名字, 内容, 压缩方式)]；tail：插在文件和目录之间的东西（模拟 APK 签名块）。"""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, data, method in files:
            z.writestr(zipfile.ZipInfo(name, (1981, 1, 1, 1, 1, 0)), data, compress_type=method)
    data = buf.getvalue()
    if tail:
        # 把目录往后挪，中间插 tail，再改 EOCD 里的目录位置
        eocd = data.rfind(b"PK\x05\x06")
        cd_off = int.from_bytes(data[eocd + 16:eocd + 20], "little")
        data = data[:cd_off] + tail + data[cd_off:eocd + 16] + (cd_off + len(tail)).to_bytes(4, "little") + data[eocd + 20:]
    return data


rnd = random.Random(7)
big = bytes(rnd.getrandbits(8) for _ in range(300000))
text = ("".join(f"line {i}\n" for i in range(20000))).encode()
D, S = zipfile.ZIP_DEFLATED, zipfile.ZIP_STORED
base = [("AndroidManifest.xml", b"<m/>" * 100, D), ("lib/arm64-v8a/libx.so", big, D), ("resources.arsc", big[:50000], S),
        ("assets/zhgc/pages.js", text, D), ("META-INF/MANIFEST.MF", text[:5000], D)]
cases = {
    "一个文件改了": base[:3] + [("assets/zhgc/pages.js", text + b"// x\n", D), base[4]],
    "加了文件、删了文件": base[:2] + [("assets/new.json", b"{}", D)] + base[3:],
    "没压缩的文件改了": base[:2] + [("resources.arsc", big[:50000] + b"!", S)] + base[3:],
    "顺序变了": list(reversed(base)),
    "完全一样": base,
}
old = make_zip(base, tail=b"APK Sig Block 42" * 300)
pairs = []
for name, files in cases.items():
    new = make_zip(files, tail=b"APK Sig Block 42" * 301)
    p = zdelta.make(old, new)
    ok = zdelta.apply(old, p) == new
    check(f"{name}：Python 还原一模一样（补丁 {len(p)} 字节，新包 {len(new)} 字节）", ok)
    pairs.append((name, old, new, p))
check("只改一个文件时补丁很小", len(pairs[0][3]) < 20000, len(pairs[0][3]))

# 坏补丁、用错旧版
_, o, n, p = pairs[0]
for what, bad_old, bad_patch in (("补丁被改了一个字节", o, p[:len(p) // 2] + bytes([p[len(p) // 2] ^ 1]) + p[len(p) // 2 + 1:]),
                                 ("补丁不完整", o, p[:-10]),
                                 ("用错了旧版", make_zip(base[1:]), p)):
    try:
        zdelta.apply(bad_old, bad_patch)
        check(f"{what}：Python 发现", False, "没报错")
    except Exception:
        check(f"{what}：Python 发现", True)

# Java（手机上还原用的就是这个类，安卓上同样的 java.io / java.util.zip / MessageDigest）
if shutil.which("javac") and shutil.which("java"):
    t = tempfile.mkdtemp()
    try:
        # ZhgcDelta 只用 Java 自带的类，电脑上的 java 就能跑
        subprocess.run(["javac", "-nowarn", "-encoding", "UTF-8", "-d", t, os.path.join(ROOT, "patch/core/java/ZhgcDelta.java")],
                       check=True, capture_output=True)

        def jrun(o, p):
            for f, d in (("old.apk", o), ("p.zdelta", p)):
                open(os.path.join(t, f), "wb").write(d)
            out = os.path.join(t, "out.apk")
            if os.path.exists(out):
                os.remove(out)
            r = subprocess.run(["java", "-cp", t, "com.zhgc.kebiao.ZhgcDelta", os.path.join(t, "old.apk"),
                                os.path.join(t, "p.zdelta"), out], capture_output=True, text=True)
            return r.returncode == 0 and open(out, "rb").read()

        for name, o, n, p in pairs:
            check(f"{name}：Java 还原一模一样", jrun(o, p) == n)
        check("补丁被改了一个字节：Java 报错", jrun(o, p[:len(p) // 2] + bytes([p[len(p) // 2] ^ 1]) + p[len(p) // 2 + 1:]) is False)
        check("用错了旧版：Java 报错", jrun(make_zip(base[1:]), pairs[0][3]) is False)
    finally:
        shutil.rmtree(t)
    # patch/core/smali/ 是不是用现在的 patch/core/java/ 生成的
    if shutil.which("apktool"):
        snap = tempfile.mkdtemp()
        shutil.copytree(os.path.join(ROOT, "patch/core/smali"), os.path.join(snap, "smali"))
        r = subprocess.run([os.path.join(ROOT, "dev/make-smali.sh")], capture_output=True, text=True)
        same = r.returncode == 0 and subprocess.run(["diff", "-r", os.path.join(snap, "smali"), os.path.join(ROOT, "patch/core/smali")],
                                                    capture_output=True).returncode == 0
        if not same and r.returncode == 0:
            shutil.rmtree(os.path.join(ROOT, "patch/core/smali"))
            shutil.copytree(os.path.join(snap, "smali"), os.path.join(ROOT, "patch/core/smali"))
        check("patch/core/smali/ 跟 patch/core/java/ 对得上（不对就运行 dev/make-smali.sh 再提交）", same, r.stderr[-300:])
        shutil.rmtree(snap)
else:
    print("- 没有 javac，跳过 Java 的测试")

if len(sys.argv) == 3:
    o, n = (open(f, "rb").read() for f in sys.argv[1:3])
    p = zdelta.make(o, n)
    check(f"真的 APK：Python 还原一模一样（补丁 {len(p) // 1024} KB，新包 {len(n) // 1048576} MB）", zdelta.apply(o, p) == n)

print(f"\n{failed} 项失败" if failed else "\n全部通过")
sys.exit(1 if failed else 0)
