# 技术笔记

接手开发前看这个。按 App 7.09.0202（`com.yhkj.gcxy`，uni-app，`__UNI__54656B9`）写的。

## 整体怎么工作

1. App 的「学生课表查询」是一个网页（学校的正方教务系统 `jwglxt`），用 UTS 写的 webview 组件打开。
2. `patch/SchedulePatch.smali` 被插进 `MyWebViewClient.onPageFinished`：每个网页加载完，都把 `assets/schedule_beautify.js` 用 `evaluateJavascript` 注入进去。
3. `schedule_beautify.js` 判断是不是课表页（网址里有 `xskbcx`/`kbcx`、标题里有「课表」、或者页面上有课表表格），是的话就在 Shadow DOM 里画自己的课表，盖在原网页上面。原网页还在下面，切换学期、查询都是操作原网页的控件。
4. `patch/webpage_week.js` 插在 App 的 `webPage.js` 里，负责向学校校历要「今天是第几周」，发给网页。

## 课程数据从哪来

- 钩住 `XMLHttpRequest`：网址里有 `kb`/`xskbcx`/`xsgrkb` 的请求返回后，读 JSON 里的 `kbList`（见 `handleKbJson`）。
  - 字段：`xqj` 星期几、`jcs` 节次（`"1-2"`）、`kcmc` 课程名（带 ★☆◆■@& 表示理论/实验/上机/实践/线上/线下）、`zcd` 周次（`"1-8周,10-17周"`、`"2-16周(双)"`）、`cdmc` 教室、`xm` 老师，另有 `jxbmc`、`kcxz`、`xf`、`khfsmc`、`xqmc`。
  - `rqazcList` 在这所学校是空的，JSON 里也没有当前周、开学日期。
- 拿不到 JSON 时，退回去解析页面上的课表表格（`parseTableDom`）。
- 学期下拉框是 `#xnm`（学年，值是 `2026`，文字 `2026-2027`）、`#xqm`（学期，第 1 学期值是 `3`、第 2 学期是 `12`），查询按钮 `#search_go`，没课表时页面上有「尚无您的课表」。查询是 POST，`xnm`、`xqm` 在请求体里，`handleKbJson` 按请求体认这次返回是哪个学期的。
- 学年下拉框里有还没到的学年（2029-2030 之类），页面默认选的学期也不一定对。所以**打开时自动找学期**（`autoStep`）：
  1. 本学期：App 校历的第 1 周周一在 7–12 月算第 1 学期、1–6 月算第 2 学期（只在那个学期的第 -6～24 周内用）；没有就按日期，8 月到次年 1 月算第 1 学期，2–7 月算第 2 学期。
  2. 先查本学期，没课再查上学期，都没课就停在本学期。页面默认就是本学期时，先等页面自己查完（最多 3.5 秒），再自己从接口取一次。
  - **课只认接口返回的 JSON。** 学校页面上的表格，补丁读出来的周次是错的（2026-12-04 在手机上读出来全在第 2–3 周，「这周没有课」）。页面自己的第一次查询在注入前发出，钩不到，所以页面表格只用来判断「页面自己查完了」，自动找学期时不显示表格里的课。只有钩不到任何接口返回时，才退回去读表格。
  3. **页面自己的查询没回来时，点「查询」没反应**（刚打开时最容易碰上）。所以每次自己查都要等页面空闲（按钮能点、没有在途的课表请求）再点；点完 1.5 秒内没看到这个学期的请求发出去，就再点，最多 4 次。只认真正发出去、又回来的结果，不拿页面上旧的「尚无您的课表」当结果。
  4. 找的过程中只转圈，表头按要查的学期显示周次和日期，不显示旧学期的课，也不显示「这学期没有课表」。
  5. 兜底：找完了，这学期明明查到有课却没显示出来，就自己再查一次。
  6. 用户自己换过学期就不再自动换。「调试信息」里有本学期、页面默认学期、已经查过的学期，还有每一步的记录（第几秒发了哪个学期的请求、返回几门课），刚打开就不对的话看这里。
  7. 计时用 `performance.now()`（模拟页把 `Date.now()` 固定住了，而且系统时间被改也不受影响）。

## 本周是第几周

- 存的是「这个学期第 1 周的周一是哪天」（`YYYY-MM-DD`），按学期分开存。
- 来源优先级（`resolveAnchor`）：手动校准 > App 校历 > 课表接口 > 旧版设置。
- App 校历（还有旧版设置）的第 1 周周一只用在它自己那个学期上（按上面的规则从日期算出学期，再对到下拉框的值），手动换到别的学期再换回来也能用。
- 设置存在教务网页的 `localStorage`：`yhkj_kb_prefs_v4`（旧版 `yhkj_kb_prefs_v3` 会自动迁移）。

