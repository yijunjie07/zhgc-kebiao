.class Lcom/zhgc/patch/ZhgcBridge$3;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/patch/ZhgcBridge;->lockScroll(Z)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic this$0:Lcom/zhgc/patch/ZhgcBridge;

.field final synthetic val$on:Z


# direct methods
.method constructor <init>(Lcom/zhgc/patch/ZhgcBridge;Z)V
    .locals 0
    .annotation system Ldalvik/annotation/MethodParameters;
        accessFlags = {
            0x8010,
            0x1010
        }
        names = {
            null,
            null
        }
    .end annotation

    .annotation system Ldalvik/annotation/Signature;
        value = {
            "()V"
        }
    .end annotation

    .line 87
    iput-boolean p2, p0, Lcom/zhgc/patch/ZhgcBridge$3;->val$on:Z

    iput-object p1, p0, Lcom/zhgc/patch/ZhgcBridge$3;->this$0:Lcom/zhgc/patch/ZhgcBridge;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 2

    .line 90
    iget-boolean v0, p0, Lcom/zhgc/patch/ZhgcBridge$3;->val$on:Z

    .line 93
    iget-object v1, p0, Lcom/zhgc/patch/ZhgcBridge$3;->this$0:Lcom/zhgc/patch/ZhgcBridge;

    if-eqz v0, :cond_0

    .line 91
    invoke-static {v1}, Lcom/zhgc/patch/ZhgcBridge;->access$100(Lcom/zhgc/patch/ZhgcBridge;)V

    return-void

    .line 93
    :cond_0
    invoke-virtual {v1}, Lcom/zhgc/patch/ZhgcBridge;->stopIme()V

    return-void
.end method
