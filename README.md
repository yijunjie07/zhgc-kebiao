# zhgc-kebiao

给「智慧重工程」App 里的教务课表（正方「学生课表查询」页）换一个好用的界面：

- 打开就是本周，自动从学校校历拿周次；左上角显示月份，每天显示日期，今天标「今」
- 左边是作息表（1–13 节的上下课时间），今天那一列有「现在」时间线
- 左右滑动换周，点「第 N 周」选周；下拉刷新（回到本周）
- 课程块实色、一屏放下一天；点开看时间、教室、老师、周次
- 加载时只转圈，不弹窗，也不会把课表清空

做法：拿原版 APK，用 apktool 解包，打上 `patch/` 里的补丁，再打包签名。补丁在 App 打开教务网页时注入 `schedule_beautify.js`，在原网页上面盖一层自己的课表。**这个仓库不包含原 App 的任何代码和安装包。**

## 需要的工具

| 工具 | 用途 | 测试过的版本 |
|---|---|---|
| [apktool](https://apktool.org/) | 解包 / 打包 APK | 3.0.3 |
| JDK（`keytool`） | 生成签名文件 | 21+ |
| Android SDK build-tools（`zipalign`、`apksigner`） | 对齐、签名 | 36 / 37 |
| Python 3 | 打补丁 | 3.9+ |
| Node.js 22+、Google Chrome | 只有 `dev/` 里的预览和测试要用 | 26 |

macOS 上：`brew install apktool`，build-tools 用 Android Studio 的 SDK Manager 装。

## 准备原版 APK

放在仓库根目录，文件名 `base.apk`。两种办法：

**从学校官网下载**：打开 [App 下载页](https://i.cqpue.edu.cn/new-office-hall-pc/#/app-download) 下载安卓版。页面上的链接来自这个接口的 `androidUrl`，页面显示不出来的时候直接看接口：

```bash
curl -s https://i.cqpue.edu.cn/business-center-front/cConfigInfo/getLatestVersion
# {"content":{"version":"V7.09.0202","androidUrl":"https://…/7.09.0202-智慧重工程__….apk", …}}
```

**从自己手机导出**：

- 有电脑：手机开 USB 调试，`adb shell pm path com.yhkj.gcxy` 拿到路径，再 `adb pull <路径> base.apk`。
- 没电脑：用手机上能提取安装包的 App（比如 MT 管理器的「安装包提取」）导出「智慧重工程」，再传到电脑上。

补丁是按 **7.09.0202** 做的，这个版本的 SHA-256 是：

```
a61d3f81a428aec09cd9fe2ce7b1d11f4ea57b9c1545baa4db04e71933d141bd
```

可以用 `shasum -a 256 base.apk` 核对。版本不一样的话，可能要更新插入位置（见 [docs/NOTES.md](docs/NOTES.md#app-更新以后)）。

## 打包和安装

```bash
./build.sh                 # 输出 dist/zhgc-kebiao.apk
adb install -r dist/zhgc-kebiao.apk
```

- 第一次运行会在根目录生成签名文件 `local-patch.keystore`。**以后一直用它**，换了签名手机上就没法覆盖安装；别删，也别提交。
- 签名跟官方版不一样，第一次装要先卸载官方版（要重新登录）。

### 补丁开关

App 里 **我的 → 关于 → 补丁功能**，一键打开 / 关闭所有功能补丁：关掉以后课表页是学校原来的样子，再打开就恢复。补丁版本、检查更新和开关本身一直都在。

### 一键更新（可选）

有自己的服务器的话，可以在上面跑一个 Docker 容器：它自己从 GitHub 拉代码打包（`main` 分支是正式版，`test` 分支是测试版），手机上 **我的 → 关于 → 检查更新** 就能装新版，不用再传安装包。见 [server/README.md](server/README.md)。

## 开发

主要改 `patch/schedule_beautify.js`。不用每次都打包装手机：

```bash
node dev/serve.mjs         # 打开 http://127.0.0.1:18765/dev/preview.html
```

预览页里有一个跟手机一样大（357×700）的课表，右边能切换场景：上课中、网络慢、没认出本周、寒假……鼠标拖动当手指用。数据是假的。

```bash
node dev/shot.mjs 'now=2026-12-03T14:20&app=14' /tmp/kb shot:main   # 无头 Chrome 截图
node dev/test-webpage-week.mjs                                      # 测「向校历要本周」那段
node dev/test-app-update.mjs                                        # 测一键更新那段
```

更多见 [dev/README.md](dev/README.md)。接手开发前建议先看 [docs/NOTES.md](docs/NOTES.md)：注入原理、周次从哪来、App 自己的几个坑、界面上的约定。

## 目录

```
patch/
  schedule_beautify.js   课表页面（注入到教务网页里，主要在这里开发）
  SchedulePatch.smali    注入器：读 assets 里的脚本，evaluateJavascript 进网页
  webpage_week.js        插进 App webPage.js：打开课表时向学校校历要本周
  app_update.js          插进 App app-service.js：「我的 → 关于」里的一键更新（可选）
  java/                  我们的 Java 类：ZhgcSwitch 补丁开关、ZhgcDelta 增量更新（smali/ 是 dev/make-smali.sh 生成的）
  apply.py               把上面这些打进 apktool 解包目录
  release_info.py        生成一键更新用的 dist/latest.json
build.sh                 原版 APK → 解包 → 打补丁 → 打包 → 对齐 → 签名
server/                  一键更新的服务器（Docker）：自己拉代码打包，给 App 提供新版和增量补丁
VERSION                  补丁的版本号（改了 App 就加一）
local.conf.example       在 Mac 上打包时也要一键更新的话，写更新地址（复制成 local.conf）
dev/                     本地模拟页、预览、截图脚本、测试
docs/NOTES.md            技术笔记
```

## 说明

- 这是个人项目，跟学校、App 开发商都没有关系。
- 仓库里只有补丁和工具。原版 APK 请从自己手机导出；打包出来的 APK 自己用，不要上传或分发。
- 补丁只改显示：课程数据还是教务系统给的，用的是你自己的登录状态，不会修改任何教务数据。

## 许可

[MIT](LICENSE)（只适用于本仓库里的代码）
