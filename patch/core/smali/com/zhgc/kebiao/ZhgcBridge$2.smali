.class Lcom/zhgc/kebiao/ZhgcBridge$2;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"

# interfaces
.implements Landroid/view/View$OnTouchListener;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcBridge;->attach(Landroid/webkit/WebView;)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic val$b:Lcom/zhgc/kebiao/ZhgcBridge;


# direct methods
.method constructor <init>(Lcom/zhgc/kebiao/ZhgcBridge;)V
    .locals 0
    .annotation system Ldalvik/annotation/Signature;
        value = {
            "()V"
        }
    .end annotation

    .line 62
    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge$2;->val$b:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public onTouch(Landroid/view/View;Landroid/view/MotionEvent;)Z
    .locals 1

    .line 65
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge$2;->val$b:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcBridge;->access$000(Lcom/zhgc/kebiao/ZhgcBridge;)Z

    move-result v0

    if-eqz v0, :cond_1

    .line 66
    invoke-virtual {p2}, Landroid/view/MotionEvent;->getActionMasked()I

    move-result p2

    if-eqz p2, :cond_0

    const/4 v0, 0x2

    if-ne p2, v0, :cond_1

    .line 68
    :cond_0
    invoke-virtual {p1}, Landroid/view/View;->getParent()Landroid/view/ViewParent;

    move-result-object p1

    if-eqz p1, :cond_1

    const/4 p2, 0x1

    .line 70
    invoke-interface {p1, p2}, Landroid/view/ViewParent;->requestDisallowInterceptTouchEvent(Z)V

    :cond_1
    const/4 p1, 0x0

    return p1
.end method
