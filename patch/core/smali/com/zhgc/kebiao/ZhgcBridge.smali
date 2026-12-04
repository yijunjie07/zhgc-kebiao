.class public final Lcom/zhgc/kebiao/ZhgcBridge;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"


# static fields
.field public static final NAME:Ljava/lang/String; = "zhgcNative"


# instance fields
.field private imePoll:Ljava/lang/Runnable;

.field private volatile lock:Z

.field private savedMode:I

.field private final view:Landroid/webkit/WebView;


# direct methods
.method private constructor <init>(Landroid/webkit/WebView;)V
    .locals 1

    .line 41
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    const/4 v0, -0x1

    .line 38
    iput v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->savedMode:I

    .line 42
    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    return-void
.end method

.method static synthetic access$000(Lcom/zhgc/kebiao/ZhgcBridge;)Z
    .locals 0

    .line 34
    iget-boolean p0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->lock:Z

    return p0
.end method

.method static synthetic access$002(Lcom/zhgc/kebiao/ZhgcBridge;Z)Z
    .locals 0

    .line 34
    iput-boolean p1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->lock:Z

    return p1
.end method

.method static synthetic access$100(Lcom/zhgc/kebiao/ZhgcBridge;)V
    .locals 0

    .line 34
    invoke-direct {p0}, Lcom/zhgc/kebiao/ZhgcBridge;->startIme()V

    return-void
.end method

.method static synthetic access$200(Lcom/zhgc/kebiao/ZhgcBridge;)Ljava/lang/Runnable;
    .locals 0

    .line 34
    iget-object p0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->imePoll:Ljava/lang/Runnable;

    return-object p0
.end method

.method static synthetic access$300(Lcom/zhgc/kebiao/ZhgcBridge;Landroid/view/Window;)V
    .locals 0

    .line 34
    invoke-direct {p0, p1}, Lcom/zhgc/kebiao/ZhgcBridge;->applyNothing(Landroid/view/Window;)V

    return-void
.end method

.method static synthetic access$400(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;
    .locals 0

    .line 34
    iget-object p0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    return-object p0
.end method

.method private activity()Landroid/app/Activity;
    .locals 4

    .line 100
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    invoke-virtual {v0}, Landroid/webkit/WebView;->getContext()Landroid/content/Context;

    move-result-object v0

    const/4 v1, 0x0

    :goto_0
    const/16 v2, 0xa

    const/4 v3, 0x0

    if-ge v1, v2, :cond_2

    if-eqz v0, :cond_2

    .line 102
    instance-of v2, v0, Landroid/app/Activity;

    if-eqz v2, :cond_0

    .line 103
    check-cast v0, Landroid/app/Activity;

    return-object v0

    .line 105
    :cond_0
    instance-of v2, v0, Landroid/content/ContextWrapper;

    if-eqz v2, :cond_1

    check-cast v0, Landroid/content/ContextWrapper;

    invoke-virtual {v0}, Landroid/content/ContextWrapper;->getBaseContext()Landroid/content/Context;

    move-result-object v0

    goto :goto_1

    :cond_1
    move-object v0, v3

    :goto_1
    add-int/lit8 v1, v1, 0x1

    goto :goto_0

    :cond_2
    return-object v3
.end method

.method private applyNothing(Landroid/view/Window;)V
    .locals 2

    .line 141
    invoke-virtual {p1}, Landroid/view/Window;->getAttributes()Landroid/view/WindowManager$LayoutParams;

    move-result-object v0

    iget v0, v0, Landroid/view/WindowManager$LayoutParams;->softInputMode:I

    and-int/lit16 v1, v0, -0xf1

    or-int/lit8 v1, v1, 0x30

    if-eq v0, v1, :cond_0

    .line 144
    invoke-virtual {p1, v1}, Landroid/view/Window;->setSoftInputMode(I)V

    :cond_0
    return-void
.end method

.method public static attach(Landroid/webkit/WebView;)V
    .locals 2

    if-eqz p0, :cond_0

    .line 48
    :try_start_0
    new-instance v0, Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-direct {v0, p0}, Lcom/zhgc/kebiao/ZhgcBridge;-><init>(Landroid/webkit/WebView;)V

    .line 49
    const-string v1, "zhgcNative"

    invoke-virtual {p0, v0, v1}, Landroid/webkit/WebView;->addJavascriptInterface(Ljava/lang/Object;Ljava/lang/String;)V

    .line 51
    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$1;

    invoke-direct {v1, v0}, Lcom/zhgc/kebiao/ZhgcBridge$1;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;)V

    invoke-virtual {p0, v1}, Landroid/webkit/WebView;->addOnAttachStateChangeListener(Landroid/view/View$OnAttachStateChangeListener;)V

    .line 62
    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$2;

    invoke-direct {v1, v0}, Lcom/zhgc/kebiao/ZhgcBridge$2;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;)V

    invoke-virtual {p0, v1}, Landroid/webkit/WebView;->setOnTouchListener(Landroid/view/View$OnTouchListener;)V
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    :cond_0
    return-void
