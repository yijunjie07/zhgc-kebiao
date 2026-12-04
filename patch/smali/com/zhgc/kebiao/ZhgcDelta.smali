.class public final Lcom/zhgc/kebiao/ZhgcDelta;
.super Ljava/lang/Object;
.source "ZhgcDelta.java"


# static fields
.field private static volatile hashing:Z = false

.field private static volatile selfSha:Ljava/lang/String; = ""

.field private static volatile status:Ljava/lang/String; = ""


# direct methods
.method static constructor <clinit>()V
    .locals 0

    return-void
.end method

.method private constructor <init>()V
    .locals 0

    .line 38
    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    return-void
.end method

.method static synthetic access$002(Ljava/lang/String;)Ljava/lang/String;
    .locals 0

    .line 33
    sput-object p0, Lcom/zhgc/kebiao/ZhgcDelta;->selfSha:Ljava/lang/String;

    return-object p0
.end method

.method static synthetic access$100(Ljava/lang/String;)[B
    .locals 0
    .annotation system Ldalvik/annotation/Throws;
        value = {
            Ljava/lang/Exception;
        }
    .end annotation

    .line 33
    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcDelta;->sha256(Ljava/lang/String;)[B

    move-result-object p0

    return-object p0
.end method

.method static synthetic access$200([B)Ljava/lang/String;
    .locals 0

    .line 33
    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcDelta;->hex([B)Ljava/lang/String;

    move-result-object p0

    return-object p0
.end method

.method static synthetic access$302(Z)Z
    .locals 0

    .line 33
    sput-boolean p0, Lcom/zhgc/kebiao/ZhgcDelta;->hashing:Z

    return p0
.end method

.method static synthetic access$402(Ljava/lang/String;)Ljava/lang/String;
    .locals 0

    .line 33
    sput-object p0, Lcom/zhgc/kebiao/ZhgcDelta;->status:Ljava/lang/String;

    return-object p0
.end method

.method public static apply(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V
    .locals 22
    .annotation system Ldalvik/annotation/Throws;
        value = {
            Ljava/lang/Exception;
        }
    .end annotation

    .line 90
    new-instance v1, Ljava/io/DataInputStream;

    new-instance v0, Ljava/io/BufferedInputStream;

    new-instance v2, Ljava/io/FileInputStream;

    move-object/from16 v3, p1

    invoke-direct {v2, v3}, Ljava/io/FileInputStream;-><init>(Ljava/lang/String;)V

    const/high16 v3, 0x10000

    invoke-direct {v0, v2, v3}, Ljava/io/BufferedInputStream;-><init>(Ljava/io/InputStream;I)V

    invoke-direct {v1, v0}, Ljava/io/DataInputStream;-><init>(Ljava/io/InputStream;)V

    .line 91
    new-instance v2, Ljava/io/RandomAccessFile;

    const-string v0, "r"

    move-object/from16 v4, p0

    invoke-direct {v2, v4, v0}, Ljava/io/RandomAccessFile;-><init>(Ljava/lang/String;Ljava/lang/String;)V

    const/4 v0, 0x6

    .line 94
    :try_start_0
    new-array v0, v0, [B

    .line 95
    invoke-virtual {v1, v0}, Ljava/io/DataInputStream;->readFully([B)V

    .line 96
    const-string v5, "ZDLT1\n"

    new-instance v6, Ljava/lang/String;

    const-string v7, "US-ASCII"

    invoke-direct {v6, v0, v7}, Ljava/lang/String;-><init>([BLjava/lang/String;)V

    invoke-virtual {v5, v6}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v0

    if-eqz v0, :cond_b

    .line 99
    invoke-virtual {v1}, Ljava/io/DataInputStream;->readLong()J

    move-result-wide v5

    const/16 v0, 0x20

    .line 100
    new-array v7, v0, [B

    .line 101
    invoke-virtual {v1, v7}, Ljava/io/DataInputStream;->readFully([B)V

    .line 102
    new-array v0, v0, [B

    invoke-virtual {v1, v0}, Ljava/io/DataInputStream;->readFully([B)V

    .line 103
    invoke-virtual {v1}, Ljava/io/DataInputStream;->readInt()I

    move-result v0
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_4

    .line 104
    const-string v8, "\u8865\u4e01\u574f\u4e86"

    if-ltz v0, :cond_a

    const v9, 0xf4240

    if-gt v0, v9, :cond_a

    .line 107
    :try_start_1
    new-array v9, v0, [B

    .line 108
    new-array v10, v0, [J

    .line 109
    new-array v11, v0, [J

    const/4 v13, 0x0

    :goto_0
    if-ge v13, v0, :cond_3

    .line 111
    invoke-virtual {v1}, Ljava/io/DataInputStream;->readByte()B

    move-result v4

    aput-byte v4, v9, v13

    if-nez v4, :cond_0

    .line 113
    invoke-virtual {v1}, Ljava/io/DataInputStream;->readLong()J

    move-result-wide v16

    aput-wide v16, v10, v13

    const-wide/16 v16, 0x0

    goto :goto_1

    :cond_0
    const-wide/16 v16, 0x0

    const/4 v14, 0x1

    if-ne v4, v14, :cond_2

    .line 117
    :goto_1
    invoke-virtual {v1}, Ljava/io/DataInputStream;->readLong()J

    move-result-wide v14

    aput-wide v14, v11, v13

    cmp-long v4, v14, v16

    if-ltz v4, :cond_1

    add-int/lit8 v13, v13, 0x1

    goto :goto_0

    .line 119
    :cond_1
    new-instance v0, Ljava/io/IOException;

    invoke-direct {v0, v8}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw v0

    .line 115
    :cond_2
    new-instance v0, Ljava/io/IOException;

    invoke-direct {v0, v8}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw v0

    :cond_3
    const-wide/16 v16, 0x0

    .line 122
    new-instance v4, Ljava/util/zip/InflaterInputStream;

    new-instance v8, Ljava/util/zip/Inflater;

    invoke-direct {v8}, Ljava/util/zip/Inflater;-><init>()V

    invoke-direct {v4, v1, v8, v3}, Ljava/util/zip/InflaterInputStream;-><init>(Ljava/io/InputStream;Ljava/util/zip/Inflater;I)V

    .line 123
    const-string v8, "SHA-256"

    invoke-static {v8}, Ljava/security/MessageDigest;->getInstance(Ljava/lang/String;)Ljava/security/MessageDigest;

    move-result-object v8

    .line 124
    new-instance v13, Ljava/io/BufferedOutputStream;

    new-instance v14, Ljava/io/FileOutputStream;

    move-object/from16 v15, p2

    invoke-direct {v14, v15}, Ljava/io/FileOutputStream;-><init>(Ljava/lang/String;)V

    invoke-direct {v13, v14, v3}, Ljava/io/BufferedOutputStream;-><init>(Ljava/io/OutputStream;I)V
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_4

    .line 125
    :try_start_2
    new-array v3, v3, [B

    move-wide/from16 v18, v16

    const/4 v14, 0x0

    :goto_2
    if-ge v14, v0, :cond_7

    .line 128
    aget-byte v15, v9, v14
    :try_end_2
    .catchall {:try_start_2 .. :try_end_2} :catchall_2

    if-nez v15, :cond_4

    move-object v15, v13

    .line 129
    :try_start_3
    aget-wide v12, v10, v14

    invoke-virtual {v2, v12, v13}, Ljava/io/RandomAccessFile;->seek(J)V

    goto :goto_3

    :cond_4
    move-object v15, v13

    .line 131
    :goto_3
    aget-wide v12, v11, v14
    :try_end_3
    .catchall {:try_start_3 .. :try_end_3} :catchall_0

    :goto_4
    cmp-long v20, v12, v16

    if-lez v20, :cond_6

    move/from16 v21, v0

    move-object/from16 v20, v1

    const-wide/32 v0, 0x10000

    .line 133
    :try_start_4
    invoke-static {v0, v1, v12, v13}, Ljava/lang/Math;->min(JJ)J

    move-result-wide v0

    long-to-int v1, v0

    .line 134
    aget-byte v0, v9, v14

    if-nez v0, :cond_5

    const/4 v0, 0x0

    .line 135
    invoke-virtual {v2, v3, v0, v1}, Ljava/io/RandomAccessFile;->readFully([BII)V

    goto :goto_5

    :cond_5
    const/4 v0, 0x0

    .line 137
    invoke-static {v4, v3, v1}, Lcom/zhgc/kebiao/ZhgcDelta;->readFully(Ljava/io/InputStream;[BI)V

    .line 139
    :goto_5
    invoke-virtual {v15, v3, v0, v1}, Ljava/io/OutputStream;->write([BII)V

    .line 140
    invoke-virtual {v8, v3, v0, v1}, Ljava/security/MessageDigest;->update([BII)V

    int-to-long v0, v1

    sub-long/2addr v12, v0

    add-long v18, v18, v0

    move-object/from16 v1, v20

    move/from16 v0, v21

    goto :goto_4

    :cond_6
    move/from16 v21, v0

    move-object/from16 v20, v1

    add-int/lit8 v14, v14, 0x1

    move-object v13, v15

    goto :goto_2

    :catchall_0
    move-exception v0

    move-object/from16 v20, v1

    goto :goto_6

    :cond_7
    move-object/from16 v20, v1

    move-object v15, v13

    .line 145
    invoke-virtual {v15}, Ljava/io/OutputStream;->close()V
    :try_end_4
    .catchall {:try_start_4 .. :try_end_4} :catchall_1

    cmp-long v0, v18, v5

    if-nez v0, :cond_9

    .line 150
    :try_start_5
    invoke-virtual {v8}, Ljava/security/MessageDigest;->digest()[B

    move-result-object v0

    invoke-static {v0, v7}, Ljava/util/Arrays;->equals([B[B)Z

    move-result v0
    :try_end_5
    .catchall {:try_start_5 .. :try_end_5} :catchall_3

    if-eqz v0, :cond_8

    .line 154
    invoke-virtual/range {v20 .. v20}, Ljava/io/DataInputStream;->close()V

    .line 155
    invoke-virtual {v2}, Ljava/io/RandomAccessFile;->close()V

    return-void

    .line 151
    :cond_8
    :try_start_6
    new-instance v0, Ljava/io/IOException;

    const-string v1, "\u8fd8\u539f\u51fa\u6765\u7684\u6587\u4ef6\u5bf9\u4e0d\u4e0a"

    invoke-direct {v0, v1}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw v0

    .line 148
    :cond_9
    new-instance v0, Ljava/io/IOException;

    const-string v1, "\u5927\u5c0f\u4e0d\u5bf9"

    invoke-direct {v0, v1}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw v0

    :catchall_1
    move-exception v0

    goto :goto_6

    :catchall_2
    move-exception v0

    move-object/from16 v20, v1

    move-object v15, v13

    :goto_6
    move-object v4, v15

    goto :goto_8

    :cond_a
    move-object/from16 v20, v1

    .line 105
    new-instance v0, Ljava/io/IOException;

    invoke-direct {v0, v8}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw v0

    :cond_b
    move-object/from16 v20, v1

    .line 97
    new-instance v0, Ljava/io/IOException;

    const-string v1, "\u4e0d\u662f\u8865\u4e01\u6587\u4ef6"

    invoke-direct {v0, v1}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw v0
    :try_end_6
    .catchall {:try_start_6 .. :try_end_6} :catchall_3

    :catchall_3
    move-exception v0

    goto :goto_7

    :catchall_4
    move-exception v0

    move-object/from16 v20, v1

    :goto_7
    const/4 v4, 0x0

    .line 154
    :goto_8
    invoke-virtual/range {v20 .. v20}, Ljava/io/DataInputStream;->close()V

    .line 155
    invoke-virtual {v2}, Ljava/io/RandomAccessFile;->close()V

    if-eqz v4, :cond_c

    .line 157
    invoke-virtual {v4}, Ljava/io/OutputStream;->close()V

    .line 159
    :cond_c
    throw v0
.end method

.method public static declared-synchronized applyAsync(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)Z
    .locals 3

    const-class v0, Lcom/zhgc/kebiao/ZhgcDelta;

    monitor-enter v0

    .line 70
    :try_start_0
    const-string v1, "running"

    sget-object v2, Lcom/zhgc/kebiao/ZhgcDelta;->status:Ljava/lang/String;

    invoke-virtual {v1, v2}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z

    move-result v1
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    if-eqz v1, :cond_0

    .line 71
    monitor-exit v0

    const/4 p0, 0x0

    return p0

    .line 73
    :cond_0
    :try_start_1
    const-string v1, "running"

    sput-object v1, Lcom/zhgc/kebiao/ZhgcDelta;->status:Ljava/lang/String;

    .line 74
    new-instance v1, Ljava/lang/Thread;

    new-instance v2, Lcom/zhgc/kebiao/ZhgcDelta$2;

    invoke-direct {v2, p0, p1, p2}, Lcom/zhgc/kebiao/ZhgcDelta$2;-><init>(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V

    const-string p0, "zhgc-delta"

    invoke-direct {v1, v2, p0}, Ljava/lang/Thread;-><init>(Ljava/lang/Runnable;Ljava/lang/String;)V

    .line 84
    invoke-virtual {v1}, Ljava/lang/Thread;->start()V
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_0

    .line 85
    monitor-exit v0

    const/4 p0, 0x1

    return p0

    :catchall_0
    move-exception p0

    :try_start_2
    monitor-exit v0
    :try_end_2
    .catchall {:try_start_2 .. :try_end_2} :catchall_0

    throw p0
.end method

.method public static declared-synchronized hashAsync(Ljava/lang/String;)V
    .locals 3

    const-class v0, Lcom/zhgc/kebiao/ZhgcDelta;

    monitor-enter v0

    .line 51
    :try_start_0
    sget-object v1, Lcom/zhgc/kebiao/ZhgcDelta;->selfSha:Ljava/lang/String;

    invoke-virtual {v1}, Ljava/lang/String;->length()I

    move-result v1

    if-gtz v1, :cond_1

    sget-boolean v1, Lcom/zhgc/kebiao/ZhgcDelta;->hashing:Z

    if-eqz v1, :cond_0

    goto :goto_0

    :cond_0
    const/4 v1, 0x1

    .line 54
    sput-boolean v1, Lcom/zhgc/kebiao/ZhgcDelta;->hashing:Z

    .line 55
    new-instance v1, Ljava/lang/Thread;

    new-instance v2, Lcom/zhgc/kebiao/ZhgcDelta$1;

    invoke-direct {v2, p0}, Lcom/zhgc/kebiao/ZhgcDelta$1;-><init>(Ljava/lang/String;)V

    const-string p0, "zhgc-hash"

    invoke-direct {v1, v2, p0}, Ljava/lang/Thread;-><init>(Ljava/lang/Runnable;Ljava/lang/String;)V

    .line 65
    invoke-virtual {v1}, Ljava/lang/Thread;->start()V
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    .line 66
    monitor-exit v0

    return-void

    .line 52
    :cond_1
    :goto_0
    monitor-exit v0

    return-void

    :catchall_0
    move-exception p0

    :try_start_1
    monitor-exit v0
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_0

    throw p0
.end method

.method private static hex([B)Ljava/lang/String;
    .locals 5

    .line 189
    new-instance v0, Ljava/lang/StringBuilder;

    array-length v1, p0

    mul-int/lit8 v1, v1, 0x2

    invoke-direct {v0, v1}, Ljava/lang/StringBuilder;-><init>(I)V

    const/4 v1, 0x0

    .line 190
    :goto_0
    array-length v2, p0

    if-ge v1, v2, :cond_0

    .line 191
    aget-byte v2, p0, v1

    shr-int/lit8 v2, v2, 0x4

    and-int/lit8 v2, v2, 0xf

    const/16 v3, 0x10

    invoke-static {v2, v3}, Ljava/lang/Character;->forDigit(II)C

    move-result v2

    invoke-virtual {v0, v2}, Ljava/lang/StringBuilder;->append(C)Ljava/lang/StringBuilder;

    move-result-object v2

    aget-byte v4, p0, v1

    and-int/lit8 v4, v4, 0xf

    invoke-static {v4, v3}, Ljava/lang/Character;->forDigit(II)C

    move-result v3

    invoke-virtual {v2, v3}, Ljava/lang/StringBuilder;->append(C)Ljava/lang/StringBuilder;

    add-int/lit8 v1, v1, 0x1

    goto :goto_0

    .line 193
    :cond_0
    invoke-virtual {v0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;

    move-result-object p0

    return-object p0
.end method

.method public static main([Ljava/lang/String;)V
    .locals 4
    .annotation system Ldalvik/annotation/Throws;
        value = {
            Ljava/lang/Exception;
        }
    .end annotation

    const/4 v0, 0x0

    .line 198
    aget-object v0, p0, v0

    const/4 v1, 0x1

    aget-object v1, p0, v1

    const/4 v2, 0x2

    aget-object v3, p0, v2

    invoke-static {v0, v1, v3}, Lcom/zhgc/kebiao/ZhgcDelta;->apply(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V

    .line 199
    sget-object v0, Ljava/lang/System;->out:Ljava/io/PrintStream;

    new-instance v1, Ljava/lang/StringBuilder;

    const-string v3, "ok "

    invoke-direct {v1, v3}, Ljava/lang/StringBuilder;-><init>(Ljava/lang/String;)V

    aget-object p0, p0, v2

    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcDelta;->sha256(Ljava/lang/String;)[B

    move-result-object p0

    invoke-static {p0}, Lcom/zhgc/kebiao/ZhgcDelta;->hex([B)Ljava/lang/String;

    move-result-object p0

    invoke-virtual {v1, p0}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;

    move-result-object p0

    invoke-virtual {p0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;

    move-result-object p0

    invoke-virtual {v0, p0}, Ljava/io/PrintStream;->println(Ljava/lang/String;)V

    return-void
.end method

.method private static readFully(Ljava/io/InputStream;[BI)V
    .locals 2
    .annotation system Ldalvik/annotation/Throws;
        value = {
            Ljava/io/IOException;
        }
    .end annotation

    const/4 v0, 0x0

    :goto_0
    if-ge v0, p2, :cond_1

    sub-int v1, p2, v0

    .line 165
    invoke-virtual {p0, p1, v0, v1}, Ljava/io/InputStream;->read([BII)I

    move-result v1

    if-ltz v1, :cond_0

    add-int/2addr v0, v1

    goto :goto_0

    .line 167
    :cond_0
    new-instance p0, Ljava/io/IOException;

    const-string p1, "\u8865\u4e01\u4e0d\u5b8c\u6574"

    invoke-direct {p0, p1}, Ljava/io/IOException;-><init>(Ljava/lang/String;)V

    throw p0

    :cond_1
    return-void
.end method

.method public static selfSha()Ljava/lang/String;
    .locals 1

    .line 46
    sget-object v0, Lcom/zhgc/kebiao/ZhgcDelta;->selfSha:Ljava/lang/String;

    return-object v0
.end method

.method private static sha256(Ljava/lang/String;)[B
    .locals 4
    .annotation system Ldalvik/annotation/Throws;
        value = {
            Ljava/lang/Exception;
        }
    .end annotation

    .line 174
    const-string v0, "SHA-256"

    invoke-static {v0}, Ljava/security/MessageDigest;->getInstance(Ljava/lang/String;)Ljava/security/MessageDigest;

    move-result-object v0

    .line 175
    new-instance v1, Ljava/io/FileInputStream;

    invoke-direct {v1, p0}, Ljava/io/FileInputStream;-><init>(Ljava/lang/String;)V

    const/high16 p0, 0x10000

    .line 177
    :try_start_0
    new-array p0, p0, [B

    .line 179
    :goto_0
    invoke-virtual {v1, p0}, Ljava/io/InputStream;->read([B)I

    move-result v2

    if-lez v2, :cond_0

    const/4 v3, 0x0

    .line 180
    invoke-virtual {v0, p0, v3, v2}, Ljava/security/MessageDigest;->update([BII)V
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    goto :goto_0

    .line 183
    :cond_0
    invoke-virtual {v1}, Ljava/io/InputStream;->close()V

    .line 185
    invoke-virtual {v0}, Ljava/security/MessageDigest;->digest()[B

    move-result-object p0

    return-object p0

    :catchall_0
    move-exception p0

    .line 183
    invoke-virtual {v1}, Ljava/io/InputStream;->close()V

    .line 184
    throw p0
.end method

.method public static status()Ljava/lang/String;
    .locals 1

    .line 42
    sget-object v0, Lcom/zhgc/kebiao/ZhgcDelta;->status:Ljava/lang/String;

    return-object v0
.end method
