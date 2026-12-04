.class Lcom/zhgc/kebiao/ZhgcBridge$1;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"

# interfaces
.implements Landroid/view/View$OnAttachStateChangeListener;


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

    .line 47
    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge$1;->val$b:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public onViewAttachedToWindow(Landroid/view/View;)V
    .locals 0

    return-void
.end method

.method public onViewDetachedFromWindow(Landroid/view/View;)V
    .locals 1

    .line 54
    iget-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge$1;->val$b:Lcom/zhgc/kebiao/ZhgcBridge;

    const/4 v0, 0x0

    invoke-static {p1, v0}, Lcom/zhgc/kebiao/ZhgcBridge;->access$002(Lcom/zhgc/kebiao/ZhgcBridge;Z)Z

    .line 55
    iget-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge$1;->val$b:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-virtual {p1}, Lcom/zhgc/kebiao/ZhgcBridge;->stopIme()V

    return-void
.end method
