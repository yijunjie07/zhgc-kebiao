.class Lcom/zhgc/kebiao/ZhgcPickActivity$1;
.super Ljava/lang/Object;
.source "ZhgcPickActivity.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcPickActivity;->onActivityResult(IILandroid/content/Intent;)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic this$0:Lcom/zhgc/kebiao/ZhgcPickActivity;

.field final synthetic val$picked:Ljava/util/ArrayList;


# direct methods
.method constructor <init>(Lcom/zhgc/kebiao/ZhgcPickActivity;Ljava/util/ArrayList;)V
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

    .line 104
    iput-object p2, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1;->val$picked:Ljava/util/ArrayList;

    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1;->this$0:Lcom/zhgc/kebiao/ZhgcPickActivity;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 3

    .line 107
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1;->this$0:Lcom/zhgc/kebiao/ZhgcPickActivity;

    iget-object v1, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1;->val$picked:Ljava/util/ArrayList;

    invoke-static {v0, v1}, Lcom/zhgc/kebiao/ZhgcPickActivity;->access$000(Lcom/zhgc/kebiao/ZhgcPickActivity;Ljava/util/ArrayList;)[Landroid/net/Uri;

    move-result-object v0

    .line 108
    iget-object v1, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1;->this$0:Lcom/zhgc/kebiao/ZhgcPickActivity;

    new-instance v2, Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;

    invoke-direct {v2, p0, v0}, Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;-><init>(Lcom/zhgc/kebiao/ZhgcPickActivity$1;[Landroid/net/Uri;)V

    invoke-virtual {v1, v2}, Lcom/zhgc/kebiao/ZhgcPickActivity;->runOnUiThread(Ljava/lang/Runnable;)V

    return-void
.end method
