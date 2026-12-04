package com.zhgc.kebiao;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import java.util.ArrayList;

/**
 * 透明的中转页面（apply.py 在 AndroidManifest.xml 里登记）：打开系统相册多选，选好以后通过 ZhgcPicker 交回给网页。
 * 安卓 13 起用系统的照片选择器（不用存储权限），更早的用「选择图片」（ACTION_GET_CONTENT + 多选）。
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
        Uri[] uris = null;
        try {
            if (resultCode == RESULT_OK && data != null) {
                ArrayList<Uri> list = new ArrayList<Uri>();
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
                if (!list.isEmpty()) {
                    uris = list.toArray(new Uri[0]);
                }
            }
        } catch (Throwable e) {
            uris = null;
        }
        ZhgcPicker.deliver(uris);
        finish();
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
