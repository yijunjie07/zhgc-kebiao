# 交作业

「智慧学习」是 App 里打开的学校网页 `https://ijx.cqpue.edu.cn/integration_platform/studentApp.html`（Vue 2 单页应用，路由在 `#` 后面），
不在 App 自己的代码里。点「智慧学习 → 课程 → 课程作业 → 某个作业 → 提交作业」进到「提交作业结果」页（`#/mobEditor`，标题「编辑」）。

学校原来的提交页是富文本编辑器（vue-html5-editor），插图片的工具栏要键盘弹出来才显示，很难点到；App 的选文件一次只能选一个，
打开的还是通用的文件选择器。补丁把这一页盖上我们自己的：

- 一个文字框（可以不写）；
- 「图片」：点 + 打开系统相册，一次可以选很多张（最多 30 张），选完马上开始传，同时传两张；
  每张图上写百分比、底下一条进度，等着的写「等待」，没传上的写「重试」（点它再传），右上角 × 删掉；
- 底部按钮：上传中写「上传中 2/5」，有没传上的写「有 1 张没传上，点图片重试」，都好了才能点「提交」
  （学校要「保存」的作业写「保存」）。

## 怎么做的

- **页面脚本** `patch/features/homework/page.js`：注入器注进每个网页，只在 `ijx.cqpue.edu.cn/integration_platform/studentApp*` 上动。
  单页应用换页不会重新注入，所以脚本自己每 0.4 秒（和 `hashchange` 时）看一下是不是在 `#/mobEditor`。
  界面画在 Shadow DOM 里，盖满整个网页，跟学校的样式互不影响；离开这一页（交完返回、按返回键）就撤掉，没传完的取消。
- **找学校的提交页组件**：从 `.mob-editor-box` 的 `__vue__` 拿到 `$root`，往下找有 `saveEditor` 方法、`$el` 是这个元素的组件。
  只在 `editType === "activity"`（交作业 / 实践 / 任务结果）、不是预习（`tchTeachingActivityType !== "PREVIEW"`）时换。
- **上传图片**：照学校编辑器原来的办法（`studentApp.js` 里 `Vue.use(vue-html5-editor, {image: {upload: …}})`）：
  - `POST vm.$publicSingleFile()`（现在是 `https://ijx.cqpue.edu.cn/file-server/fileUpload/publicSingleFile`），表单字段 `file`；
  - 请求头 `Authorization`：登录凭证，先找 `sessionStorage[vm.$cookieIsolation + "_AccessToken"]`，再找 cookie `vm.$cookieCas + "_AccessToken"`（现在在 cookie `_yh_integration_cas_AccessToken` 里）；
  - 返回 `{code: "40001", content: {publicUrl}}`，`publicUrl` 就是图片地址。
  - 大于 1.5 MB 的照片先在网页里压缩（长边 2560、JPEG 85%）再传，压不了或者压完更大就传原图。
- **提交**：文字一行一个 `<div>`，图片一张一个 `<div><img src="图片地址" style="max-width:100%"></div>`（跟原来编辑器插图片一样是 `<img src>`），
  拼好放进组件的 `content`，再调组件自己的 `saveEditor()`：它调 `POST /educationFront/studySpace/submitContent`
  （`submitState`、`tchTeachingActivityCode`、`tchTeachingActivityType`、`textContent` = 两次 `encodeURIComponent` 的 HTML），
  成功提示「提交成功」并返回上一页。失败的话学校页面会提示，我们的按钮恢复，可以再点。
- **打回、保存过的作业**：学校页面会把以前的内容读进 `content`（`GET /educationFront/studySpace/getContent`），
  我们把里面的文字填回文字框、图片算已经传好的。用户动过以后就不再覆盖。
- **一次选多张**（App 那边，核心的 `ZhgcPicker`）：网页 `<input type="file" accept="image/*" multiple>` 时，
  `MyWebChromeClient.onShowFileChooser` 开头插的 `ZhgcPicker.open` 接管，打开透明的 `ZhgcPickActivity`：
  安卓 13 起用系统的照片选择器（不用存储权限），更早的用「选择图片」（`ACTION_GET_CONTENT` + 多选）；选好的图片交回给网页。
  不是「多选 + 只要图片」的、补丁开关关着的，还走 App 原来的。

## 学校页面的几个名字（网站更新后可能会变）

| 用到的 | 在哪 |
|---|---|
| 路由 `#/mobEditor`、组件 `.mob-editor-box` | `studentApp.*.js` 路由表 → chunk 里的 `0QHr` |
| `saveEditor`、`content`、`btnLoading`、`isSave`、`editType`、`tchTeachingActivityType`、`activityTitleStr()`、`commonality.stuPreviewActivity` | 提交页组件 |
| `$publicSingleFile()`、`$cookieIsolation`、`$cookieCas` | `Vue.prototype` 上 |

网站更新以后打不开我们的页面，就是这些变了：会退回学校原来的页面（找不到组件就不换）。

## 调试

- 电脑上：`node dev/homework/test-homework.mjs`（假的提交页 `dev/homework/mock.html` + 假的上传接口，`SHOT=/tmp/hw` 另外存截图）。
- 手机上看真实页面：补丁设置里打开「网页调试」（连点最下面的版本号 7 次才出现，见 [NOTES.md](NOTES.md)「调试」），插电脑，Chrome 打开 `chrome://inspect`。