### App 校历这条链路（`webpage_week.js`）

App 的日历接口能拿到周次，但要按这个顺序：

1. 门户代码：本地存储 `_newOfficeHallApp_myPortal`（`code`、`childPortalCode`）。
2. `cPortalInfo/getComponentList?modeType=APP&portalInfoCode=…&portalInfoChildCode=…` → `content.indexCardList` 里 `categoryCode === "TODAY_SCHEDULE"` 那一项的 `componentCode`（拿不到就用日程页写死的 `Wv2x421`）。
3. 用这个代码同时问：
   - `calendarTeachYear/todaySchedule?pageNum=1&pageSize=0&componentCode=…` → `content.week`，例如「第14周」
   - `calendarTeachYear/listTeachYearActionMonthly?componentCode=…&yearMonthFrom=YYYY-MM&yearMonthTo=YYYY-MM` → `content.weekNames`，本月每一行（从包含 1 号的那周的周一算）的周名
4. 返回码 `40001` 是成功。

**App 自己的坑，别踩：**

- App 的请求函数（webPage.js 里的 `fe`、app-service.js 里的 `An`）会把所有 `/business-center-calendar/` 地址改成 `<base_url>/business-center-calendar/undefined`。`base_url` 一定有值，所以 App 自带的日历功能其实全是坏的，首页「今日日程」也从来拿不到周次。所以补丁自己发 `uni.request`：地址自己拼，请求头和签名照抄 `fe`（`Yi` 补参数、`go` 生成随机数、`mo` 算签名）。
- `fe` 出错会弹 toast；碰到登录失效的返回码还会调用 `bo()`，**把登录信息清空**。补丁里不要用 `fe`。

### 周次怎么传进网页

- App 调 `receiveMsgFromNative('…')`，实际是 `webView.loadUrl("javascript:receiveMsgFromNative('…')")`。网页里的脚本接管了 `window.receiveMsgFromNative`。
  - `__YHKJ_OFFICIAL_WK__:<周>:<毫秒时间戳>`：那一刻是第几周。网页按时间戳换算，不怕消息是好几天前存的。
  - `__YHKJ_DBG__:<文字>`：诊断信息，显示在「··· → 调试信息」里。
  - 消息会进 `javascript:` 地址，所以不能有 `'` `"` `\` `%` `#` 和换行。
- App 只在**网页标题变化**（`onReceivedTitle`）而且标题里有「课表」时才会去要周次、发消息。注入时机比标题晚，第一次的消息可能丢，所以：App 那边会在 0.8/2.5/5/9 秒各发一次；网页这边如果今天还没收到，会在标题末尾加或去掉一个零宽字符（U+200B），让 App 再发一次（`requestWeekFromApp`）。

## 补丁开关

- 「我的 → 关于」里「检查更新」下面一行「补丁功能」开关，一键打开 / 关闭**所有功能补丁**：关掉以后课表页是学校原来的样子（注入器不注入），也不向校历要周次。下次进课表页生效。
- 补丁版本、检查更新和这个开关本身不归它管：关掉了照样能更新，也能再打开。
- 状态存在 SharedPreferences `zhgc_patch` 的 `enabled`（默认 `true`，读不到也当打开），Java 类 `com.zhgc.kebiao.ZhgcSwitch`（`patch/java/ZhgcSwitch.java`）：
  - 注入器 `SchedulePatch.smali` 一开头调 `ZhgcSwitch.enabled(WebView)`，关着就 `return`；
  - `webpage_week.js`、`app_update.js` 用 `plus.android.importClass("com.zhgc.kebiao.ZhgcSwitch")` 调 `enabled(Context)` / `set(Context, boolean)`（Context 用 `plus.android.runtimeMainActivity()`），出错都当开着。
- 开关那一行是 `apply.py` 插在「关于」页「检查更新」那一行后面的（`ABOUT_ROW`），写法照抄 App 自己别的页面的 `createElementVNode("switch", …, null, 40, ["checked","onChange"])`，状态在 `o.zhgcOn`。
- **以后加新的功能补丁，开始干活前都要先看这个开关。**
- 我们的 Java 类（`patch/java/`）不管有没有设置 `UPDATE_URL` 都会放进 App（注入器要用开关）；改了 Java 要运行 `dev/make-smali.sh` 重新生成 `patch/smali/`。

