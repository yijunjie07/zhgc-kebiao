.class Lcom/zhgc/kebiao/ZhgcBridge$2;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcBridge;->haptic(Ljava/lang/String;)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic this$0:Lcom/zhgc/kebiao/ZhgcBridge;

.field final synthetic val$c:I


# direct methods
.method constructor <init>(Lcom/zhgc/kebiao/ZhgcBridge;I)V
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

    .line 81
    iput p2, p0, Lcom/zhgc/kebiao/ZhgcBridge$2;->val$c:I

    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge$2;->this$0:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 3

    .line 85
    :try_start_0
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge$2;->this$0:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcBridge;->access$100(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;

    move-result-object v0

    iget v1, p0, Lcom/zhgc/kebiao/ZhgcBridge$2;->val$c:I

    const/4 v2, 0x1

    invoke-virtual {v0, v1, v2}, Landroid/webkit/WebView;->performHapticFeedback(II)Z
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    return-void
.end method
