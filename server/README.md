# 更新服务器（Docker）

部署在你自己的服务器上，做两件事：

1. **自己打包**：每 3 分钟看一次 GitHub 仓库。`main` 分支有新提交就打**正式版**，`test` 分支有新提交就打**测试版**。打包用的是仓库里的 `build.sh`，跟在 Mac 上打的一样。
2. **给 App 更新**：手机上 **我的 → 关于** 的版本那一行会显示补丁版本，有新版时后面写「有新版 …」。点 **检查更新** 就下载，再点系统弹出来的「安装」。正式版、测试版哪个新装哪个。

所以改完代码只要推到 GitHub：

- 推到 `test` 分支 → 几分钟后手机上能装测试版，试一下；
- 没问题就合并进 `main` → 打正式版，测试版自动撤下。

不用在 Mac 上打包，也不用传安装包。

## 部署

需要：一台装了 Docker（带 `docker compose`）的 Linux 服务器，一个对外的端口（默认 8090）。

1. 把仓库里的 `server/` 目录放到服务器上（`git clone` 整个仓库也行），进到这个目录。

2. 放签名文件：把 Mac 上仓库根目录的 `local-patch.keystore` 拷到 `server/data/local-patch.keystore`。
   **必须是同一个文件**：安卓只接受同一个签名的 APK 覆盖安装，换了签名手机上就装不上。

3. 写设置：`cp .env.example .env`，至少改这两项：
   - `PUBLIC_URL`：手机访问这个服务的地址，会打包进 App。只有这个路径下面能访问，路径就是访问口令，安装包不会被别人随便下到。路径可以是一段随机字母（`http://1.2.3.4:8090/k7x9q2mvb4/`），也可以是 4～5 个互不相关的英文单词用 `-` 连起来（`http://1.2.3.4:8090/maple-river-orbit-velvet/`），好记又难猜。
     - 只能有字母、数字和 `-` `_` `.` `~`，不要空格和中文，最好全小写（手机浏览器里好输入），结尾要有 `/`。
     - 别用跟项目、学校、自己有关的词（`zhgc`、`kebiao`、`update`、名字……）：仓库是公开的，这些容易被猜到。
     - **第一次装之前就定好**：地址写进 App 以后再改，手机上要重新手动装一次。
   - `KS_PASS`：签名文件的密码（没改过就是 `123456`）。

   国内服务器连 GitHub、Debian 软件源慢的话，再填 `.env` 里的 `REPO_URL`（换成能用的镜像）、`DEBIAN_MIRROR`、`APKTOOL_URL`。

4. 启动：

   ```bash
   docker compose up -d --build
   docker compose logs -f        # 看它下载原版 APK、打包（第一次几分钟）
   ```

   学校原版 APK 会自动从学校官网的下载接口下载到 `data/base.apk`；下不了的话自己放一个进去。

5. 云服务器控制台的「安全组 / 防火墙」放行 8090（TCP 入方向）。

6. **手机上最后手动装一次**：用手机浏览器打开 `PUBLIC_URL`，点正式版的「下载安装包」，装上。以后就都在 App 里更新了。第一次更新时，安卓会让你允许「智慧重工程」安装未知应用。

## 平时

- 浏览器打开 `PUBLIC_URL`：正式版、测试版各是哪个版本、哪个提交，上次打包有没有失败（失败的话显示原因），学校 App 有没有出新版本。「马上检查」不用等 3 分钟。
- `docker compose logs -f`：看打包过程。打包日志在 `data/logs/`。
- 同一个提交打包失败了不会反复重试：推新提交，或者点「马上检查」再试。
- 学校 App 出了新版本：首页会提示。补丁可能要跟着改（见 docs/NOTES.md「App 更新以后」）；改好以后删掉 `data/base.apk` 再点「马上检查」，就会下载新版重新打包。
- 改了 `PUBLIC_URL`：手机上要按第 6 步重新手动装一次（旧的包还在问旧地址）。
- 更新服务器自己的代码：`git pull` 以后 `docker compose up -d --build`。

## data/ 里有什么

| | |
|---|---|
| `local-patch.keystore` | 签名文件（你放的） |
| `base.apk` | 学校原版 APK |
| `www/` | 对外的文件：`latest.json` + 正式版安装包；`www/test/` 测试版 |
| `repo/` | 拉下来的代码和解包缓存 |
| `logs/` | 打包日志（留最近 20 个） |
| `state.json` | 打过哪个提交、出过什么错 |

## 安全

- 签名文件在服务器上：谁拿到它和密码，就能做出能覆盖安装到你手机上的 APK。服务器的登录要管好。
- 用 http 就行：手机只装同一个签名的 APK，传输中被换掉的安装包装不上去。
- `PUBLIC_URL` 别发给别人：知道地址就能下载安装包（里面是学校的 App）。

## 不用 Docker 试一下

```bash
DATA_DIR=/tmp/zhgc-data PUBLIC_URL=http://127.0.0.1:18767/test/ PORT=18767 KS_PASS=123456 \
  BUILD_TOOLS=~/Library/Android/sdk/build-tools/37.0.0 python3 server/server.py
```

`/tmp/zhgc-data` 里先放 `local-patch.keystore` 和 `base.apk`。`REPO_URL` 可以指到本机的一个 git 仓库，用来测还没推上去的改动。
