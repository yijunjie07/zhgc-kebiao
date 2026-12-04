.class public final Lcom/zhgc/kebiao/ZhgcSwitch;
.super Ljava/lang/Object;
.source "ZhgcSwitch.java"


# static fields
.field public static final KEY:Ljava/lang/String; = "enabled"

.field public static final KEY_DEVTOOLS:Ljava/lang/String; = "devtools"

.field public static final PREFS:Ljava/lang/String; = "zhgc_patch"

.field private static devtoolsApplied:Z


# direct methods
.method private constructor <init>()V
    .locals 0

    .line 27
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method

.method private static apply(Z)V
    .locals 2

    .line 86
    sput-boolean p0, Lcom/zhgc/kebiao/ZhgcSwitch;->devtoolsApplied:Z

    .line 88
    :try_start_0
    invoke-static {}, Landroid/os/Looper;->myLooper()Landroid/os/Looper;

    move-result-object v0

    invoke-static {}, Landroid/os/Looper;->getMainLooper()Landroid/os/Looper;

    move-result-object v1

    if-ne v0, v1, :cond_0

    .line 89
    invoke-static {p0}, Landroid/webkit/WebView;->setWebContentsDebuggingEnabled(Z)V

    return-void

    .line 91
    :cond_0
    new-instance v0, Landroid/os/Handler;

    invoke-static {}, Landroid/os/Looper;->getMainLooper()Landroid/os/Looper;

    move-result-object v1

    invoke-direct {v0, v1}, Landroid/os/Handler;-><init>(Landroid/os/Looper;)V

    new-instance v1, Lcom/zhgc/kebiao/ZhgcSwitch$1;

    invoke-direct {v1, p0}, Lcom/zhgc/kebiao/ZhgcSwitch$1;-><init>(Z)V

    invoke-virtual {v0, v1}, Landroid/os/Handler;->post(Ljava/lang/Runnable;)Z
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    return-void
.end method

.method public static devtools(Landroid/content/Context;)Z
    .locals 2

    const/4 v0, 0x0

    if-eqz p0, :cond_0

    .line 58
    :try_start_0
    const-string v1, "zhgc_patch"

    invoke-virtual {p0, v1, v0}, Landroid/content/Context;->getSharedPreferences(Ljava/lang/String;I)Landroid/content/SharedPreferences;

    move-result-object p0

    const-string v1, "devtools"

    invoke-interface {p0, v1, v0}, Landroid/content/SharedPreferences;->getBoolean(Ljava/lang/String;Z)Z

    move-result p0
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    if-eqz p0, :cond_0

    const/4 p0, 0x1

    return p0

    :catchall_0
    :cond_0
    return v0
.end method

.method public static enabled(Landroid/content/Context;)Z
    .locals 3

    const/4 v0, 0x1

    if-eqz p0, :cond_1

    .line 32
    :try_start_0
    const-string v1, "zhgc_patch"

    const/4 v2, 0x0

    invoke-virtual {p0, v1, v2}, Landroid/content/Context;->getSharedPreferences(Ljava/lang/String;I)Landroid/content/SharedPreferences;

    move-result-object p0

    const-string v1, "enabled"

    invoke-interface {p0, v1, v0}, Landroid/content/SharedPreferences;->getBoolean(Ljava/lang/String;Z)Z

    move-result p0
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    if-eqz p0, :cond_0

    goto :goto_0

    :cond_0
    return v2

    :catchall_0
    :cond_1
    :goto_0
    return v0
.end method

.method public static enabled(Landroid/webkit/WebView;)Z
    .locals 1

    const/4 v0, 0x1

    if-eqz p0, :cond_1

    .line 40
    :try_start_0
    invoke-virtual {p0}, Landroid/webkit/WebView;->getContext()Landroid/content/Context;

    move-result-object p0

    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcSwitch;->enabled(Landroid/content/Context;)Z

    move-result p0
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    if-eqz p0, :cond_0

    goto :goto_0

    :cond_0
    const/4 p0, 0x0

    return p0

    :catchall_0
    :cond_1
    :goto_0
    return v0
.end method

.method public static set(Landroid/content/Context;Z)Z
    .locals 2

    const/4 v0, 0x0

    .line 49
    :try_start_0
    const-string v1, "zhgc_patch"

    invoke-virtual {p0, v1, v0}, Landroid/content/Context;->getSharedPreferences(Ljava/lang/String;I)Landroid/content/SharedPreferences;

    move-result-object p0

    invoke-interface {p0}, Landroid/content/SharedPreferences;->edit()Landroid/content/SharedPreferences$Editor;

    move-result-object p0

    const-string v1, "enabled"

    invoke-interface {p0, v1, p1}, Landroid/content/SharedPreferences$Editor;->putBoolean(Ljava/lang/String;Z)Landroid/content/SharedPreferences$Editor;

    move-result-object p0

    invoke-interface {p0}, Landroid/content/SharedPreferences$Editor;->commit()Z

    move-result p0
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    return p0

    :catchall_0
    return v0
.end method

.method public static setDevtools(Landroid/content/Context;Z)Z
    .locals 2

    const/4 v0, 0x0

    .line 67
    :try_start_0
    const-string v1, "zhgc_patch"

    invoke-virtual {p0, v1, v0}, Landroid/content/Context;->getSharedPreferences(Ljava/lang/String;I)Landroid/content/SharedPreferences;

    move-result-object p0

    invoke-interface {p0}, Landroid/content/SharedPreferences;->edit()Landroid/content/SharedPreferences$Editor;

    move-result-object p0

    const-string v1, "devtools"

    invoke-interface {p0, v1, p1}, Landroid/content/SharedPreferences$Editor;->putBoolean(Ljava/lang/String;Z)Landroid/content/SharedPreferences$Editor;

    move-result-object p0

    invoke-interface {p0}, Landroid/content/SharedPreferences$Editor;->commit()Z

    move-result p0

    if-eqz p0, :cond_0

    .line 69
    invoke-static {p1}, Lcom/zhgc/kebiao/ZhgcSwitch;->apply(Z)V
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :cond_0
    return p0

    :catchall_0
    return v0
.end method

.method static syncDevtools(Landroid/content/Context;)V
    .locals 1

    .line 79
    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcSwitch;->devtools(Landroid/content/Context;)Z

    move-result p0

    .line 80
    sget-boolean v0, Lcom/zhgc/kebiao/ZhgcSwitch;->devtoolsApplied:Z

    if-eq p0, v0, :cond_0

    .line 81
    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcSwitch;->apply(Z)V

    :cond_0
    return-void
.end method