## 一键更新（可选，见 server/README.md）

- 服务器上的容器（`server/server.py`）每 3 分钟 `git ls-remote` 看一次仓库：`main` → 正式版（`www/latest.json`），`test` → 测试版（`www/test/latest.json`，版本后面带「测试版」，`apk` 写成 `test/…`）。打包就是在容器里跑仓库的 `build.sh`，环境变量传 `UPDATE_URL`（= `PUBLIC_URL`）、签名文件、`PATCH_LABEL`。`test` 跟 `main` 是同一个提交（已经合并）时撤下测试版。
- 只在 `PUBLIC_URL` 的路径下面提供文件，路径就是访问口令。首页（`server/page.html`）每几秒读一次 `status.json`，显示正在做什么、上次检查的结果、两个版本、打包失败的原因（完整日志在 `logs/…`）；「马上检查」是 `POST check`。
- **什么时候重新打包**：拉到新提交后算「打包输入指纹」：git 里会进 App 的文件（除了 `docs/`、`dev/`、`server/`、`.github/`、`*.md`、`LICENSE`、`.gitignore`、`local.conf.example`，别的都算，包括以后新加的）+ 原版 APK + 打包设置（`PUBLIC_URL`、签名文件、别名、apktool 版本）。跟上次打包的一样就不打，只在页面上写一句；测试版的指纹跟正式版一样也不单独出。同一个指纹打包失败过不会反复重试，点「马上检查」会再试一次。

- `local.conf` 里有 `UPDATE_URL` 时，`apply.py` 把 `patch/app_update.js` 插到 `app-service.js` 最前面（`/*YHKJ-UPD-START*/…END*/`），定义全局的 `__YHKJ_UPD__`，再改「我的 → 关于」页（`packagesMy/my/aboutApp`，组件里的响应式对象叫 `o`）两处：
  - `showModal:()=>{n.value.open("about")}`（点「检查更新」）→ 调 `__YHKJ_UPD__.click(o)`
  - `o.versionName=e.appWgtVersion,`（打开页面时设版本号）→ 后面加 `__YHKJ_UPD__.mount(o)`
  - 状态都写在 `o.versionName` 里（页面显示「版本：V」+ 它），不弹窗。
- **每次打包会变的东西**（更新地址、版本号、打包编号）写在 `www/zhgc-patch.json`，`app_update.js` 运行时用 `plus.io` 读 `_www/zhgc-patch.json`。别再写进 `app-service.js`：它压缩后将近 1 MB，每次都变的话增量补丁就大了。
- **增量更新**：
  - 服务器（`server/zdelta.py`）发布新版时，给 `www/`、`www/test/` 里留着的最近 6 个旧安装包各做一个补丁 `patches/<旧包 SHA-256 前 16 位>-<编号>.zdelta`，生成完自己还原一遍核对，写进 `latest.json` 的 `patches`（旧包 SHA-256 → 文件、大小）。
  - 格式 ZDLT1（APK 是 zip，按文件比）：一样的文件写成「从旧包复制」，变了的文件、签名块、目录写成新内容（zlib）。详细见 `patch/java/ZhgcDelta.java` 开头。
  - 手机上：`plus.android.importClass("com.zhgc.kebiao.ZhgcDelta")`，`runtimeMainActivity().getPackageCodePath()` 拿到已装的 APK，后台算 SHA-256（`hashAsync` / `selfSha`），有对应补丁就下补丁，`applyAsync` 后台还原到 `_doc/update/zhgc-kebiao-<编号>.apk`，`status()` 是 `ok` 才安装。哪一步不行都改为下完整安装包。
  - Java 类的源码是 `patch/java/ZhgcDelta.java`，改了要运行 `dev/make-smali.sh`（javac → d8 → apktool 反编译）重新生成 `patch/smali/`，一起提交。`apply.py` 把它放进 `MyWebViewClient` 所在的 smali 目录（classes3）。
  - 大小（5 Mbps）：只改课表页约 190 KB（0.3 秒）；改了 `app_update.js` / `webpage_week.js` 约 1 MB；改了 smali 约 2.5 MB（classes3.dex 整个变）；完整包 37 MB（1 分钟）。apktool 每次打包都把当前时间写进文件头，所以 1000 多个文件头总是不一样，占了补丁里大约 50 KB。
