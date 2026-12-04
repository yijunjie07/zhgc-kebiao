.class Lcom/zhgc/kebiao/ZhgcBridge$5;
.super Ljava/lang/Object;
.source "ZhgcBridge.java"

# interfaces
.implements Ljava/lang/Runnable;


# annotations
.annotation system Ldalvik/annotation/EnclosingMethod;
    value = Lcom/zhgc/kebiao/ZhgcBridge;->keyboard(Z)V
.end annotation

.annotation system Ldalvik/annotation/InnerClass;
    accessFlags = 0x0
    name = null
.end annotation


# instance fields
.field final synthetic this$0:Lcom/zhgc/kebiao/ZhgcBridge;

.field final synthetic val$show:Z


# direct methods
.method constructor <init>(Lcom/zhgc/kebiao/ZhgcBridge;Z)V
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

    .line 164
    iput-boolean p2, p0, Lcom/zhgc/kebiao/ZhgcBridge$5;->val$show:Z

    iput-object p1, p0, Lcom/zhgc/kebiao/ZhgcBridge$5;->this$0:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method


# virtual methods
.method public run()V
    .locals 4

    .line 168
    :try_start_0
    iget-object v0, p0, Lcom/zhgc/kebiao/ZhgcBridge$5;->this$0:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-static {v0}, Lcom/zhgc/kebiao/ZhgcBridge;->access$400(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;

    move-result-object v0

    invoke-virtual {v0}, Landroid/webkit/WebView;->getContext()Landroid/content/Context;

    move-result-object v0

    const-string v1, "input_method"

    invoke-virtual {v0, v1}, Landroid/content/Context;->getSystemService(Ljava/lang/String;)Ljava/lang/Object;

    move-result-object v0

    check-cast v0, Landroid/view/inputmethod/InputMethodManager;

    if-nez v0, :cond_0

    goto :goto_0

    .line 172
    :cond_0
    iget-boolean v1, p0, Lcom/zhgc/kebiao/ZhgcBridge$5;->val$show:Z
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    .line 176
    iget-object v2, p0, Lcom/zhgc/kebiao/ZhgcBridge$5;->this$0:Lcom/zhgc/kebiao/ZhgcBridge;

    const/4 v3, 0x0

    if-eqz v1, :cond_1

    .line 173
    :try_start_1
    invoke-static {v2}, Lcom/zhgc/kebiao/ZhgcBridge;->access$400(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;

    move-result-object v1

    invoke-virtual {v1}, Landroid/webkit/WebView;->requestFocus()Z

    .line 174
    iget-object v1, p0, Lcom/zhgc/kebiao/ZhgcBridge$5;->this$0:Lcom/zhgc/kebiao/ZhgcBridge;

    invoke-static {v1}, Lcom/zhgc/kebiao/ZhgcBridge;->access$400(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;

    move-result-object v1

    invoke-virtual {v0, v1, v3}, Landroid/view/inputmethod/InputMethodManager;->showSoftInput(Landroid/view/View;I)Z

    return-void

    .line 176
    :cond_1
    invoke-static {v2}, Lcom/zhgc/kebiao/ZhgcBridge;->access$400(Lcom/zhgc/kebiao/ZhgcBridge;)Landroid/webkit/WebView;

    move-result-object v1

    invoke-virtual {v1}, Landroid/webkit/WebView;->getWindowToken()Landroid/os/IBinder;

    move-result-object v1

    invoke-virtual {v0, v1, v3}, Landroid/view/inputmethod/InputMethodManager;->hideSoftInputFromWindow(Landroid/os/IBinder;I)Z
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_0

    :catchall_0
    :goto_0
    return-void
.end method
