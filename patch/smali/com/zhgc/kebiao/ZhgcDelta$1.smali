.class Lcom/zhgc/kebiao/ZhgcDelta$1;
.super Ljava/lang/Object;
.source "ZhgcDelta.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcDelta;->hashAsync(Ljava/lang/String;)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic val$apkPath:Ljava/lang/String;


# direct methods
.method constructor <init>(Ljava/lang/String;)V
    .locals 0
    .annotation system Ldalvik/annotation/Signature;
        value = {
            "()V"
        }
    .end annotation

    .line 55
    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcDelta$1;->val$apkPath:Ljava/lang/String;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 2

    const/4 v0, 0x0

    .line 58
    :try_start_0
    iget-object v1, p0, Lcom/zhgc/kebiao/ZhgcDelta$1;->val$apkPath:Ljava/lang/String;

    invoke-static {v1}, Lcom/zhgc/kebiao/ZhgcDelta;->access$100(Ljava/lang/String;)[B

    move-result-object v1

    invoke-static {v1}, Lcom/zhgc/kebiao/ZhgcDelta;->access$200([B)Ljava/lang/String;

    move-result-object v1

    invoke-static {v1}, Lcom/zhgc/kebiao/ZhgcDelta;->access$002(Ljava/lang/String;)Ljava/lang/String;
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    .line 62
    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcDelta;->access$302(Z)Z

    return-void

    .line 60
    :catchall_0
    :try_start_1
    const-string v1, ""

    invoke-static {v1}, Lcom/zhgc/kebiao/ZhgcDelta;->access$002(Ljava/lang/String;)Ljava/lang/String;
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_1

    .line 62
    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcDelta;->access$302(Z)Z

    return-void

    :catchall_1
    move-exception v1

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcDelta;->access$302(Z)Z

    .line 63
    throw v1
.end method
