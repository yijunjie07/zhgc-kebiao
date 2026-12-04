// 交作业：智慧学习（ijx.cqpue.edu.cn/integration_platform/studentApp.html，App 里打开的网页）的
// 「提交作业结果」页（#/mobEditor）盖上我们自己的编辑页。样子参考 fluxdo（github.com/Lingyan000/fluxdo）的回复框：
// 上面是 App 自己的标题栏（我们不再加一层），中间写正文，下面一张浮起来的工具卡片：作业名、编辑 / 光标菜单、发送，
// 常用按钮一排，点 ^ 展开全部，可以自定义常用的。
// 键盘：App 的窗口是 adjustResize，键盘一弹出外层的原生滚动容器就会抢网页的滑动（整页带着标题栏一起滚）。
// 页面打开时让 App 把窗口改成 adjustNothing（zhgcNative.lockScroll，见 ZhgcBridge），我们的页面跟着 visualViewport 走，
// 卡片贴在键盘上面；滑动只给真的能滚的地方。
// 功能照学校原来的编辑器（vue-html5-editor）：粗体、斜体、下划线、删除线、上下标、标题、引用、列表、对齐、
// 文字颜色、字号、链接、表格、分隔线、清除格式、撤销恢复；图片从相册一次选多张，插在正文里，每张显示上传进度。
//
// 正文是所见即所得（contenteditable + document.execCommand），交上去的是 HTML，跟原来的编辑器一样：
// 图片照原来的办法传到学校的文件接口（vm.$publicSingleFile()，带登录凭证），在正文里换成 <img src="图片地址">，
// 放进学校页面组件的 content，再调它自己的 saveEditor() 提交：接口、参数、提示、提交完返回都是学校原来的。
// 一次选多张靠 App 那边的 ZhgcPicker（<input type="file" accept="image/*" multiple> 时打开系统相册多选）。
// 没交的内容自动存草稿（这个作业下次进来还在），交上去以后删掉。详细见 docs/homework.md。
(function () {
  if (location.hostname !== "ijx.cqpue.edu.cn" || location.pathname.indexOf("/integration_platform/studentApp") !== 0) return;
  if (window.__ZHGC_HOMEWORK__) return;

  var MAX = 30; // 一次最多几张（跟 App 相册一次最多选的一样）
  var QUICK_KEY = "zhgc_hw_quick"; // 自定义的常用按钮
  var DRAFT_KEY = "zhgc_hw_draft:"; // + 作业编号
  var EO = "cubic-bezier(.33,1,.68,1)"; // easeOutCubic（fluxdo 的展开、弹出都用它，不带回弹）
  var EIO = "cubic-bezier(.65,0,.35,1)"; // easeInOutCubic（收回去）
  var C = { primary: "#38608f", text: "#1a1c1e", sub: "#44474e", hint: "#8b8e96", bg: "#ffffff", card: "#f3f4f8",
    line: "#e4e6ec", tile: "#e6e8ee", tileOn: "#d3e3fd", red: "#ba1a1a" };

  // ---- 图标（自己画的线条图标，24×24） ----
  var P = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    reply: '<path d="M9 15L4 10l5-5"/><path d="M4 10h10a6 6 0 0 1 6 6v3"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
    send: '<path d="M3.5 11.2L20.5 4l-7.2 17-2.4-7.4z"/><path d="M10.9 13.6L20.5 4"/>',
    save: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    bold: '<text x="12" y="19.5" text-anchor="middle" font-size="21" font-weight="800" font-family="Georgia,serif" fill="currentColor" stroke="none">B</text>',
    italic: '<text x="12.5" y="19.5" text-anchor="middle" font-size="21" font-style="italic" font-weight="700" font-family="Georgia,serif" fill="currentColor" stroke="none">I</text>',
    underline: '<text x="12" y="16.5" text-anchor="middle" font-size="18" font-weight="700" font-family="Georgia,serif" fill="currentColor" stroke="none">U</text><path d="M6 20.5h12"/>',
    strike: '<text x="12" y="18.5" text-anchor="middle" font-size="19" font-weight="700" font-family="Georgia,serif" fill="currentColor" stroke="none">S</text><path d="M4.5 12.5h15"/>',
    heading: '<text x="12" y="19.5" text-anchor="middle" font-size="21" font-weight="800" font-family="Georgia,serif" fill="currentColor" stroke="none">H</text>',
    sup: '<text x="9" y="18" text-anchor="middle" font-size="14" font-family="Georgia,serif" fill="currentColor" stroke="none">x</text><text x="17" y="11" text-anchor="middle" font-size="9" fill="currentColor" stroke="none">2</text>',
    sub: '<text x="9" y="15" text-anchor="middle" font-size="14" font-family="Georgia,serif" fill="currentColor" stroke="none">x</text><text x="17" y="20" text-anchor="middle" font-size="9" fill="currentColor" stroke="none">2</text>',
    quote: '<path d="M4.5 7.5h5.5v5.2c0 3-1.6 5-4.6 5.8l-.7-1.6c1.7-.6 2.6-1.8 2.8-3.4H4.5z" fill="currentColor" stroke="none"/>' +
      '<path d="M13.5 7.5H19v5.2c0 3-1.6 5-4.6 5.8l-.7-1.6c1.7-.6 2.6-1.8 2.8-3.4h-3z" fill="currentColor" stroke="none"/>',
    ul: '<circle cx="5" cy="7" r="1.3" fill="currentColor"/><circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="5" cy="17" r="1.3" fill="currentColor"/><path d="M9.5 7H20M9.5 12H20M9.5 17H20"/>',
    ol: '<text x="5" y="9.5" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">1</text><text x="5" y="19.5" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">2</text><path d="M10 7H20M10 12H20M10 17H20"/>',
    color: '<text x="12" y="15" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor" stroke="none">A</text><path d="M5.5 19.5h13" stroke-width="3"/>',
    size: '<text x="8" y="17" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor" stroke="none">A</text><text x="15.5" y="17" text-anchor="middle" font-size="15" font-weight="700" fill="currentColor" stroke="none">A</text>',
    left: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    center: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    right: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    clear: '<path d="M4.5 15.5l9-9 5 5-6 6H8z"/><path d="M9 10l5 5"/><path d="M7 20.5h13"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-9.5 8.5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/><path d="M4 4l16 16"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15"/>',
    hr: '<path d="M4 12h16" stroke-width="2.4"/><path d="M8 7h8M8 17h8" stroke-width="1.4" opacity=".5"/>',
    undo: '<path d="M9 5L4 10l5 5"/><path d="M4 10h10a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 5l5 5-5 5"/><path d="M20 10H10a5 5 0 0 0 0 10h3"/>',
    selall: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2 2.5"/><rect x="9" y="9" width="6" height="6"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
    cut: '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.3 15.7L18 4.5M15.7 15.7L6 4.5"/>',
    paste: '<rect x="5.5" y="5" width="13" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/>',
    cursor: '<path d="M8.5 4.5c2 0 3.5.8 3.5 2.5 0-1.7 1.5-2.5 3.5-2.5M8.5 19.5c2 0 3.5-.8 3.5-2.5 0 1.7 1.5 2.5 3.5 2.5M12 7v10"/>',
    editmenu: '<rect x="4.5" y="4" width="15" height="16" rx="2"/><path d="M8 9h8M8 13h5"/><circle cx="9" cy="17" r=".6" fill="currentColor"/><circle cx="12" cy="17" r=".6" fill="currentColor"/><circle cx="15" cy="17" r=".6" fill="currentColor"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pencil: '<path d="M4 20l4.2-1L19 8.2 15.8 5 5 15.8z"/><path d="M13.8 7l3.2 3.2"/>',
    mleft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    mright: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    mup: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    mdown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    extend: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2 2.5"/><rect x="9" y="9" width="6" height="6" fill="currentColor"/>',
    clearall: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13"/><path d="M10.5 11v5M13.5 11v5"/>',
    cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.5 4.5 0 0 1-.5 9H7z"/><path d="M12 16v-6M9.5 12.5L12 10l2.5 2.5"/>',
    shield: '<path d="M12 3.5l7 2.8v5.2c0 4.4-3 7.8-7 9-4-1.2-7-4.6-7-9V6.3z"/><rect x="9.3" y="11" width="5.4" height="4.4" rx="1"/><path d="M10.3 11V9.8a1.7 1.7 0 0 1 3.4 0V11"/>',
    rotl: '<path d="M8 5L4.5 8.5 8 12"/><path d="M4.5 8.5H14a5.5 5.5 0 0 1 0 11h-3"/>',
    rotr: '<path d="M16 5l3.5 3.5L16 12"/><path d="M19.5 8.5H10a5.5 5.5 0 0 0 0 11h3"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>',
    prev: '<path d="M14.5 6l-6 6 6 6"/>',
    selmode: '<path d="M7 5v14M5 5h4M5 19h4"/><rect x="10.5" y="8.5" width="9" height="7" rx="1.5" fill="currentColor" stroke="none" opacity=".35"/><path d="M10.5 8.5v7"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    next: '<path d="M9.5 6l6 6-6 6"/>',
    original: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 9h16"/><path d="M9 13l-2 2 2 2"/><path d="M7 15h7"/>'
  };
  function ico(n, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || "") + "</svg>";
  }

  // ---- 工具：id、名字、图标、分组、做什么 ----
  var TOOLS = [
    { id: "image", lb: "图片", sec: "插入", run: function () { pickImages(); } },
    { id: "bold", lb: "粗体", sec: "格式", cmd: "bold", st: "bold" },
    { id: "italic", lb: "斜体", sec: "格式", cmd: "italic", st: "italic" },
    { id: "underline", lb: "下划线", sec: "格式", cmd: "underline", st: "underline" },
    { id: "strike", lb: "删除线", sec: "格式", cmd: "strikeThrough", st: "strikeThrough" },
    { id: "heading", lb: "标题", sec: "格式", block: "h3" },
    { id: "quote", lb: "引用", sec: "格式", block: "blockquote" },
    { id: "ul", lb: "无序列表", sec: "格式", cmd: "insertUnorderedList", st: "insertUnorderedList" },
    { id: "ol", lb: "有序列表", sec: "格式", cmd: "insertOrderedList", st: "insertOrderedList" },
    { id: "color", lb: "颜色", sec: "格式", run: function (b) { openColor(b); } },
    { id: "size", lb: "字号", sec: "格式", run: function (b) { openSize(b); } },
    { id: "left", lb: "左对齐", sec: "格式", cmd: "justifyLeft" },
    { id: "center", lb: "居中", sec: "格式", cmd: "justifyCenter" },
    { id: "right", lb: "右对齐", sec: "格式", cmd: "justifyRight" },
    { id: "sup", lb: "上标", sec: "格式", cmd: "superscript", st: "superscript" },
    { id: "sub", lb: "下标", sec: "格式", cmd: "subscript", st: "subscript" },
    { id: "clear", lb: "清除格式", sec: "格式", cmd: "removeFormat" },
    { id: "link", lb: "链接", sec: "插入", run: function (b) { openLink(b); } },
    { id: "unlink", lb: "去掉链接", sec: "插入", cmd: "unlink" },
    { id: "table", lb: "表格", sec: "插入", run: function (b) { openTable(b); } },
    { id: "hr", lb: "分隔线", sec: "插入", cmd: "insertHorizontalRule" },
    { id: "undo", lb: "撤销", sec: "编辑", cmd: "undo" },
    { id: "redo", lb: "恢复", sec: "编辑", cmd: "redo" },
    { id: "selall", lb: "全选", sec: "编辑", run: function () { selectAll(); } },
    { id: "copy", lb: "复制", sec: "编辑", cmd: "copy" },
    { id: "cut", lb: "剪切", sec: "编辑", cmd: "cut" },
    { id: "paste", lb: "粘贴", sec: "编辑", run: function () { paste(); } },
    { id: "clearall", lb: "清空", sec: "编辑", run: function () { selectAll(); exec("delete"); } },
    { id: "original", lb: "学校原页面", sec: "编辑", run: function () { var v = vm; setSchool(serialize(false)); skipVm = v; unmount(); } }
  ];
  var BY = {};
  TOOLS.forEach(function (t) { BY[t.id] = t; });
  var DEFAULT_QUICK = ["image", "bold", "italic", "heading", "ul", "quote", "link", "undo"];
  var SECTIONS = ["格式", "插入", "编辑"];

  var root = null; // 我们的页面（宿主元素，界面在它的 Shadow DOM 里）
  var sr = null;
  var vm = null; // 学校的提交页组件（有 saveEditor 的那个）
  var skipVm = null; // 点了「用学校原来的页面」的那个组件，不再盖
  var ui = {};
  var items = {}; // 图片：id → {file, name, thumb, status: wait/up/done/fail, pct, url, xhr}
  var seq = 0;
  var range = null; // 正文里最后的光标 / 选区（点按钮时正文会失去焦点，靠它恢复）
  var touched = false; // 用户动过以后，学校读回的旧内容不再覆盖
  var submitting = false;
  var unwatch = null;
  var quick = DEFAULT_QUICK.slice();
  var panelOpen = false, customizing = false, extendSel = false;
  var draftTimer = null;
  var raf = 0;

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function store(k, v) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch (e) {}
  }
  function load(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }

  var CSS =
    ":host{all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;display:flex;flex-direction:column;background:" + C.bg + ";" +
    "font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;color:" + C.text + ";-webkit-tap-highlight-color:transparent;text-align:left;touch-action:manipulation}" +
    "*{box-sizing:border-box}" +
    "button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none;" +
    "transition:transform .15s " + EO + ",background-color .15s,color .15s,opacity .15s}" +
    // 按下就有反馈（缩一点、底色深一点），松手 150ms 弹回
    "button.pressed{transform:scale(.9)}" +
    ".ib.pressed,.mi.pressed,.g3 button.pressed,.acts button.pressed,.acts2 button.pressed,.foot .tb.pressed{background:rgba(56,96,143,.14)}" +
    ".tile.pressed{transform:none}.tile .ic{transition:transform .15s " + EO + ",background-color .15s,color .15s}.tile.pressed .ic{transform:scale(.9);background:#d9dce5}" +
    ".qs .ib.on.pressed{background:#bfd4f7}" +
    "[data-act=cursor]{touch-action:none}" +
    "@keyframes zfade{from{opacity:0;transform:translateY(10px)}}" +
    "@keyframes zpop{from{opacity:0;transform:scale(.4)}}" +
    "@keyframes zbg{from{background:rgba(0,0,0,0)}}" +
    "@keyframes zbgout{to{background:rgba(0,0,0,0)}}" +
    "@keyframes zdlg{from{opacity:0;transform:scale(.9)}}" +
    "@keyframes zdlgout{to{opacity:0;transform:scale(.94)}}" +
    "@keyframes zup{from{opacity:0;transform:translateY(28px)}}" +
    "@keyframes zdown{to{opacity:0;transform:translateY(28px)}}" +
    ".ib{width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;flex:none}" +
    ".ib:active,.tile:active .ic,.mi:active,.g3 button:active{background:rgba(56,96,143,.12)}" +
    ".ib:disabled{opacity:.38}" +
    ".send{flex:none;width:44px;height:44px;border-radius:22px;background:" + C.primary + ";color:#fff;display:flex;align-items:center;justify-content:center}" +
    ".send:disabled{background:#c4c6cf}" +
    ".send{position:relative;overflow:hidden}.send svg,.send .spin{transition:none}" +
    ".send .spin{position:absolute;left:11px;top:11px;opacity:0}" +
    ".send.fly svg{transform:translate(26px,-26px);opacity:0;transition:transform .26s cubic-bezier(.11,0,.5,0),opacity .17s linear .09s}" +
    ".send.fly .spin{opacity:1;transition:opacity .09s linear .17s}" +
    ".send.fly:disabled{background:" + C.primary + "}" +
    ".body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:16px 22px 8px}" +
    ".pbody,.qls{overscroll-behavior:contain}" +
    // 没键盘：贴着网页底边（下面那截白边是 App 的，画不到）；有键盘：离键盘留一点。
    // 有的输入法报给系统的高度比画出来的矮（实测那台手机 visualViewport 多算了约 16px），所以留 26px，看上去约 10px
    ":host([data-kb]) .card{margin-bottom:26px}" +
    ".ed{position:relative;min-height:2em;outline:0;font-size:17px;line-height:1.65;word-break:break-word;caret-color:" + C.primary + "}" +
    ".ed.empty:before{content:attr(data-ph);position:absolute;left:0;top:0;color:" + C.hint + ";pointer-events:none}" +
    ".ed h3{font-size:20px;line-height:1.5;margin:10px 0 6px}" +
    ".ed blockquote{margin:8px 0;padding:2px 0 2px 12px;border-left:3px solid #c4c6cf;color:" + C.sub + "}" +
    ".ed ul,.ed ol{margin:6px 0;padding-left:26px}" +
    ".ed table{border-collapse:collapse;width:100%;margin:6px 0}.ed td,.ed th{border:1px solid #c4c6cf;padding:6px;min-width:36px}" +
    ".ed hr{border:0;border-top:1px solid #c4c6cf;margin:14px 0}" +
    ".ed a{color:" + C.primary + "}" +
    ".ed img{max-width:100%}" +
    ".zh-img{display:inline-block;position:relative;max-width:100%;margin:4px 0;border-radius:10px;overflow:hidden;line-height:0;vertical-align:bottom;background:#e5e7ee}" +
    ".zh-img img{display:block;max-width:100%;max-height:320px;min-width:80px;min-height:60px;object-fit:cover}" +
    ".zh-img .pm{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);color:#fff;font-size:15px;line-height:1;display:flex;align-items:center;justify-content:center}" +
    ".zh-img .pm:after{content:attr(data-t)}" +
    ".zh-img .pb{position:absolute;left:0;right:0;bottom:0;height:4px;background:rgba(255,255,255,.35)}" +
    ".zh-img .pb i{display:block;height:100%;width:0;background:#a6c8ff;transition:width .2s}" +
    ".zh-img .px{position:absolute;top:6px;right:6px;width:26px;height:26px;border-radius:13px;background:rgba(0,0,0,.55);color:#fff;font-size:18px;line-height:26px;text-align:center}" +
    ".zh-img .px:after{content:'\\00d7'}" +
    ".stat{flex:none;min-height:24px;padding:2px 24px 6px;text-align:right;font-size:14px;color:" + C.sub + "}" +
    ".stat.bad{color:" + C.red + "}" +
    ".card{flex:none;position:relative;margin:0 12px 0;margin-bottom:env(safe-area-inset-bottom);background:" + C.card + ";border:1px solid " + C.line + ";" +
    "border-radius:26px;box-shadow:0 2px 10px rgba(0,0,0,.06);overflow:hidden}" +
    ".handle{width:36px;height:4px;border-radius:2px;background:#c4c6cf;margin:9px auto 3px}" +
    ".ctx{display:flex;align-items:center;height:56px;padding:0 8px 0 18px;gap:10px}" +
    ".ctx .ci{flex:none;display:flex;color:" + C.sub + ";margin-right:-4px}" +
    ".ctx .t{flex:1;min-width:0;font-size:15px;font-weight:500;color:" + C.sub + ";white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".seg{flex:none;display:flex;align-items:center;background:" + C.tile + ";border-radius:16px;height:42px}" +
    ".seg .ib{width:46px;height:42px;border-radius:16px}" +
    ".seg i{width:1px;height:20px;background:#c4c6cf}" +
    ".sep{height:1px;background:" + C.line + ";margin:0 16px}" +
    // 光标钮：选择模式浅底 + 换图标，按住拖动底色更深（fluxdo：.12 / .18）
    ".seg [data-act=cursor].sel{background:rgba(56,96,143,.12);color:" + C.primary + "}" +
    ".seg [data-act=cursor].dragging{background:rgba(56,96,143,.18);color:" + C.primary + "}" +
    ".hint{position:absolute;z-index:12;background:#2f3033;color:#f1f0f4;font-size:12px;line-height:1.4;padding:6px 10px;border-radius:8px;white-space:nowrap;" +
    "pointer-events:none;animation:zfade .16s " + EO + "}" +
    ".mi .ck{margin-left:auto;color:" + C.primary + "}" +
    ".card{touch-action:pan-x}.pbody{touch-action:pan-y}.card.drag .pbody{animation:none}" +
    ".handle{position:relative}.handle:after{content:'';position:absolute;left:-40px;right:-40px;top:-10px;bottom:-8px}" +
    ".srch{display:flex;align-items:center;gap:6px;flex:1;min-width:0}" +
    ".srch input{flex:1;min-width:0;height:40px;border:0;border-radius:20px;background:" + C.tile + ";padding:0 14px;font:inherit;font-size:15.5px;color:" + C.text + ";outline:0}" +
    ".nores{padding:24px 0;text-align:center;color:" + C.hint + ";font-size:14px}" +
    ".quick{display:flex;align-items:center;height:60px;padding:0 6px 0 8px}" +
    ".qs{flex:1;min-width:0;display:flex;overflow-x:auto;scrollbar-width:none}.qs::-webkit-scrollbar{display:none}" +
    ".qs .ib{width:40px;border-radius:14px}" +
    ".qs .ib.on{background:" + C.tileOn + ";color:" + C.primary + "}" +
    ".vsep{flex:none;width:1px;height:24px;background:#c4c6cf;margin:0 4px}" +
    ".panel{display:none}" +
    ".open .pbody{animation:zfade .22s " + EO + "}" +
    ".card:not(.open) .ctx,.card:not(.open) .quick{animation:zfade .2s " + EO + "}" +
    ".custom .badge{animation:zpop .15s " + EO + "}" +
    ".zh-img{animation:zfade .2s " + EO + "}" +
    ".open .panel{display:block}.open .ctx,.open .quick,.open .sep0{display:none}" +
    ".pbody{max-height:52vh;overflow-y:auto;padding:4px 14px 10px}" +
    ".sec{font-size:14px;color:" + C.sub + ";margin:12px 6px 6px}" +
    ".grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 4px;padding:8px 0 4px}" +
    ".tile{display:flex;flex-direction:column;align-items:center;gap:7px;position:relative}" +
    ".tile .ic{width:58px;height:58px;border-radius:18px;background:" + C.tile + ";display:flex;align-items:center;justify-content:center}" +
    ".tile.in .ic{background:" + C.tileOn + ";color:" + C.primary + "}" +
    ".tile .lb{font-size:13.5px;color:" + C.sub + ";white-space:nowrap}" +
    ".tile:disabled{opacity:.38}" +
    ".badge{display:none;position:absolute;top:-6px;left:50%;margin-left:16px;width:22px;height:22px;border-radius:11px;align-items:center;justify-content:center;border:2px solid " + C.card + "}" +
    ".custom .badge{display:flex}" +
    ".badge.y{background:" + C.primary + ";color:#fff}.badge.n{background:#dfe1ea;color:" + C.sub + "}" +
    ".foot{display:flex;align-items:center;height:60px;padding:0 8px 0 10px;border-top:1px solid " + C.line + "}" +
    ".foot .tb{display:flex;align-items:center;gap:8px;height:44px;padding:0 12px;color:" + C.primary + ";font-size:16.5px;border-radius:22px}" +
    ".foot .grow{flex:1}" +
    ".foot .dn{width:58px;height:42px;border-radius:16px;background:" + C.tileOn + ";color:" + C.primary + ";display:flex;align-items:center;justify-content:center}" +
    ".mask{position:absolute;left:0;top:0;right:0;bottom:0;z-index:9;display:none}" +
    ".pop{position:absolute;z-index:10;display:none;background:#eceef6;border-radius:22px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:8px;max-width:calc(100% - 32px);" +
    "transform-origin:var(--ox,50%) var(--oy,100%);opacity:0;transform:scale(.55);transition:transform .22s " + EO + ",opacity .09s linear}" +
    ".pop.in{opacity:1;transform:none}" +
    ".pop.out{opacity:0;transform:scale(.55);transition:transform .16s " + EIO + ",opacity .16s linear}" +
    ".mi{display:flex;align-items:center;gap:16px;width:100%;height:50px;padding:0 18px 0 14px;font-size:16px;border-radius:14px;white-space:nowrap}" +
    ".mi.on{color:" + C.primary + ";background:" + C.tileOn + "}" +
    ".g3{display:grid;grid-template-columns:repeat(3,92px)}" +
    ".g3 button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:84px;font-size:15px;border-radius:16px}" +
    ".g3 button:disabled{opacity:.38}" +
    ".row{display:flex;align-items:center;gap:8px;padding:8px 10px}" +
    ".row b{font-weight:400;font-size:14px;color:" + C.sub + ";width:34px;flex:none}" +
    ".sw{width:28px;height:28px;border-radius:14px;border:2px solid #fff;box-shadow:0 0 0 1px #c4c6cf;flex:none}" +
    ".sw.none{background:linear-gradient(135deg,#fff 45%,#c00 47%,#c00 53%,#fff 55%)}" +
    ".fld{display:block;width:100%;height:44px;border:1px solid #c4c6cf;border-radius:12px;padding:0 12px;font:inherit;font-size:16px;background:#fff;color:" + C.text + ";outline:0;margin:6px 0}" +
    ".fld:focus{border-color:" + C.primary + "}" +
    ".acts{display:flex;justify-content:flex-end;gap:6px;margin-top:4px}" +
    ".acts button{height:40px;padding:0 16px;border-radius:20px;color:" + C.primary + ";font-size:15.5px}" +
    ".acts .pri{background:" + C.primary + ";color:#fff}" +
    ".step{display:flex;align-items:center;gap:4px}" +
    ".step button{width:36px;height:36px;border-radius:18px;background:" + C.tile + ";font-size:20px}" +
    ".step span{width:28px;text-align:center;font-size:16px}" +
    ".layer{position:absolute;left:0;top:0;right:0;bottom:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.32);animation:zbg .2s linear}" +
    ".layer .dlg{animation:zdlg .24s " + EO + "}" +
    ".layer.bye{animation:zbgout .16s linear forwards}.layer.bye .dlg{animation:zdlgout .16s " + EIO + " forwards}" +
    ".dlg{width:calc(100% - 36px);max-width:440px;max-height:calc(100% - 28px);overflow-y:auto;background:#eceef4;border-radius:28px;padding:22px 20px 18px}" +
    ".dlg h2{margin:0 0 14px;font-size:22px;font-weight:400;color:" + C.text + "}" +
    ".pv{position:relative;height:34vh;min-height:150px;max-height:300px;border-radius:16px;background:#dde0e8;display:flex;align-items:center;justify-content:center;overflow:hidden}" +
    ".pv img{max-width:100%;max-height:100%;object-fit:contain;display:block}" +
    ".pv .nv{position:absolute;top:50%;margin-top:-18px;width:36px;height:36px;border-radius:18px;background:rgba(255,255,255,.85);color:" + C.text + ";display:flex;align-items:center;justify-content:center}" +
    ".pv .nv.l{left:8px}.pv .nv.r{right:8px}" +
    ".pv .pg{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.5);color:#fff;font-size:12.5px;line-height:20px;padding:0 10px;border-radius:10px}" +
    ".pv .rm{position:absolute;top:8px;right:8px;width:30px;height:30px;border-radius:15px;background:rgba(0,0,0,.5);color:#fff;font-size:19px;line-height:30px;text-align:center}" +
    ".pv .ed2{position:absolute;top:8px;left:8px;background:" + C.primary + ";color:#fff;font-size:12px;line-height:22px;padding:0 9px;border-radius:11px}" +
    ".qrow{display:flex;align-items:center;gap:12px;margin:20px 2px 4px;font-size:16px}" +
    ".qrow input{flex:1;min-width:0;-webkit-appearance:none;appearance:none;height:36px;background:transparent;margin:0}" +
    ".qrow input::-webkit-slider-runnable-track{height:14px;border-radius:7px;background:linear-gradient(to right," + C.primary + " var(--p),#d3e3fd var(--p))}" +
    ".qrow input::-webkit-slider-thumb{-webkit-appearance:none;width:5px;height:34px;border-radius:3px;background:" + C.primary + ";margin-top:-10px;box-shadow:0 0 0 4px #eceef4}" +
    ".qrow b{width:52px;text-align:right;font-size:17px}" +
    ".szl{display:flex;align-items:center;gap:8px;font-size:14.5px;color:" + C.sub + ";margin:4px 2px 18px}" +
    ".szl em{font-style:normal;color:" + C.primary + ";font-weight:600;white-space:nowrap}" +
    ".two{display:flex;gap:12px}.two button{flex:1;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:16px}" +
    ".two .t1{background:#d3e3fd;color:#0b1d36}.two .t2{border:1.5px solid #74777f;color:" + C.text + "}" +
    ".acts2{display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-top:22px}" +
    ".acts2 button{height:48px;padding:0 22px;border-radius:24px;font-size:16px;color:" + C.primary + "}" +
    ".acts2 .pri{background:" + C.primary + ";color:#fff;padding:0 30px}" +
    ".full{position:absolute;left:0;top:0;right:0;bottom:0;z-index:30;background:#111;color:#fff;display:flex;flex-direction:column;animation:zup .24s " + EO + "}" +
    ".full.bye{animation:zdown .18s " + EIO + " forwards}" +
    ".full .hd{flex:none;display:flex;align-items:center;height:54px;padding:0 4px}" +
    ".full .hd b{flex:1;text-align:center;font-weight:500;font-size:17px}" +
    ".full .hd button{height:44px;padding:0 16px;font-size:16px;color:#fff}.full .hd .ok{color:#a6c8ff}" +
    ".full .stage{flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none}" +
    ".full canvas{position:absolute;touch-action:none}" +
    ".full .ft{flex:none;display:flex;align-items:center;justify-content:center;gap:10px;height:68px;padding:0 10px;padding-bottom:env(safe-area-inset-bottom)}" +
    ".full .ft button{height:40px;padding:0 14px;border-radius:20px;color:#fff;font-size:15px;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.12)}" +
    ".full .ft button.on{background:#a6c8ff;color:#0b1d36}" +
    ".full .ft button:disabled{opacity:.35}" +
    ".crop{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.55);pointer-events:none}" +
    ".crop i{position:absolute;width:20px;height:20px;border:0 solid #fff}" +
    ".crop .a{left:-4px;top:-4px;border-left-width:4px;border-top-width:4px}.crop .b{right:-4px;top:-4px;border-right-width:4px;border-top-width:4px}" +
    ".crop .c{left:-4px;bottom:-4px;border-left-width:4px;border-bottom-width:4px}.crop .d{right:-4px;bottom:-4px;border-right-width:4px;border-bottom-width:4px}" +
    ".queue{flex:none;margin:0 12px 8px;background:#fff;border:1px solid " + C.line + ";border-radius:24px;box-shadow:0 2px 10px rgba(0,0,0,.06);overflow:hidden;display:none}" +
    ".queue.show{display:block;animation:zfade .22s " + EO + "}" +
    ".queue.bye{animation:zdown .18s " + EIO + " forwards}" +
    ".qh{display:flex;align-items:center;gap:14px;height:62px;padding:0 10px 0 12px}" +
    ".qh .qi{width:42px;height:42px;border-radius:14px;background:" + C.tile + ";color:" + C.primary + ";display:flex;align-items:center;justify-content:center;flex:none}" +
    ".qh b{flex:1;font-size:17px;font-weight:500}.qh span{font-size:15px;color:" + C.sub + "}" +
    ".qh.bad b{color:" + C.red + "}" +
    ".queue.min .qh svg.ch{transform:rotate(180deg)}" +
    ".qls{max-height:24vh;overflow-y:auto;border-top:1px solid " + C.line + ";margin:0 12px}" +
    ".queue.min .qls{display:none}" +
    ".qr{display:flex;align-items:center;gap:12px;padding:10px 0}" +
    ".qr img{width:48px;height:48px;border-radius:8px;object-fit:cover;flex:none;background:#eee}" +
    ".qr .m{flex:1;min-width:0}.qr .n{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".qr .s{font-size:13px;color:" + C.sub + ";margin-top:2px}.qr.bad .s{color:" + C.red + "}" +
    ".qr .bar{height:4px;border-radius:2px;background:#d3e3fd;margin-top:6px;overflow:hidden}.qr .bar i{display:block;height:100%;width:0;background:" + C.primary + ";transition:width .2s}" +
    ".qr .qx{flex:none;width:40px;height:40px;display:flex;align-items:center;justify-content:center;color:" + C.sub + "}" +
    ".spin{width:22px;height:22px;border:2.5px solid rgba(255,255,255,.4);border-top-color:#fff;border-radius:50%;animation:zs .8s linear infinite}" +
    "@keyframes zs{to{transform:rotate(360deg)}}";

  // ---- 找学校的提交页组件：从任意一个组件的 $root 往下找有 saveEditor 的 ----
  function findVm() {
    var el = document.querySelector(".mob-editor-box");
    var any = el && el.__vue__;
    if (!any) return null;
    var found = null;
    (function walk(v, d) {
      if (!v || found || d > 40) return;
      if (typeof v.saveEditor === "function" && v.$el === el) {
        found = v;
        return;
      }
      (v.$children || []).forEach(function (c) { walk(c, d + 1); });
    })(any.$root, 0);
    return found;
  }

  function tick() {
    if (!/^#\/mobEditor(\?|$)/.test(location.hash)) {
      if (root) unmount();
      skipVm = null;
      return;
    }
    if (root && vm && document.body.contains(vm.$el)) return;
    if (root) unmount(); // 换了一个作业（组件重新建了）
    var v = findVm();
    // 只换「提交作业 / 实践 / 任务结果」；预习、别处借用这个编辑器的，还用学校原来的
    if (!v || v === skipVm || v.editType !== "activity" || v.tchTeachingActivityType === "PREVIEW") return;
    mount(v);
  }

  function activity() {
    return (vm && vm.commonality && vm.commonality.stuPreviewActivity) || {};
  }

  function mount(v) {
    vm = v;
    lastFit = "";
    items = {};
    range = null;
    touched = false;
    submitting = false;
    panelOpen = customizing = extendSel = false;
    try {
      var q = JSON.parse(load(QUICK_KEY) || "null");
      quick = Array.isArray(q) ? q.filter(function (id) { return BY[id]; }) : DEFAULT_QUICK.slice();
    } catch (e) {
      quick = DEFAULT_QUICK.slice();
    }
    var a = activity();
    var what = (vm.activityTitleStr && vm.activityTitleStr()) || "作业";
    root = document.createElement("div");
    root.id = "zhgc-hw";
    sr = root.attachShadow({ mode: "open" });
    sr.innerHTML =
      "<style>" + CSS + "</style>" +
      '<div class="body"><div class="ed empty" contenteditable="true" data-ph="写点什么吧…"></div></div>' +
      '<div class="stat"></div>' +
      '<div class="queue"><div class="qh"><span class="qi">' + ico("cloud", 24) + '</span><b></b><span class="qc"></span>' +
      '<svg class="ch" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + P.up + "</svg></div>" +
      '<div class="qls"></div></div>' +
      '<div class="card">' +
      '<div class="handle"></div>' +
      // 作业名左边的小图标照 fluxdo：交作业是「回复」，学校要「保存」（打回、保存过）的是「编辑」
      '<div class="ctx"><span class="ci">' + ico(vm.isSave ? "pencil" : "reply", 18) + '</span><span class="t">' + esc(a.tchTeachingActivityName || what) + "</span>" +
      '<div class="seg"><button class="ib" data-act="editmenu" aria-label="编辑">' + ico("editmenu", 22) + "</button><i></i>" +
      '<button class="ib" data-act="cursor" aria-label="光标">' + ico("cursor", 22) + "</button></div>" +
      '<button class="send" data-act="send" aria-label="' + (vm.isSave ? "保存" : "提交") + '"></button></div>' +
      '<div class="sep sep0"></div>' +
      '<div class="quick"><div class="qs"></div><div class="vsep"></div><button class="ib" data-act="open" aria-label="全部工具">' + ico("up") + "</button></div>" +
      '<div class="panel"><div class="pbody"></div><div class="foot"></div></div>' +
      "</div>" +
      '<div class="mask"></div><div class="pop"></div>' +
      '<input type="file" accept="image/*" multiple style="display:none">';
    document.body.appendChild(root);
    ui.ed = sr.querySelector(".ed");
    ui.ed.setAttribute("inputmode", "none"); // 一开始键盘是收着的
    ui.body = sr.querySelector(".body");
    ui.stat = sr.querySelector(".stat");
    ui.card = sr.querySelector(".card");
    ui.qs = sr.querySelector(".qs");
    ui.pbody = sr.querySelector(".pbody");
    ui.foot = sr.querySelector(".foot");
    ui.fab = sr.querySelector(".send");
    ui.mask = sr.querySelector(".mask");
    ui.pop = sr.querySelector(".pop");
    ui.input = sr.querySelector("input[type=file]");
    ui.queue = sr.querySelector(".queue");
    ui.qls = sr.querySelector(".qls");
    ui.queue.querySelector(".qh").addEventListener("click", function () {
      ui.queue.classList.toggle("min");
    });
    ui.qls.addEventListener("click", onQueueClick);

    // 点按钮不要抢走正文的焦点（选区还在，键盘不收起）；输入框除外。
    // 但键盘收着时（焦点还在正文上），点按钮浏览器会把键盘叫出来：先让正文失去焦点，选区记着，要改文字时再还回去
    sr.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest(".zh-img")) {
        return;
      }
      if (!e.target.closest || e.target.closest(".ed,input,.body")) return;
      var b = e.target.closest("button");
      var knob = b && b.getAttribute("data-act") === "cursor";
      if (b && !b.disabled && !knob) {
        press(b); // 点按钮不震（fluxdo 也不震，只有长按、光标、选择这些才震）
        longStart(e, b);
      }
      var title = e.target.closest(".ctx .t,.ctx .ci");
      if (title) longStart(e, title);
      if (knob) swipeStart(e, b);
      else cardDragStart(e);
    });
    // 键盘开着时，滑动要是传给了整个网页，系统会跟着把 App 窗口上下推（adjustPan），页面跟着重排，很卡：
    // 只让真的能滚的地方滚（正文写长了、展开的面板、上传队列竖着滚，常用一排横着滑），别的滑动拦下来
    sr.addEventListener("touchstart", onTouchStart, { passive: true });
    sr.addEventListener("touchmove", onTouchMove, { passive: false });
    sr.addEventListener("pointerup", unpress);
    sr.addEventListener("pointercancel", unpress);
    sr.addEventListener("pointermove", function (e) {
      swipeMove(e);
      cardDragMove(e);
      longMove(e);
    });
    sr.addEventListener("mousedown", function (e) {
      if (!e.target.closest) return;
      if (e.target.closest(".zh-img") || !e.target.closest(".ed,input")) e.preventDefault();
    });
    sr.addEventListener("click", onClick);
    ui.ed.addEventListener("beforeinput", onBeforeInput);
    // 拼音输入期间什么都别碰（问按钮状态、挪节点、改选区都可能把正在拼的字提前确认，多出拼音字母）
    ui.ed.addEventListener("compositionstart", function () {
      composing = true;
    });
    ui.ed.addEventListener("compositionend", function () {
      composing = false;
      setTimeout(function () {
        if (!root || composing) return;
        fixQuotes();
        onSel();
      }, 0);
    });
    ui.ed.addEventListener("input", function (e) {
      submitErr = "";
      if (e.isComposing || e.inputType === "insertCompositionText") {
        // 拼音还没选字：不整理引用（会把正在输入的字挪走，多出拼音字母）
        touched = true;
        changed();
        return;
      }
      hist.u++;
      hist.r = 0;
      fixQuotes();
      touched = true;
      changed();
    });
    ui.ed.addEventListener("click", onEditorClick);
    ui.mask.addEventListener("click", closePop);
    ui.input.addEventListener("change", function () {
      addFiles(ui.input.files);
      ui.input.value = ""; // 下次选同一张也能触发
    });
    document.addEventListener("selectionchange", onSel);
    new MutationObserver(changed).observe(ui.ed, { childList: true, subtree: true, characterData: true });
    ui.body.addEventListener("click", function (e) {
      if (e.target !== ui.body) return;
      var s = sel();
      ui.ed.focus();
      s.selectAllChildren(ui.ed);
      s.collapseToEnd();
      kbShow();
    });
    if (window.visualViewport) {
      visualViewport.addEventListener("resize", fit);
      visualViewport.addEventListener("scroll", fit);
    }
    window.addEventListener("resize", fit);
    fit();
    lockScroll(true);

    try { document.execCommand("styleWithCSS", false, true); } catch (e) {}
    checkPaste();
    drawQuick();
    drawPanel();
    drawKnob();
    // 草稿优先（这个作业上次没交的），没有就用学校读回的以前的内容（打回、保存过的，异步来）
    // 草稿（这个作业上次没交的）记着当时学校那边的内容（base）：学校的内容没变才用草稿，变了（比如在学校原页面 / 电脑上交了、
    // 又被打回）就用学校的。学校的内容是异步读回来的：草稿的 base 不是空的话，先显示草稿，等读回来再比
    var key = DRAFT_KEY + (a.tchTeachingActivityCode || "");
    var d = parseDraft(load(key));
    serverBase = vm.content || "";
    draftPending = null;
    if (d && d.base === serverBase) {
      setContent(d.html);
      touched = true;
    } else if (d && !serverBase) {
      setContent(d.html);
      touched = true;
      draftPending = d;
      draftWait = setTimeout(function () {
        // 学校那边一直没有内容（跟草稿记的不一样）：草稿过时了
        if (!draftPending || !root) return;
        draftPending = null;
        store(key, null);
        touched = false;
        setContent("");
      }, 4000);
    } else {
      if (d) store(key, null);
      setContent(serverBase);
    }
    unwatch = vm.$watch("content", function (c) {
      if (ourSet) return; // 是我们自己放进去的（提交、切到学校原页面）
      serverBase = c || "";
      if (draftPending) {
        var dp = draftPending;
        draftPending = null;
        clearTimeout(draftWait);
        if (dp.base !== serverBase) {
          store(key, null);
          touched = false;
          setContent(serverBase);
        }
        return;
      }
      if (!touched && !submitting) setContent(serverBase);
    });
    changed();
  }
  var serverBase = "", draftPending = null, draftWait = null, ourSet = false, composing = false;
  function parseDraft(raw) {
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      if (o && o.v === 2 && typeof o.html === "string") return { html: o.html, base: o.base || "" };
    } catch (e) {}
    return { html: raw, base: "" }; // 以前的草稿只存了 HTML
  }
  // 把我们的内容放进学校页面的组件（提交、切到学校原页面），学校的 content 监听不要当成「学校读回了新内容」
  function setSchool(html) {
    ourSet = true;
    vm.content = html;
    vm.$nextTick(function () { ourSet = false; });
  }

  function unmount() {
    batch = null;
    hideHint();
    searching = false;
    clearTimeout(queueTimer);
    queueIds = [];
    Object.keys(items).forEach(function (id) {
      var it = items[id];
      it.gone = true;
      if (it.xhr) try { it.xhr.abort(); } catch (e) {}
    });
    saveDraft(); // 提交中不存（submitting），交上了的话提交那边已经删了草稿
    clearTimeout(draftWait);
    longEnd();
    if (ui.card) clearTimeout(ui.card._t);
    if (unwatch) unwatch();
    document.removeEventListener("selectionchange", onSel);
    if (window.visualViewport) {
      visualViewport.removeEventListener("resize", fit);
      visualViewport.removeEventListener("scroll", fit);
    }
    window.removeEventListener("resize", fit);
    lockScroll(false);
    clearTimeout(draftTimer);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = sr = vm = unwatch = null;
    items = {};
    ui = {};
  }

  // 跟着可见区域（键盘挡住的部分不算）走：卡片总在键盘上面
  var lastFit = "";
  function fit() {
    if (!root) return;
    var v = window.visualViewport;
    var top = v ? v.offsetTop : 0, h = v ? v.height : innerHeight;
    var key = Math.round(top) + "," + Math.round(h);
    if (key === lastFit) return; // 没变就不动（每次都改样式会让整个页面重排）
    lastFit = key;
    root.style.top = top + "px";
    root.style.bottom = "auto";
    root.style.height = h + "px";
    var kb = innerHeight - h > 120, was = root.hasAttribute("data-kb");
    if (kb) root.setAttribute("data-kb", "");
    else root.removeAttribute("data-kb");
    if (was && !kb) kbQuiet(true); // 键盘收起来了（比如按了返回键）：设回 none，点按钮不会再把它叫出来
    if (ui.pop && ui.pop.classList.contains("in")) placePop(popRight); // 键盘出来 / 收起：菜单跟着挪，不关（正在收回的不管）
  }

  // ---- 内容 ----
  // 以前的内容（HTML，学校读回的或者草稿）放进正文：去掉脚本和事件属性，图片换成「已经传好的图片」
  function setContent(html) {
    if (!root) return;
    hist = { u: 0, r: 0 };
    var box = document.createElement("div");
    box.innerHTML = html || "";
    [].slice.call(box.querySelectorAll("script,style,iframe,object,embed,link,meta")).forEach(function (n) { n.parentNode.removeChild(n); });
    [].slice.call(box.querySelectorAll("*")).forEach(function (n) {
      [].slice.call(n.attributes).forEach(function (at) {
        if (/^on/i.test(at.name) || /^\s*javascript:/i.test(at.value)) n.removeAttribute(at.name);
      });
    });
    [].slice.call(box.querySelectorAll("img")).forEach(function (img) {
      var src = img.getAttribute("src");
      if (!src) return img.parentNode.removeChild(img);
      var id = String(++seq);
      items[id] = { url: src, thumb: src, status: "done", pct: 100 };
      var span = document.createElement("span");
      span.innerHTML = imgHtml(id, src);
      img.parentNode.replaceChild(span.firstChild, img);
    });
    ui.ed.innerHTML = box.innerHTML;
    fixQuotes();
    Object.keys(items).forEach(function (id) { paint(id); });
    changed();
  }

  function imgHtml(id, src) {
    return '<span class="zh-img" contenteditable="false" data-zh="' + id + '"><img src="' + esc(src) + '" alt="">' +
      '<span class="pm" data-t=""></span><span class="pb"><i></i></span><span class="px"></span></span>';
  }

  // 交上去 / 存草稿的 HTML：图片换成 <img src="图片地址">；草稿里没传好的图片不要
  function serialize(forDraft) {
    var c = ui.ed.cloneNode(true);
    [].slice.call(c.querySelectorAll(".zh-img")).forEach(function (w) {
      var it = items[w.getAttribute("data-zh")];
      if (it && it.status === "done" && it.url) {
        var img = document.createElement("img");
        img.setAttribute("src", it.url);
        img.setAttribute("style", "max-width:100%");
        w.parentNode.replaceChild(img, w);
      } else {
        w.parentNode.removeChild(w);
      }
    });
    if (!/\S/.test(c.textContent) && !c.querySelector("img,hr,table")) return "";
    return c.innerHTML.replace(/(<div><br><\/div>|<br>)+$/, "");
  }

  function saveDraft() {
    if (!vm || !touched || submitting || draftPending) return;
    var code = activity().tchTeachingActivityCode;
    if (!code) return;
    var html = serialize(true);
    store(DRAFT_KEY + code, html ? JSON.stringify({ v: 2, html: html, base: serverBase }) : null);
  }

  function present() {
    // 正文里现在有的图片（删掉、撤销掉的不算）
    var out = [];
    [].slice.call(ui.ed.querySelectorAll(".zh-img")).forEach(function (w) {
      var it = items[w.getAttribute("data-zh")];
      if (it && out.indexOf(it) < 0) out.push(it);
    });
    return out;
  }

  // 正文变了：提示文字、字数 / 上传情况、发送按钮、存草稿（合并到下一帧做一次）
  function changed() {
    if (!root || raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      if (!root) return;
      var ed = ui.ed;
      var imgs = present();
      var text = ed.textContent.replace(/\s/g, "");
      // 跟 serialize 一个规则：没有字、没有图片 / 分隔线 / 表格就是空的（空的列表、引用不算内容，发送是灰的）
      var empty = !text && !imgs.length && !ed.querySelector("hr,table");
      ed.classList.toggle("empty", empty && !ed.querySelector("li,blockquote,h3,ul,ol"));
      var up = 0, fail = 0, done = 0;
      imgs.forEach(function (it) {
        if (it.status === "done") done++;
        else if (it.status === "fail") fail++;
        else up++;
      });
      ui.stat.classList.toggle("bad", !!fail || !!submitErr);
      ui.stat.textContent = submitErr || (fail ? "有 " + fail + " 张没传上，点图片重试" : text ? text.length + " 字" : "");
      drawQueue();
      ui.fab.disabled = submitting || !!up || !!fail || empty;
      var fs = vm && vm.isSave ? "save" : "send";
      if (ui.fab.getAttribute("data-s") !== fs) {
        ui.fab.setAttribute("data-s", fs);
        ui.fab.innerHTML = ico(fs, 22) + '<span class="spin"></span>';
      }
      ui.fab.classList.toggle("fly", submitting);
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 800);
    });
  }

  // App 外层的容器在键盘弹出后会抢网页的滑动（整页带着标题栏一起滚、还收起键盘），交作业页打开时让 App 锁住它（见 ZhgcBridge）
  function lockScroll(on) {
    try {
      if (window.zhgcNative && window.zhgcNative.lockScroll) window.zhgcNative.lockScroll(!!on);
    } catch (e) {}
  }

  // ---- 滑动只给能滚的地方 ----
  var touch0 = null;
  function onTouchStart(e) {
    var t = e.touches[0];
    var el = e.target.closest ? e.target : null;
    touch0 = t ? { x: t.clientX, y: t.clientY, v: el && el.closest(".body,.pbody,.qls"), h: el && el.closest(".qs") } : null;
  }
  function onTouchMove(e) {
    if (!touch0 || e.touches.length !== 1 || !e.cancelable) return;
    var t = e.touches[0], dx = t.clientX - touch0.x, dy = t.clientY - touch0.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (!touch0.h) e.preventDefault();
      return;
    }
    var sc = touch0.v;
    if (!sc) return e.preventDefault();
    var up = sc.scrollTop > 0, down = sc.scrollTop + sc.clientHeight < sc.scrollHeight - 1;
    if ((dy > 0 && !up) || (dy < 0 && !down)) e.preventDefault();
  }

  // ---- 键盘（照 fluxdo）：点正文才弹键盘；工具操作（加粗、插图片、移动光标……）不动键盘；
  // 键盘开着时展开面板就收起键盘（正文还拿着焦点），收起面板再把键盘还回来。
  // 做法（实测这个 WebView 里 navigator.virtualKeyboard 和 virtualkeyboardpolicy 都不管用）：
  // 键盘收着时正文是 inputmode="none"——点按钮、程序里 focus 都不会把键盘叫出来；点正文时去掉它，让 App 弹键盘；
  // 要收键盘时让 App 收（zhgcNative.keyboard，见 ZhgcBridge），再设回 none。键盘自己没了（按返回键）也设回 none
  var panelKb = false; // 展开面板时键盘是不是开着（收起面板时还回去）
  function nat() {
    return window.zhgcNative && window.zhgcNative.keyboard ? window.zhgcNative : null;
  }
  function kbOpen() {
    return !!root && root.hasAttribute("data-kb");
  }
  function kbQuiet(on) {
    if (!ui.ed) return;
    if (on) ui.ed.setAttribute("inputmode", "none");
    else ui.ed.removeAttribute("inputmode");
  }
  var kbT = 0;
  function kbShow() {
    kbQuiet(false);
    try {
      if (nat()) nat().keyboard(true);
      else if (navigator.virtualKeyboard) navigator.virtualKeyboard.show();
    } catch (e) {}
    clearTimeout(kbT);
    kbT = setTimeout(function () {
      if (root && !kbOpen()) kbQuiet(true); // 键盘没出来：还是设回 none
    }, 1200);
  }
  function kbHide() {
    clearTimeout(kbT);
    kbQuiet(true);
    try {
      if (nat()) nat().keyboard(false);
      else if (sr.activeElement === ui.ed) ui.ed.blur(); // 旧的 App 没有这个接口：让正文失去焦点
    } catch (e) {}
  }
  function kbRestore() {
    restore();
    kbShow();
  }

  // ---- 震动、按下反馈 ----
  // tick：最轻（选择、光标走一格、切换）；tap：轻（点按钮）；medium：中（发送）
  function haptic(kind) {
    try {
      if (window.zhgcNative && window.zhgcNative.haptic) return window.zhgcNative.haptic(kind || "tap");
    } catch (e) {}
    try {
      if (navigator.vibrate) navigator.vibrate(kind === "tick" ? 10 : kind === "medium" ? 22 : 15);
    } catch (e) {}
  }
  var pressedBtn = null, pressedAt = 0;
  function press(b) {
    unpressNow();
    pressedBtn = b;
    pressedAt = Date.now();
    b.classList.add("pressed");
  }
  function unpressNow() {
    if (pressedBtn) pressedBtn.classList.remove("pressed");
    pressedBtn = null;
  }
  function unpress(e) {
    swipeEnd(e);
    cardDragEnd(e);
    longEnd();
    var b = pressedBtn;
    if (!b) return;
    pressedBtn = null;
    // 点得太快也让人看到按下去了（至少 90ms）
    setTimeout(function () { b.classList.remove("pressed"); }, Math.max(0, 90 - (Date.now() - pressedAt)));
  }

  // ---- 长按（500ms 不动）：面板里的格子进入自定义；常用按钮显示名字。都带长按那种震动，之后的点击不算 ----
  var lp = null, longFired = false;
  function longStart(e, b) {
    longFired = false;
    var tile = b.classList.contains("tile") && !customizing && !searching;
    var q = b.parentNode === ui.qs;
    var name = b.closest(".ctx") ? ui.card.querySelector(".ctx .t") : null;
    if (!tile && !q && !name) return;
    lp = { id: e.pointerId, x: e.clientX, y: e.clientY, b: b, t: setTimeout(function () {
      if (!lp) return;
      longFired = true;
      haptic("long");
      unpressNow();
      if (tile) {
        customizing = true;
        drawPanel();
      } else if (name) {
        showHint(name, name.textContent, 2000);
      } else {
        var t = BY[b.getAttribute("data-tool")];
        if (t) showHint(b, t.lb, 1500);
      }
      lp = null;
    }, 500) };
  }
  function longMove(e) {
    if (!lp || e.pointerId !== lp.id) return;
    if (Math.abs(e.clientX - lp.x) > 8 || Math.abs(e.clientY - lp.y) > 8) longEnd();
  }
  function longEnd() {
    if (!lp) return;
    clearTimeout(lp.t);
    lp = null;
  }

  // 光标钮（照 fluxdo 的光标滑钮）：按住左右滑移动光标——过了 8px 才算拖（起步震一下），之后每 12px 走一个字、震一下；
  // 选择模式（扩展选区）下滑动是扩选；没拖动就松手 = 单击，打开方向菜单。前 3 次按下在钮上方冒提示。
  var swipe = null, swiped = false;
  var HINT_MOVE = "zhgc_hw_hint_move", HINT_SEL = "zhgc_hw_hint_sel";
  function swipeStart(e, b) {
    swiped = false;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, acc: 0, moved: false, b: b };
    try { b.setPointerCapture(e.pointerId); } catch (er) {}
    var left = +(load(HINT_MOVE) || 3);
    if (left > 0) {
      showHint(b, "滑动移动光标 · 单击打开方向菜单");
      store(HINT_MOVE, String(left - 1));
    }
  }
  function swipeMove(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    if (!swipe.moved) {
      var dx0 = e.clientX - swipe.x, dy0 = e.clientY - swipe.y;
      if (Math.sqrt(dx0 * dx0 + dy0 * dy0) < 8) return;
      swipe.moved = true;
      hideHint();
      swipe.b.classList.add("dragging");
      haptic("tick");
      swipe.acc = dx0;
    } else {
      swipe.acc += e.clientX - swipe.last;
    }
    swipe.last = e.clientX;
    while (Math.abs(swipe.acc) >= 12) {
      var dir = swipe.acc > 0 ? 1 : -1;
      swipe.acc -= dir * 12;
      move(dir > 0 ? "right" : "left");
      haptic("tick");
    }
  }
  function swipeEnd(e) {
    if (!swipe || (e && e.pointerId !== swipe.id)) return;
    swiped = swipe.moved;
    swipe.b.classList.remove("dragging");
    if (swiped) hideHint();
    swipe = null;
  }
  function drawKnob() {
    var k = ui.card && ui.card.querySelector('[data-act="cursor"]');
    if (!k) return;
    k.innerHTML = ico(extendSel ? "selmode" : "cursor", 22);
    k.classList.toggle("sel", extendSel);
    k.setAttribute("aria-label", extendSel ? "选择模式：滑动选择文本，单击打开方向菜单" : "按住滑动移动光标，单击打开方向菜单");
  }
  function toggleSelect() {
    extendSel = !extendSel;
    drawKnob();
    haptic("tick");
    var left = +(load(HINT_SEL) || 2);
    if (extendSel && left > 0) {
      showHint(ui.card.querySelector('[data-act="cursor"]'), "选择模式：滑动即选择文本", 1800);
      store(HINT_SEL, String(left - 1));
    }
  }
  // 钮上方的小提示（深色气泡）
  var hintEl = null, hintTimer = null;
  function showHint(anchor, text, autoHide) {
    hideHint();
    if (!anchor || !root) return;
    var r = root.getBoundingClientRect(), a2 = anchor.getBoundingClientRect();
    hintEl = document.createElement("div");
    hintEl.className = "hint";
    hintEl.textContent = text;
    sr.appendChild(hintEl);
    var w = hintEl.offsetWidth;
    hintEl.style.left = Math.max(8, Math.min(r.width - w - 8, a2.left + a2.width / 2 - w / 2 - r.left)) + "px";
    hintEl.style.top = a2.top - r.top - 42 + "px";
    if (autoHide) hintTimer = setTimeout(hideHint, autoHide);
  }
  function hideHint() {
    clearTimeout(hintTimer);
    if (hintEl && hintEl.parentNode) hintEl.parentNode.removeChild(hintEl);
    hintEl = null;
  }

  // ---- 上拉展开工具（照 fluxdo）：在卡片上竖着拖，面板跟着手指展开 / 收起；松手时往上甩得快（< -240px/s）
  // 或拉过 16% 就展开（展开着往下拖要拉过 16% 才收起）。收着时往下拖 = 收起键盘。点顶上的小横条切换。
  var cdrag = null;
  function cardDragStart(e) {
    var t = e.target;
    if (!ui.card || !ui.card.contains(t) || t.closest(".pbody,input") && !t.closest(".handle")) return;
    cdrag = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false, open0: panelOpen, samples: [[e.timeStamp, e.clientY]], handle: !!t.closest(".handle") };
  }
  function cardDragMove(e) {
    var d = cdrag;
    if (!d || e.pointerId !== d.id) return;
    var dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.samples.push([e.timeStamp, e.clientY]);
    if (d.samples.length > 6) d.samples.shift();
    if (!d.active) {
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx)) return;
      if (!d.open0 && dy > 0) {
        // 收着往下拖：收起键盘
        cdrag = null;
        kbHide();
        unpressNow();
        return;
      }
      if (d.open0 && dy < 0) return;
      d.active = true;
      try { ui.card.setPointerCapture(d.id); } catch (er) {} // 手指拖出去再松开也收得到
      ui.card.classList.add("drag");
      unpressNow();
      dragSuppress = true;
      closePop();
      var card = ui.card;
      clearTimeout(card._t);
      card.style.transition = "none";
      if (!d.open0) {
        d.hc = card.getBoundingClientRect().height;
        panelKb = kbOpen();
        if (panelKb) kbHide();
        panelOpen = true;
        customizing = false;
        drawPanel();
        card.style.height = "";
        d.he = card.getBoundingClientRect().height;
      } else {
        d.he = card.getBoundingClientRect().height;
        panelOpen = false;
        drawPanel();
        card.style.height = "";
        d.hc = card.getBoundingClientRect().height;
        panelOpen = true;
        drawPanel();
      }
      card.style.height = (d.open0 ? d.he : d.hc) + "px";
    }
    var span = Math.max(1, d.he - d.hc);
    d.p = Math.max(0, Math.min(1, (d.open0 ? 1 : 0) - dy / span));
    ui.card.style.height = d.hc + span * d.p + "px";
    ui.pbody.style.opacity = d.p;
  }
  function cardDragEnd(e) {
    var d = cdrag;
    if (!d || (e && e.pointerId !== d.id)) return;
    cdrag = null;
    ui.card.classList.remove("drag");
    if (!d.active) {
      if (d.handle && e && e.type === "pointerup") {
        if (panelOpen) closePanel(true);
        else openPanel();
      }
      return;
    }
    var s0 = d.samples[0], s1 = d.samples[d.samples.length - 1];
    var v = s1[0] > s0[0] ? ((s1[1] - s0[1]) / (s1[0] - s0[0])) * 1000 : 0;
    var open = v < -240 || (v <= 240 && d.p > (d.open0 ? 0.84 : 0.16));
    var card = ui.card;
    var target = open ? d.he : d.hc;
    card.style.transition = "height " + (open ? 280 : 200) + "ms " + EO;
    ui.pbody.style.transition = "opacity .2s";
    card.style.height = target + "px";
    ui.pbody.style.opacity = open ? 1 : 0;
    card._t = setTimeout(function () {
      card.style.transition = "";
      card.style.height = "";
      ui.pbody.style.transition = "";
      ui.pbody.style.opacity = "";
      panelOpen = open;
      customizing = false;
      drawPanel();
    }, open ? 290 : 210);
    if (!open && panelKb) {
      panelKb = false;
      kbRestore(); // 拖着收起面板：之前键盘开着就还回去
    }
    setTimeout(function () { dragSuppress = false; }, 50);
  }
  var dragSuppress = false;

  // ---- 选区 ----
  function sel() {
    return sr && sr.getSelection ? sr.getSelection() : document.getSelection();
  }
  function onSel() {
    if (!root || composing) return;
    var s = sel();
    if (s && s.rangeCount && ui.ed.contains(s.anchorNode)) {
      range = s.getRangeAt(0).cloneRange();
      drawState();
    }
  }
  // 把焦点和选区还给正文（点工具按钮之前）
  function restore() {
    var s = sel();
    if (sr.activeElement !== ui.ed) ui.ed.focus({ preventScroll: true });
    var cur = s.rangeCount ? s.getRangeAt(0) : null;
    // 选区本来就在正文里、和记下的一样：别重设（重设会让浏览器忘掉「接下来打的字加粗」，空白处连点两下粗体关不掉）
    if (cur && ui.ed.contains(cur.startContainer) && (!range || (cur.startContainer === range.startContainer &&
      cur.startOffset === range.startOffset && cur.endContainer === range.endContainer && cur.endOffset === range.endOffset))) return;
    if (range && ui.ed.contains(range.startContainer)) {
      s.removeAllRanges();
      s.addRange(range);
    } else if (!(s.rangeCount && ui.ed.contains(s.anchorNode))) {
      s.selectAllChildren(ui.ed);
      s.collapseToEnd();
    }
  }
  var hist = { u: 0, r: 0 }; // 能撤销几步、能恢复几步（自己记）
  function exec(name, val) {
    restore();
    try { document.execCommand(name, false, val); } catch (e) {}
    if (name === "undo") {
      if (hist.u > 0) hist.u--;
      hist.r++;
    } else if (name === "redo") {
      if (hist.r > 0) hist.r--;
      hist.u++;
    } else if (name !== "copy") {
      hist.u++;
      hist.r = 0;
    }
    fixQuotes();
    touched = true;
    onSel();
    changed();
  }
  function block(tag) {
    restore();
    if (tag === "blockquote") {
      if (inQuote()) {
        unquote();
        hist.u++;
        hist.r = 0;
        touched = true;
        onSel();
        changed();
        return;
      }
      return exec("formatBlock", "blockquote");
    }
    var cur = "";
    try { cur = String(document.queryCommandValue("formatBlock") || "").toLowerCase(); } catch (e) {}
    exec("formatBlock", cur === tag ? "div" : tag);
  }

  // ---- 引用：一个引用块里一行一个 <div>，回车是在引用里换行；挨着的引用合成一个（竖线连着）；
  // 空行按回车跳出引用；光标在引用里再点「引用」，只把选中的几行（或当前这一行）移出来 ----
  var BLOCK_RE = /^(DIV|P|H[1-6]|UL|OL|LI|TABLE|BLOCKQUOTE|HR|PRE)$/;
  function elOf(n) { return n && (n.nodeType === 1 ? n : n.parentNode); }
  function inQuote() {
    var s2 = sel();
    var e = s2 && s2.rangeCount ? elOf(s2.anchorNode) : null;
    var q = e && e.closest && e.closest("blockquote");
    return q && ui.ed.contains(q) ? q : null;
  }
  function caretSave() {
    var s2 = sel();
    if (!s2 || !s2.rangeCount) return null;
    var r = s2.getRangeAt(0);
    return [r.startContainer, r.startOffset, r.endContainer, r.endOffset];
  }
  function caretRestore(c) {
    if (!c || !ui.ed.contains(c[0]) || !ui.ed.contains(c[2])) return;
    try {
      var r = document.createRange();
      r.setStart(c[0], c[1]);
      r.setEnd(c[2], c[3]);
      var s2 = sel();
      s2.removeAllRanges();
      s2.addRange(r);
    } catch (e) {}
  }
  function fixQuotes() {
    if (!ui.ed || composing) return;
    var qs = [].slice.call(ui.ed.querySelectorAll("blockquote"));
    if (!qs.length) return;
    var c = caretSave();
    qs.forEach(function (q) {
      var run = null;
      [].slice.call(q.childNodes).forEach(function (n) {
        if (n.nodeType === 1 && BLOCK_RE.test(n.nodeName)) {
          run = null;
          return;
        }
        if (n.nodeType === 3 && !n.nodeValue.length) return;
        if (!run) {
          run = document.createElement("div");
          q.insertBefore(run, n);
        }
        run.appendChild(n);
        if (n.nodeName === "BR") run = null;
      });
    });
    qs.forEach(function (q) {
      if (!q.parentNode) return;
      for (;;) {
        var next = q.nextSibling;
        while (next && next.nodeType === 3 && !/\S/.test(next.nodeValue)) next = next.nextSibling;
        if (!next || next.nodeName !== "BLOCKQUOTE") break;
        while (next.firstChild) q.appendChild(next.firstChild);
        next.parentNode.removeChild(next);
      }
    });
    caretRestore(c);
  }
  function unquote() {
    var q = inQuote();
    if (!q) return;
    fixQuotes();
    var s2 = sel();
    var r = s2.getRangeAt(0);
    var c = caretSave();
    var lines = [].slice.call(q.children);
    var picked = lines.filter(function (ln) { return r.intersectsNode(ln); });
    if (!picked.length) picked = lines;
    var last = lines.indexOf(picked[picked.length - 1]);
    var after = document.createElement("blockquote");
    lines.slice(last + 1).forEach(function (ln) { after.appendChild(ln); });
    var ref = q.nextSibling;
    picked.forEach(function (ln) { q.parentNode.insertBefore(ln, ref); });
    if (after.firstChild) q.parentNode.insertBefore(after, ref);
    if (!q.firstChild) q.parentNode.removeChild(q);
    caretRestore(c);
  }
  // 引用里空的一行按回车：跳出引用
  function onBeforeInput(e) {
    if (e.inputType !== "insertParagraph" && e.inputType !== "insertLineBreak") return;
    var s2 = sel();
    if (!s2 || !s2.rangeCount || !s2.isCollapsed) return;
    var q = inQuote();
    if (!q) return;
    var e0 = elOf(s2.anchorNode);
    var line = e0.closest("div,p");
    if (!line || line === q || !q.contains(line)) line = null;
    if (/\S/.test((line || q).textContent) || (line || q).querySelector("img,.zh-img")) return;
    e.preventDefault();
    var out = document.createElement("div");
    out.appendChild(document.createElement("br"));
    var rest = null;
    if (line && line.parentNode === q && line.nextSibling) {
      // 中间的空行：后面的几行另成一个引用
      rest = document.createElement("blockquote");
      while (line.nextSibling) rest.appendChild(line.nextSibling);
    }
    if (line) line.parentNode.removeChild(line);
    q.parentNode.insertBefore(out, q.nextSibling);
    if (rest) q.parentNode.insertBefore(rest, out.nextSibling);
    if (!/\S/.test(q.textContent) && !q.querySelector("img,.zh-img")) q.parentNode.removeChild(q);
    var r = document.createRange();
    r.setStart(out, 0);
    r.collapse(true);
    s2.removeAllRanges();
    s2.addRange(r);
    hist.u++;
    hist.r = 0;
    touched = true;
    onSel();
    changed();
  }
  function selectAll() {
    restore();
    var s = sel();
    s.selectAllChildren(ui.ed);
    onSel();
  }
  // App 里的网页一般读不到剪贴板（没给权限，readText 会悄悄失败），这种时候「粘贴」变灰；长按正文用系统的粘贴
  var pasteOk = false;
  function checkPaste() {
    pasteOk = false;
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText || !navigator.permissions) return;
      navigator.permissions.query({ name: "clipboard-read" }).then(function (st) {
        pasteOk = st.state === "granted";
      }).catch(function () {});
    } catch (e) {}
  }
  function paste() {
    if (!navigator.clipboard || !navigator.clipboard.readText) return;
    navigator.clipboard.readText().then(function (t) {
      if (t) exec("insertText", t);
    }).catch(function () {});
  }
  function move(dir) {
    restore();
    var s = sel();
    try {
      s.modify(extendSel ? "extend" : "move", dir === "left" ? "backward" : dir === "right" ? "forward" : dir === "up" ? "backward" : "forward",
        dir === "up" || dir === "down" ? "line" : "character");
    } catch (e) {}
    onSel();
  }

  // 常用按钮的「按下」状态（光标在粗体里，粗体按钮就亮）
  function drawState() {
    if (!ui.qs || composing) return;
    var s = sel();
    var inside = s && s.rangeCount && ui.ed.contains(s.anchorNode);
    [].slice.call(ui.qs.querySelectorAll("[data-tool]")).forEach(function (b) {
      var t = BY[b.getAttribute("data-tool")];
      var on = false;
      if (inside) try {
        if (t.st) on = document.queryCommandState(t.st);
        else if (t.block === "blockquote") on = !!inQuote();
        else if (t.block) on = String(document.queryCommandValue("formatBlock") || "").toLowerCase() === t.block;
      } catch (e) {}
      b.classList.toggle("on", !!on);
      b.disabled = !canDo(t.id);
    });
  }

  // ---- 工具卡片 ----
  function drawQuick() {
    ui.qs.innerHTML = quick.map(function (id) {
      return '<button class="ib" data-tool="' + id + '" aria-label="' + BY[id].lb + '">' + ico(id) + "</button>";
    }).join("");
    drawState();
  }

  function active(t) {
    var s2 = sel();
    if (!s2 || !s2.rangeCount || !ui.ed.contains(s2.anchorNode)) return false;
    try {
      if (t.st) return document.queryCommandState(t.st);
      if (t.block === "blockquote") return !!inQuote();
      if (t.block) return String(document.queryCommandValue("formatBlock") || "").toLowerCase() === t.block;
    } catch (e) {}
    return false;
  }
  function tileHtml(t) {
    var inQ = quick.indexOf(t.id) >= 0;
    var on = customizing ? inQ : active(t);
    var off = !customizing && !canDo(t.id);
    return '<button class="tile' + (on ? " in" : "") + '" data-tool="' + t.id + '"' + (off ? " disabled" : "") + '><span class="ic">' + ico(t.id) + "</span>" +
      '<span class="lb">' + t.lb + "</span>" +
      '<span class="badge ' + (inQ ? "y" : "n") + '">' + ico(inQ ? "check" : "plus", 14) + "</span></button>";
  }

  // 展开的面板：上面是常用的（没有标题），下面按「格式 / 插入 / 编辑」放其余的
  var searching = false, searchText = "";
  function drawPanel() {
    if (searching) {
      var kw = searchText.trim();
      var hit = TOOLS.filter(function (t) { return !kw || t.lb.indexOf(kw) >= 0 || t.id.indexOf(kw.toLowerCase()) >= 0; });
      ui.pbody.innerHTML = hit.length ? '<div class="grid">' + hit.map(tileHtml).join("") + "</div>" : '<div class="nores">没有这个工具</div>';
      if (!ui.foot.querySelector(".srch")) {
        ui.foot.innerHTML = '<div class="srch"><button class="ib" data-act="search-off" aria-label="返回">' + ico("back", 22) + '</button>' +
          '<input type="search" placeholder="搜索工具" autocomplete="off"></div>' +
          '<button class="dn" data-act="close-panel" aria-label="收起">' + ico("down") + "</button>";
        var inp = ui.foot.querySelector("input");
        inp.value = searchText;
        inp.addEventListener("input", function () {
          searchText = inp.value;
          drawPanel();
        });
      }
      ui.card.classList.toggle("open", panelOpen);
      ui.card.classList.toggle("custom", false);
      return;
    }
    var top = quick.map(function (id) { return BY[id]; });
    var html = '<div class="grid">' + top.map(tileHtml).join("") + "</div>";
    SECTIONS.forEach(function (s) {
      var rest = TOOLS.filter(function (t) { return t.sec === s && quick.indexOf(t.id) < 0; });
      if (rest.length) html += '<div class="sec">' + s + '</div><div class="grid">' + rest.map(tileHtml).join("") + "</div>";
    });
    ui.pbody.innerHTML = html;
    ui.foot.innerHTML = customizing
      ? '<button class="tb" data-act="done">' + ico("check", 22) + '完成</button><button class="tb" data-act="reset">重置</button><span class="grow"></span>' +
        '<button class="dn" data-act="close-panel" aria-label="收起">' + ico("down") + "</button>"
      : searching
      ? '<div class="srch"><button class="ib" data-act="search-off" aria-label="返回">' + ico("back", 22) + '</button>' +
        '<input type="search" placeholder="搜索工具" autocomplete="off"></div>' +
        '<button class="dn" data-act="close-panel" aria-label="收起">' + ico("down") + "</button>"
      : '<button class="tb" data-act="customize">' + ico("pencil", 22) + '自定义</button><span class="grow"></span>' +
        '<button class="ib" data-act="search" aria-label="搜索工具">' + ico("search", 22) + "</button>" +
        '<button class="dn" data-act="close-panel" aria-label="收起">' + ico("down") + "</button>";
    ui.card.classList.toggle("open", panelOpen);
    ui.card.classList.toggle("custom", customizing);
  }

  function animateCard(change, open) {
    var card = ui.card;
    var h0 = card.getBoundingClientRect().height;
    change();
    var h1 = card.getBoundingClientRect().height;
    if (Math.abs(h1 - h0) < 1) return;
    clearTimeout(card._t);
    card.style.transition = "none";
    card.style.height = h0 + "px";
    void card.offsetHeight;
    card.style.transition = "height " + (open ? 280 : 200) + "ms " + EO;
    card.style.height = h1 + "px";
    card._t = setTimeout(function () {
      card.style.transition = "";
      card.style.height = "";
    }, open ? 300 : 220);
  }

  function openPanel() {
    closePop();
    panelKb = kbOpen();
    if (panelKb) kbHide(); // 键盘开着：收起来给面板腾地方（正文还拿着焦点）
    animateCard(function () {
      panelOpen = true;
      customizing = searching = false;
      drawPanel();
      ui.pbody.scrollTop = 0;
    }, true);
  }
  // restore：之前键盘开着就还回去（点 ⌄、点小横条收起时）；在面板里选了工具就不还（比如选图片，不要弹键盘）
  function closePanel(restoreKb) {
    animateCard(function () {
      panelOpen = customizing = searching = false;
      drawPanel();
    }, false);
    if (panelKb && restoreKb) kbRestore();
    else if (kbOpen()) kbHide(); // 在面板里选了工具（比如搜索时键盘开着）：收起键盘
    panelKb = false;
  }

  function runTool(id, btn) {
    var t = BY[id];
    if (!t) return;
    if (t.run) t.run(btn);
    else if (t.block) block(t.block);
    else exec(t.cmd);
  }

  function onClick(e) {
    var b = e.target.closest && e.target.closest("[data-act],[data-tool]");
    if (!b || !root) return;
    if (dragSuppress) return; // 刚才是在卡片上拖（展开 / 收起），不是点
    if (longFired) {
      longFired = false; // 刚才是长按
      return;
    }
    var act = b.getAttribute("data-act");
    var tool = b.getAttribute("data-tool");
    if (tool && b.classList.contains("tile")) {
      if (customizing) {
        var i = quick.indexOf(tool);
        if (i >= 0) quick.splice(i, 1);
        else quick.push(tool);
        store(QUICK_KEY, JSON.stringify(quick));
        drawQuick();
        drawPanel();
        return;
      }
      closePanel();
      runTool(tool, ui.card.querySelector(".quick"));
      return;
    }
    if (tool) return runTool(tool, b);
    if (act === "send") return submit();
    if (act === "open") return openPanel();
    if (act === "close-panel") return closePanel(true);
    if (act === "search") {
      searching = true;
      searchText = "";
      customizing = false;
      drawPanel();
      var inp = ui.foot.querySelector("input");
      if (inp) inp.focus();
      return;
    }
    if (act === "search-off") {
      searching = false;
      return drawPanel();
    }
    if (act === "customize") {
      customizing = true;
      return drawPanel();
    }
    if (act === "done") {
      customizing = false;
      return drawPanel();
    }
    if (act === "reset") {
      quick = DEFAULT_QUICK.slice();
      store(QUICK_KEY, null);
      drawQuick();
      return drawPanel();
    }
    if (act === "cursor" && swiped) {
      swiped = false; // 刚才是按住滑动移动光标，不是点
      return;
    }
    if (act === "cursor") {
      hideHint();
      return openMenu(b, [
        { t: "向左移动", i: "mleft", run: function () { move("left"); } },
        { t: "向右移动", i: "mright", run: function () { move("right"); } },
        { t: "向上移动", i: "mup", run: function () { move("up"); } },
        { t: "向下移动", i: "mdown", run: function () { move("down"); } },
        { t: "扩展选区", i: "extend", check: extendSel, run: function () { toggleSelect(); } }
      ], true);
    }
    if (act === "editmenu") return openGrid(b, ["undo", "redo", "selall", "copy", "cut", "paste", "clearall", "original"]);
  }

  // 正文里点图片：× 删掉；没传上的点一下重试
  function onEditorClick(e) {
    var w = e.target.closest && e.target.closest(".zh-img");
    if (!w) {
      // 点的是正文：弹键盘（键盘收着时正文是 inputmode=none，拿到焦点不会自己弹）；面板开着就先收起面板
      if (panelOpen) {
        panelKb = false;
        closePanel();
      }
      return kbShow();
    }
    var id = w.getAttribute("data-zh");
    var it = items[id];
    if (e.target.closest(".px")) {
      if (submitting) return;
      if (it && it.file) return removeItem(id);
      w.parentNode.removeChild(w);
      touched = true;
      changed();
      return;
    }
    if (it && it.status === "fail") {
      it.status = "wait";
      paint(id);
      pump();
      changed();
    }
  }

  // ---- 弹出的小菜单（卡片上方） ----
  var popRight = false;
  function placePop(alignRight) {
    popRight = alignRight;
    var h = root.getBoundingClientRect().height;
    var top = ui.card.getBoundingClientRect().top - root.getBoundingClientRect().top;
    ui.pop.style.bottom = h - top + 8 + "px";
    ui.pop.style.top = "auto";
    ui.pop.style.left = alignRight ? "auto" : "16px";
    ui.pop.style.right = alignRight ? "16px" : "auto";
    ui.mask.style.display = "block";
    ui.pop.style.display = "block";
  }
  var popTimer = null;
  function openPop(html, alignRight, bind, anchor) {
    if (panelOpen) closePanel();
    clearTimeout(popTimer);
    var pop = ui.pop;
    pop.classList.remove("in", "out");
    pop.innerHTML = html;
    placePop(alignRight);
    // 展开的起点：点的那个按钮（fluxdo 的菜单从按钮的位置长出来）
    var pr = pop.getBoundingClientRect(), ar = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    pop.style.setProperty("--ox", ar ? Math.round(ar.left + ar.width / 2 - pr.left) + "px" : (alignRight ? "90%" : "10%"));
    pop.style.setProperty("--oy", ar ? Math.round(ar.top + ar.height / 2 - pr.top) + "px" : "100%");
    void pop.offsetWidth;
    pop.classList.add("in");
    popKb = kbOpen();
    if (bind) bind(pop);
  }
  var popKb = false; // 打开小窗时键盘开着没有
  function closePop() {
    if (!ui.pop || ui.pop.style.display !== "block") return;
    var pop = ui.pop, mask = ui.mask;
    // 小窗里的输入框（比如链接地址）拿着焦点：还给正文，键盘回到打开小窗之前的样子（不然输入框一删，焦点和键盘都没了）
    if (pop.contains(sr.activeElement)) {
      restore();
      if (popKb) kbShow();
      else kbHide();
    }
    mask.style.display = "none";
    pop.classList.remove("in");
    pop.classList.add("out");
    clearTimeout(popTimer);
    popTimer = setTimeout(function () {
      pop.style.display = "none";
      pop.classList.remove("out");
      pop.innerHTML = "";
    }, 160);
  }
  // 一列：图标 + 文字
  function openMenu(anchor, list, alignRight) {
    openPop(list.map(function (m, k) {
      return '<button class="mi' + (m.on ? " on" : "") + '" data-k="' + k + '">' + (m.i ? ico(m.i) : "") + "<span>" + m.t + "</span>" +
        (m.check ? '<span class="ck">' + ico("check", 18) + "</span>" : "") + "</button>";
    }).join(""), alignRight, function (pop) {
      [].slice.call(pop.querySelectorAll(".mi")).forEach(function (el) {
        el.addEventListener("click", function () {
          var m = list[+el.getAttribute("data-k")];
          if (!m.keep) closePop();
          m.run(el);
        });
      });
    }, anchor);
  }
  // 三列格子：撤销、恢复、全选、复制、剪切、粘贴
  function canDo(id) {
    var has = range && !range.collapsed && ui.ed.contains(range.startContainer);
    if (id === "undo") return hist.u > 0;
    if (id === "redo") return hist.r > 0;
    if (id === "copy" || id === "cut") return !!has;
    if (id === "paste") return pasteOk;
    if (id === "clearall" || id === "selall") return !ui.ed.classList.contains("empty");
    return true;
  }
  function openGrid(anchor, ids) {
    openPop('<div class="g3">' + ids.map(function (id) {
      return '<button data-g="' + id + '"' + (canDo(id) ? "" : " disabled") + ">" +
        ico(id) + "<span>" + BY[id].lb + "</span></button>";
    }).join("") + "</div>", false, function (pop) {
      [].slice.call(pop.querySelectorAll("[data-g]")).forEach(function (el) {
        el.addEventListener("click", function () {
          closePop();
          runTool(el.getAttribute("data-g"));
        });
      });
    }, anchor);
  }

  var COLORS = ["#1a1c1e", "#d93025", "#e8710a", "#188038", "#1a73e8", "#9334e6", "#80868b"];
  var MARKS = ["none", "#fff59d", "#c8e6c9", "#bbdefb", "#f8bbd0"];
  function openColor(anchor) {
    openPop('<div class="row"><b>文字</b>' + COLORS.map(function (c) {
      return '<button class="sw" data-c="' + c + '" style="background:' + c + '" aria-label="文字颜色"></button>';
    }).join("") + '</div><div class="row"><b>背景</b>' + MARKS.map(function (c) {
      return '<button class="sw' + (c === "none" ? " none" : "") + '" data-m="' + c + '"' + (c === "none" ? "" : ' style="background:' + c + '"') + ' aria-label="背景颜色"></button>';
    }).join("") + "</div>", false, function (pop) {
      [].slice.call(pop.querySelectorAll("[data-c]")).forEach(function (el) {
        el.addEventListener("click", function () {
          closePop();
          exec("foreColor", el.getAttribute("data-c"));
        });
      });
      [].slice.call(pop.querySelectorAll("[data-m]")).forEach(function (el) {
        el.addEventListener("click", function () {
          closePop();
          var c = el.getAttribute("data-m");
          exec("hiliteColor", c === "none" ? "transparent" : c);
        });
      });
    }, anchor);
  }
  function openSize(anchor) {
    openMenu(anchor, [["小", 2], ["正常", 3], ["大", 5], ["特大", 6]].map(function (s) {
      return { t: s[0], run: function () { exec("fontSize", String(s[1])); } };
    }), false);
  }
  function openLink(anchor) {
    var s = sel();
    var picked = range && !range.collapsed ? range.toString() : "";
    openPop('<div style="width:280px;padding:6px 8px">' +
      '<input class="fld" data-f="url" type="url" placeholder="链接地址" autocomplete="off">' +
      (picked ? "" : '<input class="fld" data-f="text" type="text" placeholder="显示的文字（可以不写）" autocomplete="off">') +
      '<div class="acts"><button data-a="no">取消</button><button class="pri" data-a="ok">确定</button></div></div>', false, function (pop) {
      var url = pop.querySelector('[data-f="url"]');
      var txt = pop.querySelector('[data-f="text"]');
      url.focus();
      pop.querySelector('[data-a="no"]').addEventListener("click", closePop);
      pop.querySelector('[data-a="ok"]').addEventListener("click", function () {
        var u = url.value.trim();
        closePop();
        if (!u) return;
        if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "http://" + u;
        if (/^\s*javascript:/i.test(u)) return;
        if (picked) exec("createLink", u);
        else exec("insertHTML", '<a href="' + esc(u) + '">' + esc((txt && txt.value.trim()) || u) + "</a>&nbsp;");
      });
    }, anchor);
    void s;
  }
  function openTable(anchor) {
    var r = 3, c = 3;
    openPop('<div style="padding:6px 10px;width:240px">' +
      '<div class="row"><b>行</b><div class="step"><button data-s="r-">−</button><span data-v="r">3</span><button data-s="r+">+</button></div></div>' +
      '<div class="row"><b>列</b><div class="step"><button data-s="c-">−</button><span data-v="c">3</span><button data-s="c+">+</button></div></div>' +
      '<div class="acts"><button data-a="no">取消</button><button class="pri" data-a="ok">插入</button></div></div>', false, function (pop) {
      [].slice.call(pop.querySelectorAll("[data-s]")).forEach(function (el) {
        el.addEventListener("click", function () {
          var k = el.getAttribute("data-s");
          if (k[0] === "r") r = Math.max(1, Math.min(10, r + (k[1] === "+" ? 1 : -1)));
          else c = Math.max(1, Math.min(6, c + (k[1] === "+" ? 1 : -1)));
          pop.querySelector('[data-v="r"]').textContent = r;
          pop.querySelector('[data-v="c"]').textContent = c;
        });
      });
      pop.querySelector('[data-a="no"]').addEventListener("click", closePop);
      pop.querySelector('[data-a="ok"]').addEventListener("click", function () {
        closePop();
        var row = "<tr>" + new Array(c + 1).join("<td><br></td>") + "</tr>";
        exec("insertHTML", "<table><tbody>" + new Array(r + 1).join(row) + "</tbody></table><div><br></div>");
      });
    }, anchor);
  }

  // ---- 图片 ----
  function pickImages() {
    kbHide(); // 选图片、确认、上传都不要键盘
    ui.input.value = "";
    ui.input.click();
  }

  function addFiles(list) {
    var files = [].slice.call(list || []).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|bmp)$/i.test(f.name); });
    files = files.slice(0, Math.max(0, MAX - present().length));
    if (files.length) openConfirm(files);
  }

  // ---- 上传图片确认：预览（多张左右翻）、压缩质量、大概多大、隐私打码、编辑图片 ----
  var batch = null; // {list: [{file, name, url, canvas}], i, q}
  function openConfirm(files) {
    closePop();
    if (panelOpen) closePanel();
    kbHide();
    batch = { list: files.map(function (f) { return { file: f, name: f.name || "image.jpg", url: URL.createObjectURL(f), canvas: null }; }), i: 0, q: 85 };
    var lay = document.createElement("div");
    lay.className = "layer";
    lay.innerHTML = '<div class="dlg"><h2>上传图片确认</h2>' +
      '<div class="pv"><img alt=""><button class="nv l" data-c="prev" aria-label="上一张">' + ico("prev") + '</button>' +
      '<button class="nv r" data-c="next" aria-label="下一张">' + ico("next") + '</button><span class="pg"></span>' +
      '<button class="rm" data-c="drop" aria-label="不传这张">×</button><span class="ed2">已编辑</span></div>' +
      '<div class="qrow"><span>压缩质量：</span><input type="range" min="30" max="100" step="5" value="85"><b>85%</b></div>' +
      '<div class="szl">' + ico("image", 20) + "<span></span></div>" +
      '<div class="two"><button class="t1" data-c="mosaic">' + ico("shield", 22) + '隐私打码</button>' +
      '<button class="t2" data-c="edit">' + ico("pencil", 22) + "编辑图片</button></div>" +
      '<div class="acts2"><button data-c="cancel">取消</button><button class="pri" data-c="ok">上传</button></div></div>';
    sr.appendChild(lay);
    ui.layer = lay;
    var range2 = lay.querySelector("input[type=range]");
    range2.addEventListener("input", function () {
      batch.q = +range2.value;
      drawConfirm();
      estimate();
    });
    lay.addEventListener("click", function (e) {
      var b2 = e.target.closest && e.target.closest("[data-c]");
      if (e.target === lay) return closeConfirm();
      if (!b2) return;
      var c = b2.getAttribute("data-c");
      var cur = batch.list[batch.i];
      if (c === "prev" || c === "next") {
        batch.i = (batch.i + (c === "next" ? 1 : batch.list.length - 1)) % batch.list.length;
        drawConfirm();
        estimate();
      } else if (c === "drop") {
        batch.list.splice(batch.i, 1);
        if (!batch.list.length) return closeConfirm();
        batch.i = Math.min(batch.i, batch.list.length - 1);
        drawConfirm();
        estimate();
      } else if (c === "mosaic") {
        openMosaic(cur, function (cv) { setEdited(cur, cv); });
      } else if (c === "edit") {
        openCrop(cur, function (cv) { setEdited(cur, cv); });
      } else if (c === "cancel") {
        closeConfirm();
      } else if (c === "ok") {
        var list = batch.list, q = batch.q;
        closeConfirm();
        startUploads(list, q);
      }
    });
    drawConfirm();
    estimate();
  }
  function closeConfirm() {
    var L = ui.layer;
    ui.layer = null;
    batch = null;
    if (!L) return;
    L.classList.add("bye");
    setTimeout(function () { if (L.parentNode) L.parentNode.removeChild(L); }, 170);
  }
  function setEdited(entry, cv) {
    entry.canvas = cv;
    cv.toBlob(function (b) {
      if (!b) return;
      entry.url = URL.createObjectURL(b);
      if (batch) {
        drawConfirm();
        estimate();
      }
    }, "image/jpeg", 0.9);
  }
  function drawConfirm() {
    if (!batch || !ui.layer) return;
    var L = ui.layer, cur = batch.list[batch.i], many = batch.list.length > 1;
    L.querySelector(".pv img").src = cur.url;
    L.querySelector(".pg").textContent = batch.i + 1 + "/" + batch.list.length;
    [].slice.call(L.querySelectorAll(".nv,.pg")).forEach(function (el) { el.style.display = many ? "" : "none"; });
    L.querySelector(".ed2").style.display = cur.canvas ? "" : "none";
    var r2 = L.querySelector("input[type=range]");
    r2.style.setProperty("--p", ((batch.q - 30) / 70) * 100 + "%");
    L.querySelector(".qrow b").textContent = batch.q + "%";
  }
  function kb(n) {
    return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : (n / 1024).toFixed(1) + " KB";
  }
  // 大概多大：真的压一下当前这张，按它的比例估全部
  var estTimer = null, estSeq = 0;
  function estimate() {
    if (!batch) return;
    var total = batch.list.reduce(function (t, e) { return t + e.file.size; }, 0);
    var label = "原始大小" + (batch.list.length > 1 ? "（" + batch.list.length + " 张）" : "") + "：" + kb(total);
    var span = ui.layer.querySelector(".szl span");
    span.innerHTML = esc(label);
    clearTimeout(estTimer);
    var my = ++estSeq, cur = batch.list[batch.i], q = batch.q;
    estTimer = setTimeout(function () {
      encode(cur, q).then(function (blob) {
        if (!batch || my !== estSeq) return;
        var r = blob.size / cur.file.size;
        var est = cur.canvas || q < 100 ? Math.min(total, total * r) : total;
        if (!cur.canvas && r >= 1) est = total;
        span.innerHTML = esc(label) + " → <em>约 " + kb(est) + "</em>";
      });
    }, 200);
  }

  // 解出图片（长边最多 2560），编辑、压缩都从这里开始；编辑过的直接用编辑结果
  function loadCanvas(entry) {
    if (entry.canvas) return Promise.resolve(entry.canvas);
    return createImageBitmap(entry.file).then(function (bmp) {
      var k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      var g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      return c;
    });
  }
  // 按压缩质量出要传的文件：100% 又没编辑过就传原图；GIF 不动（会丢动画）
  function encode(entry, q) {
    if ((q >= 100 && !entry.canvas) || (/gif$/i.test(entry.file.type) && !entry.canvas) || !window.createImageBitmap) return Promise.resolve(entry.file);
    return loadCanvas(entry).then(function (c) {
      return new Promise(function (res) {
        c.toBlob(function (b) { res(b || entry.file); }, "image/jpeg", Math.min(q, 95) / 100);
      });
    }).catch(function () { return entry.file; });
  }

  // ---- 全屏编辑（隐私打码、编辑图片）共用的外壳 ----
  function openFull(title, foot, onOk) {
    var f = document.createElement("div");
    f.className = "full";
    f.innerHTML = '<div class="hd"><button data-h="no">取消</button><b>' + title + '</b><button class="ok" data-h="ok">完成</button></div>' +
      '<div class="stage"></div><div class="ft">' + foot + "</div>";
    sr.appendChild(f);
    function bye() {
      f.classList.add("bye");
      setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 190);
    }
    f.querySelector('[data-h="no"]').addEventListener("click", bye);
    f.querySelector('[data-h="ok"]').addEventListener("click", function () {
      bye();
      onOk();
    });
    return f;
  }
  // 画布放进舞台中间（按比例缩小），返回显示的位置和比例
  function fitCanvas(stage, cv, w, h) {
    var sw = stage.clientWidth - 32, sh = stage.clientHeight - 32;
    var k = Math.min(sw / w, sh / h);
    var dw = Math.round(w * k), dh = Math.round(h * k);
    cv.style.width = dw + "px";
    cv.style.height = dh + "px";
    cv.style.left = Math.round((stage.clientWidth - dw) / 2) + "px";
    cv.style.top = Math.round((stage.clientHeight - dh) / 2) + "px";
    return { x: (stage.clientWidth - dw) / 2, y: (stage.clientHeight - dh) / 2, w: dw, h: dh, k: k };
  }

  // 隐私打码：手指涂过的地方打上马赛克（按原图算每一格的平均颜色，涂几遍都一样），可以撤销
  function openMosaic(entry, done) {
    loadCanvas(entry).then(function (base) {
      var W = base.width, H = base.height;
      var orig = base.getContext("2d").getImageData(0, 0, W, H);
      var cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      var g = cv.getContext("2d");
      g.putImageData(orig, 0, 0);
      var cell = Math.max(6, Math.round(Math.max(W, H) / 48));
      var sizes = [["小", 0.035], ["中", 0.06], ["大", 0.1]];
      var radius = Math.max(W, H) * 0.06;
      var strokes = [], painted = {};
      var f = openFull("隐私打码", sizes.map(function (z, k) {
        return '<button data-z="' + k + '"' + (k === 1 ? ' class="on"' : "") + ">" + z[0] + "</button>";
      }).join("") + '<button data-u="1" disabled>' + ico("undo", 20) + "撤销</button>", function () { done(cv); });
      var stage = f.querySelector(".stage");
      stage.appendChild(cv);
      var pos = fitCanvas(stage, cv, W, H);
      var undoBtn = f.querySelector("[data-u]");
      [].slice.call(f.querySelectorAll("[data-z]")).forEach(function (b2) {
        b2.addEventListener("click", function () {
          radius = Math.max(W, H) * sizes[+b2.getAttribute("data-z")][1];
          [].slice.call(f.querySelectorAll("[data-z]")).forEach(function (x) { x.classList.toggle("on", x === b2); });
        });
      });
      function block(bx, by) {
        var key = bx + "," + by;
        if (painted[key]) return;
        painted[key] = 1;
        var x0 = bx * cell, y0 = by * cell, x1 = Math.min(W, x0 + cell), y1 = Math.min(H, y0 + cell);
        if (x0 >= W || y0 >= H || x1 <= 0 || y1 <= 0) return;
        var r = 0, gg = 0, b3 = 0, n = 0, d = orig.data;
        for (var y = y0; y < y1; y += 2) {
          for (var x = x0; x < x1; x += 2) {
            var i = (y * W + x) * 4;
            r += d[i]; gg += d[i + 1]; b3 += d[i + 2]; n++;
          }
        }
        g.fillStyle = "rgb(" + Math.round(r / n) + "," + Math.round(gg / n) + "," + Math.round(b3 / n) + ")";
        g.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
      function dab(x, y, rad) {
        for (var by = Math.floor((y - rad) / cell); by <= Math.floor((y + rad) / cell); by++) {
          for (var bx = Math.floor((x - rad) / cell); bx <= Math.floor((x + rad) / cell); bx++) {
            var cx = (bx + 0.5) * cell, cy = (by + 0.5) * cell;
            if ((cx - x) * (cx - x) + (cy - y) * (cy - y) <= (rad + cell / 2) * (rad + cell / 2)) block(bx, by);
          }
        }
      }
      function line(a2, b4, rad) {
        var dx = b4[0] - a2[0], dy = b4[1] - a2[1], len = Math.sqrt(dx * dx + dy * dy), steps = Math.max(1, Math.ceil(len / (rad / 2)));
        for (var k = 1; k <= steps; k++) dab(a2[0] + (dx * k) / steps, a2[1] + (dy * k) / steps, rad);
      }
      function at(e) {
        return [(e.clientX - cv.getBoundingClientRect().left) / pos.k, (e.clientY - cv.getBoundingClientRect().top) / pos.k];
      }
      var cur = null;
      cv.addEventListener("pointerdown", function (e) {
        cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
        cur = { r: radius, pts: [at(e)] };
        strokes.push(cur);
        dab(cur.pts[0][0], cur.pts[0][1], cur.r);
        undoBtn.disabled = false;
      });
      cv.addEventListener("pointermove", function (e) {
        if (!cur) return;
        var p2 = at(e);
        line(cur.pts[cur.pts.length - 1], p2, cur.r);
        cur.pts.push(p2);
      });
      function up() {
        if (cur) haptic("tick");
        cur = null;
      }
      cv.addEventListener("pointerup", up);
      cv.addEventListener("pointercancel", up);
      undoBtn.addEventListener("click", function () {
        haptic("tick");
        strokes.pop();
        painted = {};
        g.putImageData(orig, 0, 0);
        strokes.forEach(function (st) {
          dab(st.pts[0][0], st.pts[0][1], st.r);
          for (var k = 1; k < st.pts.length; k++) line(st.pts[k - 1], st.pts[k], st.r);
        });
        undoBtn.disabled = !strokes.length;
      });
    }).catch(function () {});
  }

  // 编辑图片：左转 / 右转、拖框裁剪、还原
  function openCrop(entry, done) {
    loadCanvas(entry).then(function (base) {
      var rot = 0, crop = { x: 0, y: 0, w: 1, h: 1 };
      var f = openFull("编辑图片", '<button data-r="l">' + ico("rotl", 20) + "向左转</button>" +
        '<button data-r="r">' + ico("rotr", 20) + "向右转</button>" +
        '<button data-r="0">' + ico("reset", 20) + "还原</button>", function () { done(output()); });
      var stage = f.querySelector(".stage");
      var cv = document.createElement("canvas");
      var box = document.createElement("div");
      box.className = "crop";
      box.innerHTML = '<i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i>';
      stage.appendChild(cv);
      stage.appendChild(box);
      var pos = null;
      function dims() { return rot % 2 ? [base.height, base.width] : [base.width, base.height]; }
      function drawRot(target, scale) {
        var d = dims();
        target.width = Math.max(1, Math.round(d[0] * scale));
        target.height = Math.max(1, Math.round(d[1] * scale));
        var g = target.getContext("2d");
        g.save();
        g.translate(target.width / 2, target.height / 2);
        g.rotate((rot * Math.PI) / 2);
        g.drawImage(base, (-base.width * scale) / 2, (-base.height * scale) / 2, base.width * scale, base.height * scale);
        g.restore();
      }
      function render() {
        var d = dims();
        pos = fitCanvas(stage, cv, d[0], d[1]);
        drawRot(cv, Math.min(1, (pos.w * (window.devicePixelRatio || 1)) / d[0]));
        place();
      }
      function place() {
        box.style.left = pos.x + crop.x * pos.w + "px";
        box.style.top = pos.y + crop.y * pos.h + "px";
        box.style.width = crop.w * pos.w + "px";
        box.style.height = crop.h * pos.h + "px";
      }
      function output() {
        var full = document.createElement("canvas");
        drawRot(full, 1);
        var out = document.createElement("canvas");
        var x = Math.round(crop.x * full.width), y = Math.round(crop.y * full.height);
        out.width = Math.max(1, Math.round(crop.w * full.width));
        out.height = Math.max(1, Math.round(crop.h * full.height));
        out.getContext("2d").drawImage(full, x, y, out.width, out.height, 0, 0, out.width, out.height);
        return out;
      }
      [].slice.call(f.querySelectorAll("[data-r]")).forEach(function (b2) {
        b2.addEventListener("click", function () {
          var r = b2.getAttribute("data-r");
          rot = r === "0" ? 0 : (rot + (r === "r" ? 1 : 3)) % 4;
          crop = { x: 0, y: 0, w: 1, h: 1 };
          render();
        });
      });
      // 拖四个角改大小，拖框里面挪位置
      var drag = null, MIN = 0.08;
      stage.addEventListener("pointerdown", function (e) {
        var r0 = stage.getBoundingClientRect();
        var px = (e.clientX - r0.left - pos.x) / pos.w, py = (e.clientY - r0.top - pos.y) / pos.h;
        var tx = 28 / pos.w, ty = 28 / pos.h;
        var near = function (a2, b4, t) { return Math.abs(a2 - b4) <= t; };
        var mode = null;
        if (near(px, crop.x, tx) && near(py, crop.y, ty)) mode = "a";
        else if (near(px, crop.x + crop.w, tx) && near(py, crop.y, ty)) mode = "b";
        else if (near(px, crop.x, tx) && near(py, crop.y + crop.h, ty)) mode = "c";
        else if (near(px, crop.x + crop.w, tx) && near(py, crop.y + crop.h, ty)) mode = "d";
        else if (px > crop.x && px < crop.x + crop.w && py > crop.y && py < crop.y + crop.h) mode = "m";
        if (!mode) return;
        stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
        drag = { mode: mode, px: px, py: py, c: { x: crop.x, y: crop.y, w: crop.w, h: crop.h } };
      });
      stage.addEventListener("pointermove", function (e) {
        if (!drag) return;
        var r0 = stage.getBoundingClientRect();
        var dx = (e.clientX - r0.left - pos.x) / pos.w - drag.px, dy = (e.clientY - r0.top - pos.y) / pos.h - drag.py;
        var c = drag.c, x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h;
        if (drag.mode === "m") {
          var nx = Math.max(0, Math.min(1 - c.w, c.x + dx)), ny = Math.max(0, Math.min(1 - c.h, c.y + dy));
          crop = { x: nx, y: ny, w: c.w, h: c.h };
        } else {
          if (drag.mode === "a" || drag.mode === "c") x0 = Math.max(0, Math.min(x1 - MIN, x0 + dx));
          else x1 = Math.min(1, Math.max(x0 + MIN, x1 + dx));
          if (drag.mode === "a" || drag.mode === "b") y0 = Math.max(0, Math.min(y1 - MIN, y0 + dy));
          else y1 = Math.min(1, Math.max(y0 + MIN, y1 + dy));
          crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        }
        place();
      });
      function up() { drag = null; }
      stage.addEventListener("pointerup", up);
      stage.addEventListener("pointercancel", up);
      render();
    }).catch(function () {});
  }

  // 点了「上传」：插进正文（每张一行），开始传；上面出上传队列
  function startUploads(list, q) {
    var html = "";
    var ids = [];
    list.forEach(function (e) {
      var id = String(++seq);
      items[id] = { file: e.file, canvas: e.canvas, name: e.name, thumb: e.url, q: q, status: "wait", pct: 0 };
      ids.push(id);
      html += "<div>" + imgHtml(id, e.url) + "</div>";
    });
    if (!html) return;
    exec("insertHTML", html + "<div><br></div>"); // 插在光标处，后面空一行接着写
    ids.forEach(paint);
    if (ui.queue) ui.queue.classList.remove("min");
    pump();
    changed();
  }

  // 一张图的样子：传完什么都不盖；等着 / 上传中盖一层写百分比，底下一条进度；失败写「重试」
  function paint(id) {
    var it = items[id];
    if (!it || !ui.ed) return;
    drawQueue();
    [].slice.call(ui.ed.querySelectorAll('.zh-img[data-zh="' + id + '"]')).forEach(function (w) {
      var pm = w.querySelector(".pm"), pb = w.querySelector(".pb");
      if (!pm || !pb) return;
      pm.style.display = it.status === "done" ? "none" : "flex";
      pb.style.display = it.status === "up" || it.status === "wait" ? "block" : "none";
      pm.setAttribute("data-t", it.status === "fail" ? "重试" : it.status === "wait" ? "等待" : it.pct + "%");
      pb.firstChild.style.width = (it.status === "up" ? it.pct : 0) + "%";
    });
  }

  // 同时传两张
  function pump() {
    var active = 0;
    Object.keys(items).forEach(function (id) { if (items[id].status === "up") active++; });
    Object.keys(items).forEach(function (id) {
      if (active < 2 && items[id].status === "wait") {
        active++;
        upload(id);
      }
    });
  }

  // 按确认框里选的压缩质量出文件；压完反而更大（又没编辑过）就传原图
  function prepare(it) {
    return encode(it, it.q == null ? 85 : it.q).then(function (b) {
      if (b === it.file || (!it.canvas && b.size >= it.file.size)) return it.file;
      it.name = it.name.replace(/\.[^.]*$/, "") + ".jpg";
      return b;
    });
  }

  // 登录凭证：跟学校页面一样，先找 sessionStorage，再找 cookie
  function token() {
    var iso = vm && vm.$cookieIsolation, cas = vm && vm.$cookieCas;
    var t = iso && sessionStorage.getItem(iso + "_AccessToken");
    if (t) return t;
    var m = cas && document.cookie.match(new RegExp("(^| )" + cas + "_AccessToken=([^;]*)(;|$)"));
    return m ? unescape(m[2]) : "";
  }

  function upload(id) {
    var it = items[id];
    it.status = "up";
    it.prep = true; // 正在准备（压缩），传起来以后变成百分比
    it.pct = 0;
    paint(id);
    changed();
    prepare(it).then(function (blob) {
      if (it.gone || !vm) return;
      var fd = new FormData();
      fd.append("file", blob, it.name);
      var x = new XMLHttpRequest();
      it.xhr = x;
      it.prep = false;
      it.size = blob.size;
      x.upload.onprogress = function (e) {
        if (!e.lengthComputable) return;
        it.pct = Math.min(99, Math.floor((e.loaded / e.total) * 100));
        paint(id);
      };
      x.onload = function () {
        var r = null;
        try { r = JSON.parse(x.responseText); } catch (e) {}
        if (x.status < 300 && r && r.code === "40001" && r.content && r.content.publicUrl) {
          it.url = r.content.publicUrl;
          it.status = "done";
          it.pct = 100;
        } else {
          it.status = "fail";
        }
        finish(id);
      };
      x.onerror = x.ontimeout = function () {
        it.status = "fail";
        finish(id);
      };
      x.open("POST", vm.$publicSingleFile());
      var t = token();
      if (t) x.setRequestHeader("Authorization", t);
      x.timeout = 180000;
      x.send(fd);
    });
  }

  // ---- 上传队列（工具卡片上面）：每张一行，缩略图、名字、状态、进度条、×；全传完 1.5 秒后收起 ----
  var queueIds = [], queueTimer = null;
  function drawQueue() {
    if (!ui.queue) return;
    var live = present();
    Object.keys(items).forEach(function (id) {
      var it = items[id];
      if (it.file && queueIds.indexOf(id) < 0 && it.status !== "done") queueIds.push(id);
    });
    queueIds = queueIds.filter(function (id) { return items[id] && live.indexOf(items[id]) >= 0; });
    var list = queueIds.map(function (id) { return items[id]; });
    var done = list.filter(function (it) { return it.status === "done"; }).length;
    var fail = list.filter(function (it) { return it.status === "fail"; }).length;
    var busy = list.length - done - fail;
    clearTimeout(queueTimer);
    if (!list.length) {
      ui.queue.classList.remove("show");
      return;
    }
    ui.queue.classList.remove("bye");
    ui.queue.classList.add("show");
    var h = ui.queue.querySelector(".qh");
    h.classList.toggle("bad", !!fail && !busy);
    h.querySelector("b").textContent = busy ? (list.some(function (it) { return it.status === "up" && !it.prep; }) ? "正在上传" : "正在准备") :
      fail ? "有 " + fail + " 张没传上" : "上传完成";
    h.querySelector(".qc").textContent = done + "/" + list.length;
    // 行没变就只改文字和进度条（整个重画缩略图会闪）
    if (ui.qls.getAttribute("data-k") !== queueIds.join()) {
      ui.qls.setAttribute("data-k", queueIds.join());
      ui.qls.innerHTML = queueIds.map(function (id) {
        return '<div class="qr" data-q="' + id + '"><img src="' + esc(items[id].thumb) + '" alt="">' +
          '<div class="m"><div class="n"></div><div class="s"></div><div class="bar"><i></i></div></div>' +
          '<button class="qx" data-x="' + id + '" aria-label="取消">' + ico("close", 20) + "</button></div>";
      }).join("");
    }
    queueIds.forEach(function (id) {
      var it = items[id], row = ui.qls.querySelector('[data-q="' + id + '"]');
      if (!row) return;
      row.classList.toggle("bad", it.status === "fail");
      row.querySelector(".n").textContent = it.name;
      row.querySelector(".s").textContent = it.status === "done" ? "已上传" : it.status === "fail" ? "没传上，点这里重试" : it.status === "wait" ? "等待中" :
        it.prep ? "正在准备" : "上传中 " + it.pct + "%" + (it.size ? " · " + kb(it.size) : "");
      row.querySelector(".bar i").style.width = (it.status === "done" ? 100 : it.status === "up" && !it.prep ? it.pct : 0) + "%";
    });
    if (!busy && !fail) {
      queueTimer = setTimeout(function () {
        if (!ui.queue) return;
        var q = ui.queue;
        q.classList.add("bye");
        queueTimer = setTimeout(function () {
          queueIds = [];
          q.classList.remove("show", "bye");
        }, 190);
      }, 1500);
    }
  }
  function onQueueClick(e) {
    var x = e.target.closest && e.target.closest("[data-x]");
    if (x) return removeItem(x.getAttribute("data-x"));
    var row = e.target.closest && e.target.closest("[data-q]");
    var it = row && items[row.getAttribute("data-q")];
    if (it && it.status === "fail") {
      it.status = "wait";
      paint(row.getAttribute("data-q"));
      pump();
      changed();
    }
  }
  // 取消一张：停止上传，从正文里拿掉
  function removeItem(id) {
    var it = items[id];
    if (!it || submitting) return;
    it.gone = true;
    if (it.xhr) try { it.xhr.abort(); } catch (e) {}
    [].slice.call(ui.ed.querySelectorAll('.zh-img[data-zh="' + id + '"]')).forEach(function (w) {
      var p2 = w.parentNode;
      p2.removeChild(w);
      if (p2 !== ui.ed && !p2.textContent && !p2.querySelector("img,.zh-img")) p2.parentNode && p2.parentNode.removeChild(p2);
    });
    delete items[id];
    touched = true;
    drawQueue();
    changed();
    pump();
  }

  function finish(id) {
    var it = items[id];
    it.xhr = null;
    if (it.gone) return;
    paint(id);
    changed();
    pump();
  }

  // ---- 提交 ----
  // 提交：交给学校页面组件自己的 saveEditor()（接口、参数、提示、成功返回上一页都是学校的）。
  // 学校的提示被我们的页面盖住了，看不见，所以盯着学校的提交请求（$api.studySpaceSubmitContent）看结果：
  // 交上了才删草稿（学校接着返回上一页，我们的页面撤掉）；没交上在我们页面上红字写原因、发送恢复；请求没回来之前不能再点
  var submitErr = "";
  function submit() {
    if (!vm || submitting || ui.fab.disabled) return;
    closePop();
    if (panelOpen) closePanel();
    submitting = true;
    submitErr = "";
    changed();
    var key = DRAFT_KEY + (activity().tchTeachingActivityCode || "");
    var api = vm.$api, orig = api && api.studySpaceSubmitContent, seen = false;
    if (typeof orig === "function") {
      api.studySpaceSubmitContent = function () {
        api.studySpaceSubmitContent = orig;
        seen = true;
        var pr = orig.apply(this, arguments);
        if (pr && pr.then) {
          pr.then(function () {
            store(key, null);
          }, function (err) {
            submitFailed(err);
          });
        }
        return pr;
      };
    }
    setSchool(serialize(false));
    vm.$nextTick(function () {
      try {
        vm.saveEditor();
      } catch (e) {
        if (orig) api.studySpaceSubmitContent = orig;
        return submitFailed(e);
      }
      if (orig && seen) return;
      if (orig) api.studySpaceSubmitContent = orig;
      // 找不到学校的提交接口（网站改了）：退回老办法，看学校页面还转不转圈
      var started = Date.now();
      (function wait() {
        if (!root) return;
        if (vm.btnLoading || Date.now() - started < 800) return setTimeout(wait, 300);
        setTimeout(function () {
          if (!root || !vm || vm.btnLoading) return;
          submitting = false;
          changed();
        }, 800);
      })();
    });
  }
  function submitFailed(err) {
    var msg = err && (err.message || err.msg || (err.data && err.data.message)) || "";
    submitting = false;
    submitErr = "没交上" + (msg ? "：" + String(msg).slice(0, 40) : "，再点一次试试");
    if (root) changed();
  }

  window.__ZHGC_HOMEWORK__ = { tick: tick };
  window.addEventListener("hashchange", tick);
  setInterval(tick, 400);
  tick();
})();
