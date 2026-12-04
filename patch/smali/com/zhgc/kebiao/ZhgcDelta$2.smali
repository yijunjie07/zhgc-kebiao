.class Lcom/zhgc/kebiao/ZhgcDelta$2;
.super Ljava/lang/Object;
.source "ZhgcDelta.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcDelta;->applyAsync(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)Z
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic val$oldApk:Ljava/lang/String;

.field final synthetic val$out:Ljava/lang/String;

.field final synthetic val$patch:Ljava/lang/String;


# direct methods
.method constructor <init>(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V
    .locals 0
    .annotation system Ldalvik/annotation/Signature;
        value = {
            "()V"
        }
    .end annotation

    .line 74
    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$oldApk:Ljava/lang/String;

    iput-object p2, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$patch:Ljava/lang/String;

    iput-object p3, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$out:Ljava/lang/String;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 3

    .line 77
    :try_start_0
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$oldApk:Ljava/lang/String;

    iget-object v1, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$patch:Ljava/lang/String;

    iget-object v2, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$out:Ljava/lang/String;

    invoke-static {v0, v1, v2}, Lcom/zhgc/kebiao/ZhgcDelta;->apply(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V

    .line 78
    const-string v0, "ok"

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcDelta;->access$402(Ljava/lang/String;)Ljava/lang/String;
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    return-void

    :catchall_0
    move-exception v0

    .line 80
    new-instance v1, Ljava/io/File;

    iget-object v2, p0, Lcom/zhgc/kebiao/ZhgcDelta$2;->val$out:Ljava/lang/String;

    invoke-direct {v1, v2}, Ljava/io/File;-><init>(Ljava/lang/String;)V

    invoke-virtual {v1}, Ljava/io/File;->delete()Z

    .line 81
    new-instance v1, Ljava/lang/StringBuilder;

    const-string v2, "error:"

    invoke-direct {v1, v2}, Ljava/lang/StringBuilder;-><init>(Ljava/lang/String;)V

    invoke-virtual {v1, v0}, Ljava/lang/StringBuilder;->append(Ljava/lang/Object;)Ljava/lang/StringBuilder;

    move-result-object v0

    invoke-virtual {v0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;

    move-result-object v0

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcDelta;->access$402(Ljava/lang/String;)Ljava/lang/String;

    return-void
.end method
