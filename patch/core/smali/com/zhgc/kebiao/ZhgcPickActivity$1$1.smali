.class Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;
.super Ljava/lang/Object;
.source "ZhgcPickActivity.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcPickActivity$1;->run()V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic this$1:Lcom/zhgc/kebiao/ZhgcPickActivity$1;

.field final synthetic val$files:[Landroid/net/Uri;


# direct methods
.method constructor <init>(Lcom/zhgc/kebiao/ZhgcPickActivity$1;[Landroid/net/Uri;)V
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

    .line 108
    iput-object p2, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;->val$files:[Landroid/net/Uri;

    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;->this$1:Lcom/zhgc/kebiao/ZhgcPickActivity$1;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 1

    .line 111
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;->val$files:[Landroid/net/Uri;

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcPicker;->deliver([Landroid/net/Uri;)V

    .line 112
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcPickActivity$1$1;->this$1:Lcom/zhgc/kebiao/ZhgcPickActivity$1;

    iget-object v0, v0, Lcom/zhgc/kebiao/ZhgcPickActivity$1;->this$0:Lcom/zhgc/kebiao/ZhgcPickActivity;

    invoke-virtual {v0}, Lcom/zhgc/kebiao/ZhgcPickActivity;->finish()V

    return-void
.end method