- 下载、安装用 App 自带的 `plus.downloader.createDownload(…, {filename:"_doc/update/"})` 和 `plus.runtime.install`，跟 App 自己的升级（`components/changeVersion.vue`）一样。App 有 `REQUEST_INSTALL_PACKAGES` 权限，`usesCleartextTraffic="true"`，所以服务器用 http 就行。
- **版本号**：仓库根目录的 `VERSION`（`1.0.0` 这样）。改了 App 就加一：修 bug 加第三位，加功能加第二位。测试版显示「v1.1.0 测试版」。关于页写「补丁 v1.0.0」，网页上另外显示打包时间。
- **新旧怎么比**：手机同时问 `latest.json` 和 `test/latest.json`，比 `[主, 次, 修订, 正式版 1 / 测试版 0, 打包编号]`，装比自己新的里面最新的。打包编号 = 打包时间 `yyyymmddHHMMSS`。所以：版本号大的优先；同一个版本号，正式版比测试版新；再一样比打包时间（测试版改了几次、忘了改版本号都能更新）。测试的时候 `test` 分支要先把版本号加一，不然装着正式版的手机不会更新到测试版（服务器首页会提醒）。`_doc/update/` 里已经装上的旧安装包（编号 ≤ 自己）打开关于页时删掉。
- 安全靠安卓的签名校验：只有同一个 `local-patch.keystore` 签的 APK 能覆盖安装。

## 界面约定

- 作者手机上课表网页的可用区域是 **357×700**（CSS 像素），`dev/shot.mjs` 默认就是这个尺寸。
- 作息表在 `PERIOD_TIMES`（1–13 节）；`SECTION_ENDS` 是上午/中午/下午/晚上的分隔线。每节 `ROW_PX = 58`。
- 一直显示 7 列；整个学期周末都没课时，周六日只占半列宽。
- 左上角月份按这周的周四算；日期两位数，今天写「今」。
- **不要弹窗**：加载、刷新都只转圈（下拉区、顶栏日期后面、首屏课表中间）。
- **加载时不清空课表**：`startLoading()` 以后，新数据回来之前，旧的课程、周次、日期都不动；回来以后一起换（`handleKbJson` 末尾）。
  - `semKey()` 是正在显示的学期，`selectSemKey()` 是下拉框里正在查询的学期。
  - 切换学期后要回到本周，用 `pendingWeekReset`，等数据回来再做。
- 下拉刷新会回到本周。
- 别做出「AI 味」：浅色卡片加彩色左边条、描边、阴影、胶囊按钮、emoji、长篇说明文字都不要。

## App 更新以后

1. 从手机导出新的 `base.apk`，运行 `./build.sh`。
2. `apply.py` 报「出现 0 次」时，用 `build/decoded/` 里新解包出来的文件找新的插入位置：
   - **smali**：`smali*/uts/sdk/modules/appWebview/MyWebViewClient.smali` 里 `onPageFinished` 开头的 `invoke-super`。
   - **webPage.js**：搜 `getEvaluateData(`，里面处理 `i.name==="title"` 的那段（会调 `uni.setNavigationBarTitle`）。把 `apply.py` 里的 `WEB_ANCHOR` 改成新的写法。
   - **app-service.js**（一键更新、补丁开关）：搜 `aboutApp-version`，找关于页组件里的 `showModal`、`o.versionName=e.appWgtVersion` 和「检查更新」那一行，改 `apply.py` 里的 `ABOUT_CLICK`、`ABOUT_MOUNT`、`ABOUT_ROW`。
3. 压缩后的变量名可能变，要同步改 `webpage_week.js`：
   - 标题事件对象（现在是 `i`）、页面组件（`t`，`t.$refs.webViewRef`）
   - 接口地址表（`re`，里面有 `todaySchedule`、`getComponentList`）
   - `fe` 里用到的 `Yi`、`go`、`mo`：搜 `function fe(` 就能看到
4. `node dev/test-webpage-week.mjs`、`node dev/test-app-update.mjs` 跑通，再装手机看「调试信息」里的 App 诊断。
5. 学校 App 升级后，旧补丁的一键更新装不了新版（新版要用新的原版 APK 重新打包），手动装一次新打的包。

## 调试

- 手机上：课表右上角「···」→「调试信息」，能看到课程来源、本周的来源和第 1 周周一、App 发来的消息和诊断、教务 JSON 的字段名，还有每门课解析出来的周次。
- 电脑上：`dev/` 里的模拟页可以模拟各种情况（见 [dev/README.md](../dev/README.md)）。
