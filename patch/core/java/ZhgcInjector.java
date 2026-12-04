package com.zhgc.kebiao;

import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * 注入器：App 里每个网页加载完（MyWebViewClient.onPageFinished 里 apply.py 插的调用），把 assets/zhgc/pages.js
 * 注进去。pages.js 是 apply.py 把所有功能补丁的网页脚本（patch/features/<功能>/page.js）合在一起生成的，
 * 每个脚本自己判断是不是自己的页面。
 *
 * 补丁开关（ZhgcSwitch）关着就不注入。脚本读一次缓存起来。出任何错都不影响 App 原来的功能。
 * 每次注入时顺便按「网页调试」开关（ZhgcSwitch.devtools，补丁设置页里藏着的）打开 / 关掉 WebView 的调试。
 * 改了这个文件要运行 dev/make-smali.sh 重新生成 patch/core/smali/。
 */
public final class ZhgcInjector {
    public static final String ASSET = "zhgc/pages.js";
    private static String cachedJs;

    private ZhgcInjector() {
    }

    public static void inject(WebView view, String url) {
        if (view == null) {
            return;
        }
        try {
            ZhgcSwitch.syncDevtools(view.getContext());
        } catch (Throwable e) {
            // 不影响注入
        }
        try {
            if (!ZhgcSwitch.enabled(view)) {
                return;
            }
            String js = cachedJs;
            if (js == null) {
                InputStream in = view.getContext().getAssets().open(ASSET);
                try {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    js = new String(out.toByteArray(), "UTF-8");
                } finally {
                    in.close();
                }
                cachedJs = js;
            }
            if (js.length() > 0) {
                view.evaluateJavascript(js, null);
            }
        } catch (Throwable e) {
            // 补丁出错不能影响 App
        }
    }
}
