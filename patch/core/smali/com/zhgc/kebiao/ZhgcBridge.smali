.class public final Lcom/zhgc/kebiao/ZhgcBridge;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"


# static fields
.field public static final NAME:Ljava/lang/String; = "zhgcNative"


# instance fields
.field private volatile lock:Z

.field private final view:Landroid/webkit/WebView;


# direct methods
.method private constructor <init>(Landroid/webkit/WebView;)V
    .locals 0

    .line 29
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    .line 30
    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    return-void
.end method

.method static synthetic access$000(Lcom/zhgc/kebiao/ZhgcBridge;)Z
    .locals 0

    .line 24
    iget-boolean p0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->lock:Z

    return p0
.end method

.method static synthetic access$100(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;
    .locals 0

    .line 24
    iget-object p0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    return-object p0
.end method

.method public static attach(Landroid/webkit/WebView;)V
    .locals 2

    if-eqz p0, :cond_0

    .line 36
    :try_start_0
    new-instance v0, Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-direct {v0, p0}, Lcom/zhgc/kebiao/ZhgcBridge;-><init>(Landroid/webkit/WebView;)V

    .line 37
    const-string v1, "zhgcNative"

    invoke-virtual {p0, v0, v1}, Landroid/webkit/WebView;->addJavascriptInterface(Ljava/lang/Object;Ljava/lang/String;)V

    .line 38
    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$1;

    invoke-direct {v1, v0}, Lcom/zhgc/kebiao/ZhgcBridge$1;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;)V

    invoke-virtual {p0, v1}, Landroid/webkit/WebView;->setOnTouchListener(Landroid/view/View$OnTouchListener;)V
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    :cond_0
    return-void
.end method


# virtual methods
.method public haptic(Ljava/lang/String;)V
    .locals 2
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation

    .line 69
    const-string v0, "long"

    invoke-virtual {v0, p1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v0

    if-eqz v0, :cond_0

    const/4 p1, 0x0

    goto :goto_0

    .line 71
    :cond_0
    const-string v0, "tick"

    invoke-virtual {v0, p1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v0

    if-eqz v0, :cond_1

    const/4 p1, 0x4

    goto :goto_0

    .line 73
    :cond_1
    const-string v0, "medium"

    invoke-virtual {v0, p1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v0

    if-eqz v0, :cond_2

    const/4 p1, 0x3

    goto :goto_0

    .line 75
    :cond_2
    const-string v0, "heavy"

    invoke-virtual {v0, p1}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result p1

    if-eqz p1, :cond_3

    const/4 p1, 0x6

    goto :goto_0

    :cond_3
    const/4 p1, 0x1

    .line 81
    :goto_0
    :try_start_0
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$2;

    invoke-direct {v1, p0, p1}, Lcom/zhgc/kebiao/ZhgcBridge$2;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;I)V

    invoke-virtual {v0, v1}, Landroid/webkit/WebView;->post(Ljava/lang/Runnable;)Z
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    return-void
.end method

.method public lockScroll(Z)V
    .locals 0
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation

    .line 62
    iput-boolean p1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->lock:Z

    return-void
.end method

.method public version()I
    .locals 1
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation

    const/4 v0, 0x2

    return v0
.end method
