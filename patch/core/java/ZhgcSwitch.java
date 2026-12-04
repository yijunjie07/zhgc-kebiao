package com.zhgc.kebiao;

import android.content.Context;
import android.webkit.WebView;

/**
 * 补丁开关（「我的 → 关于 → 补丁功能」）：关掉以后，课表页恢复成学校原来的样子，也不再向校历要周次；
 * 以后加的功能补丁也都要先看这个开关。补丁版本、检查更新和这个开关本身不归它管，关掉了照样能更新、能再打开。
 *
 * 存在 SharedPreferences「zhgc_patch」的 enabled 里，默认打开。读不到也当打开。
 * 注入器 ZhgcInjector 调 enabled(WebView)；App 里的 JS（patch/core/about.js、功能的 webpage_title 代码，
 * 比如课表的 app_week.js）用 plus.android.importClass 调 enabled(Context) / set(Context, boolean)。
 * 改了这个文件要运行 dev/make-smali.sh 重新生成 patch/core/smali/。
 */
public final class ZhgcSwitch {
    public static final String PREFS = "zhgc_patch";
    public static final String KEY = "enabled";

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
}
