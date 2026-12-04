package com.zhgc.kebiao;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;

/**
 * 增量更新：在手机上用「已经装着的 APK + 补丁」还原出新版 APK。
 *
 * App 里的 patch/app_update.js 用 plus.android.importClass 调用这些静态方法。读写几十 MB 的文件都在后台线程里做，
 * JS 隔一会儿问一次 selfSha() / status()。改了这个文件要运行 dev/make-delta-smali.sh 重新生成 patch/smali/ 里的 smali。
 *
 * 补丁格式 ZDLT1（服务器上 server/zdelta.py 生成）：
 *   "ZDLT1\n"                             6 字节
 *   新文件大小                              8 字节，大端
 *   新文件 SHA-256、旧文件 SHA-256           各 32 字节
 *   操作个数 n                              4 字节
 *   n 个操作：类型 1 字节，0 = 从旧文件复制（偏移 8 字节、长度 8 字节），1 = 新内容（长度 8 字节）
 *   剩下的：zlib 压缩的新内容，按操作顺序接在一起
 * 还原完核对大小和 SHA-256，对不上就删掉输出文件、报错（JS 那边改为下载完整安装包）。
 */
public final class ZhgcDelta {
    private static volatile String status = "";   // "" 没开始 / "running" / "ok" / "error:原因"
    private static volatile String selfSha = "";  // 已装 APK 的 SHA-256（十六进制）；空 = 还没算完或算不了
    private static volatile boolean hashing = false;

    private ZhgcDelta() {
    }

    public static String status() {
        return status;
    }

    public static String selfSha() {
        return selfSha;
    }

    /** 后台算已装 APK 的 SHA-256，算完 selfSha() 能拿到。 */
    public static synchronized void hashAsync(final String apkPath) {
        if (selfSha.length() > 0 || hashing) {
            return;
        }
        hashing = true;
        new Thread(new Runnable() {
            public void run() {
                try {
                    selfSha = hex(sha256(apkPath));
                } catch (Throwable e) {
                    selfSha = "";
                } finally {
                    hashing = false;
                }
            }
        }, "zhgc-hash").start();
    }

    /** 后台还原：oldApk 已装的 APK，patch 补丁，out 还原出来的新 APK。返回 false = 已经在还原了。 */
    public static synchronized boolean applyAsync(final String oldApk, final String patch, final String out) {
        if ("running".equals(status)) {
            return false;
        }
        status = "running";
        new Thread(new Runnable() {
            public void run() {
                try {
                    apply(oldApk, patch, out);
                    status = "ok";
                } catch (Throwable e) {
                    new File(out).delete();
                    status = "error:" + e;
                }
            }
        }, "zhgc-delta").start();
        return true;
    }

    /** 同步还原（测试用；App 里用 applyAsync）。 */
    public static void apply(String oldApk, String patch, String out) throws Exception {
        DataInputStream p = new DataInputStream(new BufferedInputStream(new FileInputStream(patch), 65536));
        RandomAccessFile old = new RandomAccessFile(oldApk, "r");
        OutputStream w = null;
        try {
            byte[] magic = new byte[6];
            p.readFully(magic);
            if (!"ZDLT1\n".equals(new String(magic, "US-ASCII"))) {
                throw new IOException("不是补丁文件");
            }
            long newSize = p.readLong();
            byte[] newSha = new byte[32];
            p.readFully(newSha);
            p.readFully(new byte[32]);
            int n = p.readInt();
            if (n < 0 || n > 1000000) {
                throw new IOException("补丁坏了");
            }
            byte[] type = new byte[n];
            long[] off = new long[n];
            long[] len = new long[n];
            for (int i = 0; i < n; i++) {
                type[i] = p.readByte();
                if (type[i] == 0) {
                    off[i] = p.readLong();
                } else if (type[i] != 1) {
                    throw new IOException("补丁坏了");
                }
                len[i] = p.readLong();
                if (len[i] < 0) {
                    throw new IOException("补丁坏了");
                }
            }
            InputStream lit = new InflaterInputStream(p, new Inflater(), 65536);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            w = new BufferedOutputStream(new FileOutputStream(out), 65536);
            byte[] buf = new byte[65536];
            long total = 0;
            for (int i = 0; i < n; i++) {
                if (type[i] == 0) {
                    old.seek(off[i]);
                }
                long left = len[i];
                while (left > 0) {
                    int k = (int) Math.min(buf.length, left);
                    if (type[i] == 0) {
                        old.readFully(buf, 0, k);
                    } else {
                        readFully(lit, buf, k);
                    }
                    w.write(buf, 0, k);
                    md.update(buf, 0, k);
                    left -= k;
                    total += k;
                }
            }
            w.close();
            w = null;
            if (total != newSize) {
                throw new IOException("大小不对");
            }
            if (!Arrays.equals(md.digest(), newSha)) {
                throw new IOException("还原出来的文件对不上");
            }
        } finally {
            p.close();
            old.close();
            if (w != null) {
                w.close();
            }
        }
    }

    private static void readFully(InputStream in, byte[] buf, int k) throws IOException {
        int got = 0;
        while (got < k) {
            int r = in.read(buf, got, k - got);
            if (r < 0) {
                throw new IOException("补丁不完整");
            }
            got += r;
        }
    }

    private static byte[] sha256(String path) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(path);
        try {
            byte[] buf = new byte[65536];
            int r;
            while ((r = in.read(buf)) > 0) {
                md.update(buf, 0, r);
            }
        } finally {
            in.close();
        }
        return md.digest();
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (int i = 0; i < b.length; i++) {
            s.append(Character.forDigit((b[i] >> 4) & 15, 16)).append(Character.forDigit(b[i] & 15, 16));
        }
        return s.toString();
    }

    /** 电脑上测试用：java ZhgcDelta.java 旧.apk 补丁 输出.apk */
    public static void main(String[] args) throws Exception {
        apply(args[0], args[1], args[2]);
        System.out.println("ok " + hex(sha256(args[2])));
    }
}
