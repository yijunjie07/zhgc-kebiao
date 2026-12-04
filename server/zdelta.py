"""增量补丁 ZDLT1：生成（服务器发布新版时）、应用（生成后自己核对一遍）。

格式见 patch/core/java/ZhgcDelta.java（手机上还原用的就是它）。APK 是 zip：新版里跟旧版一模一样的文件
（本地文件头 + 数据）直接写成「从旧文件复制」，只有数据一样就只把文件头当新内容；变了的文件、签名块、
目录这些写成新内容，zlib 压缩。两个只差几个文件的 APK，补丁一般一两百 KB。
"""
import hashlib
import io
import struct
import zipfile
import zlib

MAGIC = b"ZDLT1\n"


def _records(data):
    """按位置排好的 [(名字, 记录开始, 数据开始, 数据长度, 记录结束)]。记录结束 = 下一个文件的开始。"""
    infos = sorted(zipfile.ZipFile(io.BytesIO(data)).infolist(), key=lambda i: i.header_offset)
    out = []
    for k, i in enumerate(infos):
        h = i.header_offset
        if data[h:h + 4] != b"PK\x03\x04":
            raise ValueError("zip 本地文件头不对")
        n, m = struct.unpack("<HH", data[h + 26:h + 30])
        d = h + 30 + n + m
        end = infos[k + 1].header_offset if k + 1 < len(infos) else d + i.compress_size
        if end < d + i.compress_size:
            raise ValueError("zip 文件记录重叠")
        out.append((i.filename, h, d, i.compress_size, end))
    return out


def make(old, new):
    """生成从 old 到 new（都是 APK 的 bytes）的补丁。"""
    olds = {r[0]: r for r in _records(old)}
    ops = []   # [类型, 偏移, 长度]
    lits = []

    def lit(s, e):
        if e <= s:
            return
        lits.append(new[s:e])
        if ops and ops[-1][0] == 1:
            ops[-1][2] += e - s
        else:
            ops.append([1, 0, e - s])

    def copy(off, n):
        if n <= 0:
            return
        if ops and ops[-1][0] == 0 and ops[-1][1] + ops[-1][2] == off:
            ops[-1][2] += n
        else:
            ops.append([0, off, n])

    pos = 0
    for name, h, d, size, end in _records(new):
        lit(pos, h)
        o = olds.get(name)
        if o and o[4] - o[1] == end - h and old[o[1]:o[4]] == new[h:end]:
            copy(o[1], end - h)                       # 整条记录一样
        elif o and o[3] == size and size > 0 and old[o[2]:o[2] + size] == new[d:d + size]:
            lit(h, d)                                 # 只有文件头不一样
            copy(o[2], size)
            lit(d + size, end)
        else:
            lit(h, end)                               # 变了
        pos = end
    lit(pos, len(new))                                # 签名块、目录
    head = MAGIC + struct.pack(">Q", len(new)) + hashlib.sha256(new).digest() + hashlib.sha256(old).digest()
    head += struct.pack(">I", len(ops))
    for t, off, n in ops:
        head += struct.pack(">BQQ", 0, off, n) if t == 0 else struct.pack(">BQ", 1, n)
    return head + zlib.compress(b"".join(lits), 9)


def apply(old, patch):
    """用补丁还原，核对大小和 SHA-256；对不上抛 ValueError。"""
    if patch[:6] != MAGIC:
        raise ValueError("不是补丁文件")
    size, = struct.unpack(">Q", patch[6:14])
    want = patch[14:46]
    n, = struct.unpack(">I", patch[78:82])
    p = 82
    ops = []
    for _ in range(n):
        t = patch[p]
        if t == 0:
            off, ln = struct.unpack(">QQ", patch[p + 1:p + 17])
            p += 17
        elif t == 1:
            off, (ln,) = 0, struct.unpack(">Q", patch[p + 1:p + 9])
            p += 9
        else:
            raise ValueError("补丁坏了")
        ops.append((t, off, ln))
    lits = zlib.decompress(patch[p:])
    out = bytearray()
    lp = 0
    for t, off, ln in ops:
        if t == 0:
            out += old[off:off + ln]
        else:
            out += lits[lp:lp + ln]
            lp += ln
    if len(out) != size or hashlib.sha256(out).digest() != want:
        raise ValueError("还原出来的文件对不上")
    return bytes(out)
