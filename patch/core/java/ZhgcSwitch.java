package com.zhgc.kebiao;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;

/**
 * 补丁开关（「我的 → 关于 → 补丁功能」）：关掉以后，课表页恢复成学校原来的样子，也不再向校历要周次；
 * 以后加的功能补丁也都要先看这个开关。补丁版本、检查更新和这个开关本身不归它管，关掉了照样能更新、能再打开。
 *
 * 存在 SharedPreferences「zhgc_patch」的 enabled 里，默认打开。读不到也当打开。
 * 注入器 ZhgcInjector 调 enabled(WebView)；App 里的 JS（patch/core/about.js、功能的 webpage_title 代码，
 * 比如课表的 app_week.js）用 plus.android.importClass 调 enabled(Context) / set(Context, boolean)。
 *
 * 另外一个开关「网页调试」（devtools，默认关）：打开后 App 里的网页可以在电脑上查看（手机开 USB 调试插电脑，
 * chrome://inspect），做新功能时看学校网页用。藏在补丁设置页里（连点页面最下面的补丁版本号 7 次才出现），
 * 不归「补丁功能」管。注入器每次注入时调 syncDevtools 让它生效，设置页改了马上生效。
 * 改了这个文件要运行 dev/make-smali.sh 重新生成 patch/core/smali/。
 */
public final class ZhgcSwitch {
    public static final String PREFS = "zhgc_patch";
    public static final String KEY = "enabled";
    public static final String KEY_DEVTOOLS = "devtools";
    private static boolean devtoolsApplied; // 现在 WebView 的调试是不是我们打开的

    private ZhgcSwitch() {
    }

    public static boolean enabled(Context c) {
        try {
            return c == null || c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY, true);
        } catch (Throwable e) {
            return true;
        }
    }

    public static boolean enabled(WebView w) {
        try {
            return w == null || enabled(w.getContext());
        } catch (Throwable e) {
            return true;
        }
    }

    /** 打开 / 关闭；返回存没存上。 */
    public static boolean set(Context c, boolean on) {
        try {
            return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY, on).commit();
        } catch (Throwable e) {
            return false;
        }
    }

    /** 网页调试开没开（默认关）。 */
    public static boolean devtools(Context c) {
        try {
            return c != null && c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_DEVTOOLS, false);
        } catch (Throwable e) {
            return false;
        }
    }

    /** 打开 / 关闭网页调试，马上生效；返回存没存上。 */
    public static boolean setDevtools(Context c, boolean on) {
        try {
            boolean ok = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_DEVTOOLS, on).commit();
            if (ok) {
                apply(on);
            }
            return ok;
        } catch (Throwable e) {
            return false;
        }
    }

    /** 注入器每次注入时调：按开关打开 / 关掉 WebView 的调试（只关我们自己打开的）。 */
    static void syncDevtools(Context c) {
        boolean want = devtools(c);
        if (want != devtoolsApplied) {
            apply(want);
        }
    }

    private static void apply(final boolean on) {
        devtoolsApplied = on;
        try {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                WebView.setWebContentsDebuggingEnabled(on);
            } else {
                new Handler(Looper.getMainLooper()).post(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            WebView.setWebContentsDebuggingEnabled(on);
                        } catch (Throwable e) {
                            // 不影响 App
                        }
                    }
                });
            }
        } catch (Throwable e) {
            // 不影响 App
        }
    }
}
