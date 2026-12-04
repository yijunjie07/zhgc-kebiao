.class public final Lcom/zhgc/kebiao/ZhgcInjector;
.super Ljava/lang/Object;
.source "ZhgcInjector.java"


# static fields
.field public static final ASSET:Ljava/lang/String; = "zhgc/pages.js"

.field private static cachedJs:Ljava/lang/String;


# direct methods
.method private constructor <init>()V
    .locals 0

    .line 19
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method

.method public static inject(Landroid/webkit/WebView;Ljava/lang/String;)V
    .locals 4

    if-nez p0, :cond_0

    goto :goto_2

    .line 27
    :cond_0
    :try_start_0
    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcSwitch;->enabled(Landroid/webkit/WebView;)Z

    move-result p1

    if-nez p1, :cond_1

    goto :goto_2

    .line 30
    :cond_1
    sget-object p1, Lcom/zhgc/kebiao/ZhgcInjector;->cachedJs:Ljava/lang/String;

    if-nez p1, :cond_3

    .line 32
    invoke-virtual {p0}, Landroid/webkit/WebView;->getContext()Landroid/content/Context;

    move-result-object p1

    invoke-virtual {p1}, Landroid/content/Context;->getAssets()Landroid/content/res/AssetManager;

    move-result-object p1

    const-string v0, "zhgc/pages.js"

    invoke-virtual {p1, v0}, Landroid/content/res/AssetManager;->open(Ljava/lang/String;)Ljava/io/InputStream;

    move-result-object p1
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_1

    .line 34
    :try_start_1
    new-instance v0, Ljava/io/ByteArrayOutputStream;

    invoke-direct {v0}, Ljava/io/ByteArrayOutputStream;-><init>()V

    const/16 v1, 0x1000

    .line 35
    new-array v1, v1, [B

    .line 37
    :goto_0
    invoke-virtual {p1, v1}, Ljava/io/InputStream;->read([B)I

    move-result v2

    const/4 v3, -0x1

    if-eq v2, v3, :cond_2

    const/4 v3, 0x0

    .line 38
    invoke-virtual {v0, v1, v3, v2}, Ljava/io/ByteArrayOutputStream;->write([BII)V

    goto :goto_0

    .line 40
    :cond_2
    new-instance v1, Ljava/lang/String;

    invoke-virtual {v0}, Ljava/io/ByteArrayOutputStream;->toByteArray()[B

    move-result-object v0

    const-string v2, "UTF-8"

    invoke-direct {v1, v0, v2}, Ljava/lang/String;-><init>([BLjava/lang/String;)V
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_0

    .line 42
    :try_start_2
    invoke-virtual {p1}, Ljava/io/InputStream;->close()V

    .line 44
    sput-object v1, Lcom/zhgc/kebiao/ZhgcInjector;->cachedJs:Ljava/lang/String;

    move-object p1, v1

    goto :goto_1

    :catchall_0
    move-exception p0

    .line 42
    invoke-virtual {p1}, Ljava/io/InputStream;->close()V

    .line 43
    throw p0

    .line 46
    :cond_3
    :goto_1
    invoke-virtual {p1}, Ljava/lang/String;->length()I

    move-result v0

    if-lez v0, :cond_4

    const/4 v0, 0x0

    .line 47
    invoke-virtual {p0, p1, v0}, Landroid/webkit/WebView;->evaluateJavascript(Ljava/lang/String;Landroid/webkit/ValueCallback;)V
    :try_end_2
    .catchall {:try_start_2 .. :try_end_2} :catchall_1

    :catchall_1
    :cond_4
    :goto_2
    return-void
.end method
