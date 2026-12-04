package com.zhgc.kebiao;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/**
 * 网页里「一次选多张图片」：App 原来的选文件（MyWebChromeClient.onShowFileChooser）只能选一个文件，打开的是通用的
 * 文件选择器。apply.py 在 onShowFileChooser 开头插了 ZhgcPicker.open(...)：网页要的是多选、而且只要图片
 * （&lt;input type="file" accept="image/*" multiple&gt;）时由我们接管，打开系统相册多选（ZhgcPickActivity），
 * 选好的图片交回给网页；别的情况返回 false，还走 App 原来的。
 *
 * 补丁开关（ZhgcSwitch）关着就不接管。出任何错都返回 false，不影响 App 原来的功能。
 * 改了这个文件要运行 dev/make-smali.sh 重新生成 patch/core/smali/。
 */
public final class ZhgcPicker {
    private static ValueCallback<Uri[]> pending;

    private ZhgcPicker() {
    }

    public static boolean open(WebView view, ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        try {
            if (view == null || callback == null || params == null) {
                return false;
            }
            if (params.getMode() != WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE || !imagesOnly(params.getAcceptTypes())) {
                return false;
            }
            if (!ZhgcSwitch.enabled(view)) {
                return false;
            }
            Context ctx = view.getContext();
            Intent intent = new Intent(ctx, ZhgcPickActivity.class);
            if (!(ctx instanceof Activity)) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            deliver(null); // 上一次没交回去的（不应该有），先结束掉
            pending = callback;
            ctx.startActivity(intent);
            return true;
        } catch (Throwable e) {
            pending = null;
            return false;
        }
    }

    /** 选好的图片交回给网页（null = 没选）。每次选择只能交一次。 */
    static void deliver(Uri[] uris) {
        ValueCallback<Uri[]> cb = pending;
        pending = null;
        if (cb != null) {
            try {
                cb.onReceiveValue(uris);
            } catch (Throwable e) {
                // 网页已经关了
            }
        }
    }

    private static boolean imagesOnly(String[] types) {
        boolean any = false;
        if (types != null) {
            for (String t : types) {
                for (String one : (t == null ? "" : t).split(",")) {
                    String s = one.trim().toLowerCase();
                    if (s.length() == 0) {
                        continue;
                    }
                    if (!s.startsWith("image/") && !s.matches("\\.(jpe?g|png|gif|webp|bmp|heic|heif)")) {
                        return false;
                    }
                    any = true;
                }
            }
        }
        return any;
    }
}