.end method

.method private startIme()V
    .locals 2

    .line 113
    :try_start_0
    invoke-direct {p0}, Lcom/zhgc/kebiao/ZhgcBridge;->activity()Landroid/app/Activity;

    move-result-object v0

    if-nez v0, :cond_0

    goto :goto_0

    .line 117
    :cond_0
    invoke-virtual {v0}, Landroid/app/Activity;->getWindow()Landroid/view/Window;

    move-result-object v0

    .line 118
    iget v1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->savedMode:I

    if-gez v1, :cond_1

    .line 119
    invoke-virtual {v0}, Landroid/view/Window;->getAttributes()Landroid/view/WindowManager$LayoutParams;

    move-result-object v1

    iget v1, v1, Landroid/view/WindowManager$LayoutParams;->softInputMode:I

    iput v1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->savedMode:I

    .line 121
    :cond_1
    invoke-direct {p0, v0}, Lcom/zhgc/kebiao/ZhgcBridge;->applyNothing(Landroid/view/Window;)V

    .line 122
    iget-object v1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->imePoll:Ljava/lang/Runnable;

    if-nez v1, :cond_2

    .line 123
    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$4;

    invoke-direct {v1, p0, v0}, Lcom/zhgc/kebiao/ZhgcBridge$4;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;Landroid/view/Window;)V

    iput-object v1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->imePoll:Ljava/lang/Runnable;

    .line 133
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    invoke-virtual {v0, v1}, Landroid/webkit/WebView;->post(Ljava/lang/Runnable;)Z
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    :cond_2
    :goto_0
    return-void
.end method


# virtual methods
.method public keyboard(Z)V
    .locals 2
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation

    .line 164
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$5;

    invoke-direct {v1, p0, p1}, Lcom/zhgc/kebiao/ZhgcBridge$5;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;Z)V

    invoke-virtual {v0, v1}, Landroid/webkit/WebView;->post(Ljava/lang/Runnable;)Z

    return-void
.end method

.method public lockScroll(Z)V
    .locals 2
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation

    .line 86
    iput-boolean p1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->lock:Z

    .line 87
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->view:Landroid/webkit/WebView;

    new-instance v1, Lcom/zhgc/kebiao/ZhgcBridge$3;

    invoke-direct {v1, p0, p1}, Lcom/zhgc/kebiao/ZhgcBridge$3;-><init>(Lcom/zhgc/kebiao/ZhgcBridge;Z)V

    invoke-virtual {v0, v1}, Landroid/webkit/WebView;->post(Ljava/lang/Runnable;)Z

    return-void
.end method

.method stopIme()V
    .locals 2

    const/4 v0, 0x0

    .line 150
    :try_start_0
    iput-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->imePoll:Ljava/lang/Runnable;

    .line 151
    invoke-direct {p0}, Lcom/zhgc/kebiao/ZhgcBridge;->activity()Landroid/app/Activity;

    move-result-object v0

    if-eqz v0, :cond_0

    .line 152
    iget v1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->savedMode:I

    if-ltz v1, :cond_0

    .line 153
    invoke-virtual {v0}, Landroid/app/Activity;->getWindow()Landroid/view/Window;

    move-result-object v0

    iget v1, p0, Lcom/zhgc/kebiao/ZhgcBridge;->savedMode:I

    invoke-virtual {v0, v1}, Landroid/view/Window;->setSoftInputMode(I)V

    :cond_0
    const/4 v0, -0x1

    .line 155
    iput v0, p0, Lcom/zhgc/kebiao/ZhgcBridge;->savedMode:I
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    return-void
.end method

.method public version()I
    .locals 1
    .annotation runtime Landroid/webkit/JavascriptInterface;
    .end annotation

    const/4 v0, 0x3

    return v0
.end method
