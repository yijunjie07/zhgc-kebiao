package com.zhgc.kebiao;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/**
 * 透明的中转页面（apply.py 在 AndroidManifest.xml 里登记）：打开系统相册多选，选好以后通过 ZhgcPicker 交回给网页。
 * 安卓 13 起用系统的照片选择器（不用存储权限），更早的用「选择图片」（ACTION_GET_CONTENT + 多选）。
 *
 * 相册给的是临时读取权限，挂在这个页面上，页面一关就没了；网页是上传的时候才去读图片，那时候已经读不到
 * （上传直接 net::ERR_FAILED）。所以选好以后先把图片复制到 App 自己的缓存目录（cache/zhgc-pick/<时间>/原来的文件名），
 * 交给网页的是这些文件（file://）。复制的时候屏幕中间转圈。一天以前复制的删掉。
 */
public class ZhgcPickActivity extends Activity {
    static final int MAX = 30; // 一次最多选几张
    private static final int REQ = 0x7a68;
    private static final String PICK_IMAGES = "android.provider.action.PICK_IMAGES";
    private static final String PICK_IMAGES_MAX = "android.provider.extra.PICK_IMAGES_MAX";
    private boolean started;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        started = state != null && state.getBoolean("started");
        if (!started) {
            started = true;
            if (!launch()) {
                ZhgcPicker.deliver(null);
                finish();
            }
        }
    }

    private boolean launch() {
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                Intent i = new Intent(PICK_IMAGES);
                i.putExtra(PICK_IMAGES_MAX, Math.min(MAX, MediaStore.getPickImagesMaxLimit()));
                startActivityForResult(i, REQ);
                return true;
            } catch (Throwable e) {
                // 没有照片选择器，用下面的
            }
        }
        try {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.setType("image/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            startActivityForResult(i, REQ);
            return true;
        } catch (Throwable e) {
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ) {
            return;
        }
        final ArrayList<Uri> picked = new ArrayList<Uri>();
        try {
            if (resultCode == RESULT_OK && data != null) {
                ArrayList<Uri> list = picked;
                ClipData clip = data.getClipData();
                if (clip != null) {
                    for (int k = 0; k < clip.getItemCount() && list.size() < MAX; k++) {
                        Uri u = clip.getItemAt(k).getUri();
                        if (u != null) {
                            list.add(u);
                        }
                    }
                } else if (data.getData() != null) {
                    list.add(data.getData());
                }
            }
        } catch (Throwable e) {
            picked.clear();
        }
        if (picked.isEmpty()) {
            ZhgcPicker.deliver(null);
            finish();
            return;
        }
        spinner();
        new Thread(new Runnable() {
            @Override
            public void run() {
                final Uri[] files = copyAll(picked);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        ZhgcPicker.deliver(files);
                        finish();
                    }
                });
            }
        }).start();
    }

    private void spinner() {
        try {
            FrameLayout box = new FrameLayout(this);
            ProgressBar bar = new ProgressBar(this);
            box.addView(bar, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
            setContentView(box);
        } catch (Throwable e) {
            // 没有转圈也不要紧
        }
    }

    /** 复制到 cache/zhgc-pick/<时间>/；复制不了的那张还交原来的地址。 */
    private Uri[] copyAll(ArrayList<Uri> picked) {
        File base = new File(getCacheDir(), "zhgc-pick");
        cleanOld(base);
        File dir = new File(base, String.valueOf(System.currentTimeMillis()));
        dir.mkdirs();
        ContentResolver cr = getContentResolver();
        Uri[] out = new Uri[picked.size()];
        for (int k = 0; k < picked.size(); k++) {
            Uri u = picked.get(k);
            out[k] = u;
            InputStream in = null;
            OutputStream os = null;
            try {
                File f = new File(dir, (k + 1) + "-" + fileName(cr, u, k));
                in = cr.openInputStream(u);
                if (in == null) {
                    continue;
                }
                os = new FileOutputStream(f);
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) != -1) {
                    os.write(buf, 0, n);
                }
                os.close();
                os = null;
                out[k] = Uri.fromFile(f);
            } catch (Throwable e) {
                // 交原来的地址
            } finally {
                try {
                    if (in != null) {
                        in.close();
                    }
                    if (os != null) {
                        os.close();
                    }
                } catch (Throwable e) {
                    // 忽略
                }
            }
        }
        return out;
    }

    /** 原来的文件名（去掉不能用的字符），没有就按类型起一个；扩展名要对，网页靠它认图片类型。 */
    private static String fileName(ContentResolver cr, Uri u, int k) {
        String name = null;
        Cursor c = null;
        try {
            c = cr.query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null && c.moveToFirst()) {
                name = c.getString(0);
            }
        } catch (Throwable e) {
            name = null;
        } finally {
            if (c != null) {
                c.close();
            }
        }
        String ext = ".jpg";
        try {
            String type = cr.getType(u);
            if (type != null && type.startsWith("image/")) {
                String t = type.substring(6).toLowerCase();
                ext = "." + (t.equals("jpeg") ? "jpg" : t.replaceAll("[^a-z0-9]", ""));
            }
        } catch (Throwable e) {
            // 用 .jpg
        }
        if (name == null || name.trim().length() == 0) {
            name = "image" + (k + 1) + ext;
        }
        name = name.replaceAll("[\\\\/:*?\"<>|\\s]+", "_");
        if (name.length() > 80) {
            name = name.substring(name.length() - 80);
        }
        if (name.indexOf('.') < 0) {
            name = name + ext;
        }
        return name;
    }

    private static void cleanOld(File base) {
        try {
            File[] dirs = base.listFiles();
            if (dirs == null) {
                return;
            }
            long old = System.currentTimeMillis() - 24L * 3600 * 1000;
            for (File d : dirs) {
                if (d.lastModified() < old) {
                    File[] fs = d.listFiles();
                    if (fs != null) {
                        for (File f : fs) {
                            f.delete();
                        }
                    }
                    d.delete();
                }
            }
        } catch (Throwable e) {
            // 删不掉下次再删
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("started", started);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (isFinishing()) {
            ZhgcPicker.deliver(null); // 没交过的话（比如被系统关掉），告诉网页没选；交过了就什么都不做
        }
    }
}
