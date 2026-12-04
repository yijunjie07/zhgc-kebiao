package com.zhgc.kebiao;

import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewParent;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/**
 * 给网页用的一个小接口 window.zhgcNative：系统触感（haptic）和锁住外层滚动（lockScroll）。网页的 navigator.vibrate 只能按毫秒震，
 * 太短感觉不到，而且手指刚按下时还常被浏览器拦着；系统触感就是 App 里点按钮那种清脆的「哒」，还会跟着系统设置走
 * （关了触感就不震）。
 *
 * apply.py 在 UtsWebviewComponent 里 App 注册自己的 jsAndroid 接口那一句后面插 ZhgcBridge.attach(webview)，
 * 所以网页一打开就有。接口只能让手机震一下、让外层容器别抢网页的滑动，别的什么都做不了。
 *
 * lockScroll：App 打开网页的页面最外层是一个能上下滚的容器（nvue 的 scroll-view），网页的高度是写死的；
 * 窗口是 adjustResize，键盘一弹出窗口变矮，这个容器就能滚了，手指在网页上一滑就被它抢走（整页带着 App 标题栏一起滚，
 * 还会收起键盘，网页收不到滑动）。锁住以后，每次手指按下都让外层别拦截（requestDisallowInterceptTouchEvent），
 * 滑动都交给网页。交作业页打开时锁，离开时解开。
 * 改了这个文件要运行 dev/make-smali.sh 重新生成 patch/core/smali/。
 */
public final class ZhgcBridge {
    public static final String NAME = "zhgcNative";
    private final WebView view;
    private volatile boolean lock;

    private ZhgcBridge(WebView view) {
        this.view = view;
    }

    public static void attach(WebView view) {
        try {
            if (view != null) {
                final ZhgcBridge b = new ZhgcBridge(view);
                view.addJavascriptInterface(b, NAME);
                view.setOnTouchListener(new View.OnTouchListener() {
                    @Override
                    public boolean onTouch(View v, MotionEvent e) {
                        if (b.lock) {
                            int a = e.getActionMasked();
                            if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_MOVE) {
                                ViewParent p = v.getParent();
                                if (p != null) {
                                    p.requestDisallowInterceptTouchEvent(true);
                                }
                            }
                        }
                        return false; // 网页照常处理
                    }
                });
            }
        } catch (Throwable e) {
            // 不影响 App
        }
    }

    /** 锁住 / 解开外层容器的滚动（交作业页打开时锁）。 */
    @JavascriptInterface
    public void lockScroll(boolean on) {
        lock = on;
    }

    /** tick：最轻（选择、光标走一格）；tap：轻；medium：中；heavy：重；long：长按（跟系统长按一样）。 */
    @JavascriptInterface
    public void haptic(String type) {
        final int c;
        if ("long".equals(type)) {
            c = HapticFeedbackConstants.LONG_PRESS;
        } else if ("tick".equals(type)) {
            c = HapticFeedbackConstants.CLOCK_TICK;
        } else if ("medium".equals(type)) {
            c = HapticFeedbackConstants.KEYBOARD_TAP;
        } else if ("heavy".equals(type)) {
            c = 6; // CONTEXT_CLICK（安卓 6 起）
        } else {
            c = HapticFeedbackConstants.VIRTUAL_KEY;
        }
        try {
            view.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        view.performHapticFeedback(c, HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING);
                    } catch (Throwable e) {
                        // 忽略
                    }
                }
            });
        } catch (Throwable e) {
            // 忽略
        }
    }

    @JavascriptInterface
    public int version() {
        return 2;
    }
}
