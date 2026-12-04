# 交作业

「智慧学习」是 App 里打开的学校网页 `https://ijx.cqpue.edu.cn/integration_platform/studentApp.html`（Vue 2 单页应用，路由在 `#` 后面），
不在 App 自己的代码里。点「智慧学习 → 课程 → 课程作业 → 某个作业 → 提交作业」进到「提交作业结果」页（`#/mobEditor`，标题「编辑」）。

学校原来的提交页是富文本编辑器（vue-html5-editor），工具栏要键盘弹出来才显示，很难点到；App 的选文件一次只能选一个，
打开的还是通用的文件选择器。补丁把这一页盖上我们自己的编辑页，样子参考 [fluxdo](https://github.com/Lingyan000/fluxdo) 的回复框：

- 上面：× 关闭（返回）、「提交作业」（学校要保存的是「保存作业」）、⋯（清空、用学校原来的页面）、圆形的发送按钮；
- 中间写正文，所见即所得；右下角写字数，有图片在传时写「上传中 2/5」，有没传上的用红字写「有 1 张没传上，点图片重试」；
- 下面一张浮起来的工具卡片：
  - 第一行是作业名，右边两个按钮：「编辑」（撤销、恢复、全选、复制、剪切、粘贴）和「光标」（向左 / 右 / 上 / 下移动、扩展选区）；
  - 第二行是常用按钮（默认：图片、粗体、斜体、标题、无序列表、引用、链接、撤销），点 ^ 展开全部：
    上面是常用的，下面按「格式 / 插入 / 编辑」分组；「自定义」可以选哪些放进常用（打勾的是常用，点一下去掉 / 加上，「重置」回到默认），存在本机。
- 功能照学校原来的编辑器：粗体、斜体、下划线、删除线、上标、下标、标题、引用、无序 / 有序列表、左对齐 / 居中 / 右对齐、
  颜色（文字 7 种、背景 5 种）、字号（小、正常、大、特大）、链接 / 去掉链接、表格（选行列）、分隔线、清除格式、撤销 / 恢复。
- 图片：点「图片」打开系统相册，一次可以选很多张（最多 30 张），插在光标处、一张一行，选完马上开始传，同时传两张；
  每张图上写百分比、底下一条进度，等着的写「等待」，没传上的写「重试」（点它再传），右上角 × 删掉。
- 没交的内容自动存草稿（这个作业下次进来还在），交上去以后删掉。

## 怎么做的

- **正文**：`contenteditable` + `document.execCommand`（`styleWithCSS` 打开，颜色、粗体这些写成 `style`），在 Shadow DOM 里也能用（选区用 `shadowRoot.getSelection()`）。
  点工具按钮时 `mousedown` 不让正文失去焦点，另外记着最后的选区，用之前先还原。图片在正文里是一个不可编辑的块（`.zh-img`，上面的百分比、× 是 CSS 画的，不算文字）。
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
- **提交**：正文的 HTML，图片块换成 `<img src="图片地址" style="max-width:100%">`（跟原来编辑器插图片一样是 `<img src>`），
  放进组件的 `content`，再调组件自己的 `saveEditor()`：它调 `POST /educationFront/studySpace/submitContent`
  （`submitState`、`tchTeachingActivityCode`、`tchTeachingActivityType`、`textContent` = 两次 `encodeURIComponent` 的 HTML），
  成功提示「提交成功」并返回上一页。失败的话学校页面会提示，我们的按钮恢复，可以再点。
- **打回、保存过的作业**：学校页面会把以前的内容读进 `content`（`GET /educationFront/studySpace/getContent`），
  我们把它原样填回正文（去掉脚本和 `on…` 属性），图片算已经传好的。用户动过以后就不再覆盖。有草稿的话用草稿（`localStorage` 的 `zhgc_hw_draft:<作业编号>`）。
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
