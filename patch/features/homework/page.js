// 交作业：智慧学习（ijx.cqpue.edu.cn/integration_platform/studentApp.html，App 里打开的网页）的
// 「提交作业结果」页（#/mobEditor）盖上我们自己的编辑页。样子参考 fluxdo（github.com/Lingyan000/fluxdo）的回复框：
// 上面「× 标题 … 发送」，中间写正文，下面一张浮起来的工具卡片（常用按钮一排，点 ^ 展开全部，可以自定义常用的）。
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
  var BIG = 1.5 * 1024 * 1024; // 大于这个的照片先压缩（长边 2560，JPEG 85%）再传
  var QUICK_KEY = "zhgc_hw_quick"; // 自定义的常用按钮
  var DRAFT_KEY = "zhgc_hw_draft:"; // + 作业编号
  var C = { primary: "#38608f", text: "#1a1c1e", sub: "#44474e", hint: "#8b8e96", bg: "#f8f9ff", card: "#f2f3fa",
    line: "#e1e2ec", tile: "#e5e7ee", tileOn: "#d3e3fd", red: "#ba1a1a" };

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
    extend: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2 2.5"/><rect x="9" y="9" width="6" height="6" fill="currentColor"/>'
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
    { id: "paste", lb: "粘贴", sec: "编辑", run: function () { paste(); } }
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
    "font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;color:" + C.text + ";-webkit-tap-highlight-color:transparent;text-align:left}" +
    "*{box-sizing:border-box}" +
    "button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer}" +
    ".ib{width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;flex:none}" +
    ".ib:active,.tile:active .ic,.mi:active,.g3 button:active{background:rgba(56,96,143,.12)}" +
    ".ib:disabled{opacity:.38}" +
    ".top{flex:none;display:flex;align-items:center;height:68px;padding:0 12px 0 6px;border-bottom:1px solid " + C.line + "}" +
    ".top .x{color:" + C.primary + "}" +
    ".ttl{flex:1;min-width:0;display:flex;align-items:center;gap:8px;margin-left:6px;font-size:19px;font-weight:500;white-space:nowrap;overflow:hidden}" +
    ".ttl span{overflow:hidden;text-overflow:ellipsis}" +
    ".ttl svg{flex:none;color:" + C.sub + "}" +
    ".fab{flex:none;width:52px;height:52px;border-radius:26px;margin-left:6px;background:" + C.primary + ";color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.25)}" +
    ".fab:disabled{background:#c4c6cf;box-shadow:none}" +
    ".body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:18px 22px 8px}" +
    ".ed{position:relative;min-height:100%;outline:0;font-size:17px;line-height:1.65;word-break:break-word;caret-color:" + C.primary + "}" +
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
    ".card{flex:none;position:relative;margin:0 12px 12px;margin-bottom:calc(12px + env(safe-area-inset-bottom));background:" + C.card + ";border:1px solid " + C.line + ";" +
    "border-radius:26px;box-shadow:0 2px 10px rgba(0,0,0,.06);overflow:hidden}" +
    ".handle{width:36px;height:4px;border-radius:2px;background:#c4c6cf;margin:9px auto 3px}" +
    ".ctx{display:flex;align-items:center;height:52px;padding:0 8px 0 18px;gap:12px}" +
    ".ctx .t{flex:1;min-width:0;font-size:15.5px;color:" + C.sub + ";white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".ctx svg.r{flex:none;color:" + C.sub + "}" +
    ".seg{flex:none;display:flex;align-items:center;background:" + C.tile + ";border-radius:16px;height:42px}" +
    ".seg .ib{width:46px;height:42px;border-radius:16px}" +
    ".seg i{width:1px;height:20px;background:#c4c6cf}" +
    ".sep{height:1px;background:" + C.line + ";margin:0 16px}" +
    ".quick{display:flex;align-items:center;height:60px;padding:0 6px 0 8px}" +
    ".qs{flex:1;min-width:0;display:flex;overflow-x:auto;scrollbar-width:none}.qs::-webkit-scrollbar{display:none}" +
    ".qs .ib{width:40px;border-radius:14px}" +
    ".qs .ib.on{background:" + C.tileOn + ";color:" + C.primary + "}" +
    ".vsep{flex:none;width:1px;height:24px;background:#c4c6cf;margin:0 4px}" +
    ".panel{display:none}" +
    ".open .panel{display:block}.open .ctx,.open .quick,.open .sep0{display:none}" +
    ".pbody{max-height:52vh;overflow-y:auto;padding:4px 14px 10px}" +
    ".sec{font-size:14px;color:" + C.sub + ";margin:12px 6px 6px}" +
    ".grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 4px;padding:8px 0 4px}" +
    ".tile{display:flex;flex-direction:column;align-items:center;gap:7px;position:relative}" +
    ".tile .ic{width:58px;height:58px;border-radius:18px;background:" + C.tile + ";display:flex;align-items:center;justify-content:center}" +
    ".tile.in .ic{background:" + C.tileOn + ";color:" + C.primary + "}" +
    ".tile .lb{font-size:13.5px;color:" + C.sub + ";white-space:nowrap}" +
    ".badge{display:none;position:absolute;top:-6px;left:50%;margin-left:16px;width:22px;height:22px;border-radius:11px;align-items:center;justify-content:center;border:2px solid " + C.card + "}" +
    ".custom .badge{display:flex}" +
    ".badge.y{background:" + C.primary + ";color:#fff}.badge.n{background:#dfe1ea;color:" + C.sub + "}" +
    ".foot{display:flex;align-items:center;height:60px;padding:0 8px 0 10px;border-top:1px solid " + C.line + "}" +
    ".foot .tb{display:flex;align-items:center;gap:8px;height:44px;padding:0 12px;color:" + C.primary + ";font-size:16.5px;border-radius:22px}" +
    ".foot .grow{flex:1}" +
    ".foot .dn{width:58px;height:42px;border-radius:16px;background:" + C.tileOn + ";color:" + C.primary + ";display:flex;align-items:center;justify-content:center}" +
    ".mask{position:absolute;left:0;top:0;right:0;bottom:0;z-index:9;display:none}" +
    ".pop{position:absolute;z-index:10;display:none;background:#eceef6;border-radius:22px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:8px;max-width:calc(100% - 32px)}" +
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
      '<div class="top">' +
      '<button class="ib x" data-act="close" aria-label="关闭">' + ico("close", 26) + "</button>" +
      '<div class="ttl">' + ico("reply", 22) + "<span>" + (vm.isSave ? "保存" : "提交") + esc(what) + "</span></div>" +
      '<button class="ib" data-act="more" aria-label="更多">' + ico("more") + "</button>" +
      '<button class="fab" data-act="send" aria-label="' + (vm.isSave ? "保存" : "提交") + '"></button>' +
      "</div>" +
      '<div class="body"><div class="ed empty" contenteditable="true" data-ph="写点什么吧…"></div></div>' +
      '<div class="stat"></div>' +
      '<div class="card">' +
      '<div class="handle"></div>' +
      '<div class="ctx">' + '<svg class="r" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + P.reply + "</svg>" +
      '<span class="t">' + esc(a.tchTeachingActivityName || what) + "</span>" +
      '<div class="seg"><button class="ib" data-act="editmenu" aria-label="编辑">' + ico("editmenu", 22) + "</button><i></i>" +
      '<button class="ib" data-act="cursor" aria-label="光标">' + ico("cursor", 22) + "</button></div></div>" +
      '<div class="sep sep0"></div>' +
      '<div class="quick"><div class="qs"></div><div class="vsep"></div><button class="ib" data-act="open" aria-label="全部工具">' + ico("up") + "</button></div>" +
      '<div class="panel"><div class="pbody"></div><div class="foot"></div></div>' +
      "</div>" +
      '<div class="mask"></div><div class="pop"></div>' +
      '<input type="file" accept="image/*" multiple style="display:none">';
    document.body.appendChild(root);
    ui.ed = sr.querySelector(".ed");
    ui.body = sr.querySelector(".body");
    ui.stat = sr.querySelector(".stat");
    ui.card = sr.querySelector(".card");
    ui.qs = sr.querySelector(".qs");
    ui.pbody = sr.querySelector(".pbody");
    ui.foot = sr.querySelector(".foot");
    ui.fab = sr.querySelector(".fab");
    ui.mask = sr.querySelector(".mask");
    ui.pop = sr.querySelector(".pop");
    ui.input = sr.querySelector("input[type=file]");

    // 点按钮不要抢走正文的焦点（选区还在，键盘不收起）；输入框除外
    sr.addEventListener("mousedown", function (e) {
      if (e.target.closest && !e.target.closest(".ed,input")) e.preventDefault();
    });
    sr.addEventListener("click", onClick);
    ui.ed.addEventListener("input", function () {
      touched = true;
      changed();
    });
    ui.ed.addEventListener("click", onEditorClick);
    ui.mask.addEventListener("click", closePop);
    ui.input.addEventListener("change", function () {
      addFiles(ui.input.files);
    });
    document.addEventListener("selectionchange", onSel);
    new MutationObserver(changed).observe(ui.ed, { childList: true, subtree: true, characterData: true });

    try { document.execCommand("styleWithCSS", false, true); } catch (e) {}
    drawQuick();
    drawPanel();
    // 草稿优先（这个作业上次没交的），没有就用学校读回的以前的内容（打回、保存过的，异步来）
    var draft = load(DRAFT_KEY + (a.tchTeachingActivityCode || ""));
    if (draft) {
      setContent(draft);
      touched = true;
    } else {
      setContent(vm.content || "");
    }
    unwatch = vm.$watch("content", function (c) {
      if (!touched && !submitting) setContent(c || "");
    });
    changed();
  }

  function unmount() {
    Object.keys(items).forEach(function (id) {
      var it = items[id];
      it.gone = true;
      if (it.xhr) try { it.xhr.abort(); } catch (e) {}
    });
    if (submitting && vm) store(DRAFT_KEY + (activity().tchTeachingActivityCode || ""), null); // 交上去了（学校页面返回了），草稿删掉
    else saveDraft();
    if (unwatch) unwatch();
    document.removeEventListener("selectionchange", onSel);
    clearTimeout(draftTimer);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = sr = vm = unwatch = null;
    items = {};
    ui = {};
  }

  // ---- 内容 ----
  // 以前的内容（HTML，学校读回的或者草稿）放进正文：去掉脚本和事件属性，图片换成「已经传好的图片」
  function setContent(html) {
    if (!root) return;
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
    if (!vm || !touched || submitting) return;
    var code = activity().tchTeachingActivityCode;
    if (!code) return;
    store(DRAFT_KEY + code, serialize(true) || null);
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
      var empty = !text && !imgs.length && !ed.querySelector("hr,table,li");
      ed.classList.toggle("empty", empty);
      var up = 0, fail = 0, done = 0;
      imgs.forEach(function (it) {
        if (it.status === "done") done++;
        else if (it.status === "fail") fail++;
        else up++;
      });
      ui.stat.classList.toggle("bad", !!fail);
      ui.stat.textContent = fail ? "有 " + fail + " 张没传上，点图片重试" : up ? "上传中 " + done + "/" + imgs.length + (text ? " · " + text.length + " 字" : "") : text ? text.length + " 字" : "";
      ui.fab.disabled = submitting || !!up || !!fail || empty;
      ui.fab.innerHTML = submitting ? '<span class="spin"></span>' : ico(vm && vm.isSave ? "save" : "send", 26);
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 800);
    });
  }

  // ---- 选区 ----
  function sel() {
    return sr && sr.getSelection ? sr.getSelection() : document.getSelection();
  }
  function onSel() {
    if (!root) return;
    var s = sel();
    if (s && s.rangeCount && ui.ed.contains(s.anchorNode)) {
      range = s.getRangeAt(0).cloneRange();
      drawState();
    }
  }
  // 把焦点和选区还给正文（点工具按钮之前）
  function restore() {
    var s = sel();
    ui.ed.focus({ preventScroll: true });
    if (range && ui.ed.contains(range.startContainer)) {
      s.removeAllRanges();
      s.addRange(range);
    } else if (!(s.rangeCount && ui.ed.contains(s.anchorNode))) {
      s.selectAllChildren(ui.ed);
      s.collapseToEnd();
    }
  }
  function exec(name, val) {
    restore();
    try { document.execCommand(name, false, val); } catch (e) {}
    touched = true;
    onSel();
    changed();
  }
  function block(tag) {
    restore();
    var cur = "";
    try { cur = String(document.queryCommandValue("formatBlock") || "").toLowerCase(); } catch (e) {}
    exec("formatBlock", cur === tag ? "div" : tag);
  }
  function selectAll() {
    restore();
    var s = sel();
    s.selectAllChildren(ui.ed);
    onSel();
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
    if (!ui.qs) return;
    [].slice.call(ui.qs.querySelectorAll("[data-tool]")).forEach(function (b) {
      var t = BY[b.getAttribute("data-tool")];
      var on = false;
      try {
        if (t.st) on = document.queryCommandState(t.st);
        else if (t.block) on = String(document.queryCommandValue("formatBlock") || "").toLowerCase() === t.block;
      } catch (e) {}
      b.classList.toggle("on", !!on);
    });
  }

  // ---- 工具卡片 ----
  function drawQuick() {
    ui.qs.innerHTML = quick.map(function (id) {
      return '<button class="ib" data-tool="' + id + '" aria-label="' + BY[id].lb + '">' + ico(id) + "</button>";
    }).join("");
    drawState();
  }

  function tileHtml(t) {
    var inQ = quick.indexOf(t.id) >= 0;
    return '<button class="tile' + (customizing && inQ ? " in" : "") + '" data-tool="' + t.id + '"><span class="ic">' + ico(t.id) + "</span>" +
      '<span class="lb">' + t.lb + "</span>" +
      '<span class="badge ' + (inQ ? "y" : "n") + '">' + ico(inQ ? "check" : "plus", 14) + "</span></button>";
  }

  // 展开的面板：上面是常用的（没有标题），下面按「格式 / 插入 / 编辑」放其余的
  function drawPanel() {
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
      : '<button class="tb" data-act="customize">' + ico("pencil", 22) + '自定义</button><span class="grow"></span>' +
        '<button class="dn" data-act="close-panel" aria-label="收起">' + ico("down") + "</button>";
    ui.card.classList.toggle("open", panelOpen);
    ui.card.classList.toggle("custom", customizing);
  }

  function openPanel() {
    closePop();
    panelOpen = true;
    customizing = false;
    ui.ed.blur(); // 收起键盘，给面板腾地方
    drawPanel();
    ui.pbody.scrollTop = 0;
  }
  function closePanel() {
    panelOpen = customizing = false;
    drawPanel();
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
    if (act === "close") return history.back();
    if (act === "send") return submit();
    if (act === "more") return openMenu(b, [
      { t: "清空", run: function () { selectAll(); exec("delete"); } },
      { t: "用学校原来的页面", run: function () { skipVm = vm; unmount(); } }
    ], true);
    if (act === "open") return openPanel();
    if (act === "close-panel") return closePanel();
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
    if (act === "cursor") return openMenu(b, [
      { t: "向左移动", i: "mleft", keep: true, run: function () { move("left"); } },
      { t: "向右移动", i: "mright", keep: true, run: function () { move("right"); } },
      { t: "向上移动", i: "mup", keep: true, run: function () { move("up"); } },
      { t: "向下移动", i: "mdown", keep: true, run: function () { move("down"); } },
      { t: "扩展选区", i: "extend", keep: true, on: extendSel, run: function (el) { extendSel = !extendSel; el.classList.toggle("on", extendSel); } }
    ], true);
    if (act === "editmenu") return openGrid(b, ["undo", "redo", "selall", "copy", "cut", "paste"]);
  }

  // 正文里点图片：× 删掉；没传上的点一下重试
  function onEditorClick(e) {
    var w = e.target.closest && e.target.closest(".zh-img");
    if (!w) return;
    var id = w.getAttribute("data-zh");
    var it = items[id];
    if (e.target.closest(".px")) {
      if (submitting) return;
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
  function placePop(alignRight) {
    var h = root.getBoundingClientRect().height;
    var top = ui.card.getBoundingClientRect().top - root.getBoundingClientRect().top;
    ui.pop.style.bottom = h - top + 8 + "px";
    ui.pop.style.top = "auto";
    ui.pop.style.left = alignRight ? "auto" : "16px";
    ui.pop.style.right = alignRight ? "16px" : "auto";
    ui.mask.style.display = "block";
    ui.pop.style.display = "block";
  }
  function openPop(html, alignRight, bind) {
    if (panelOpen) closePanel();
    ui.pop.innerHTML = html;
    placePop(alignRight);
    if (bind) bind(ui.pop);
  }
  function closePop() {
    if (!ui.pop) return;
    ui.pop.style.display = "none";
    ui.mask.style.display = "none";
    ui.pop.innerHTML = "";
  }
  // 一列：图标 + 文字
  function openMenu(anchor, list, alignRight) {
    openPop(list.map(function (m, k) {
      return '<button class="mi' + (m.on ? " on" : "") + '" data-k="' + k + '">' + (m.i ? ico(m.i) : "") + "<span>" + m.t + "</span></button>";
    }).join(""), alignRight, function (pop) {
      [].slice.call(pop.querySelectorAll(".mi")).forEach(function (el) {
        el.addEventListener("click", function () {
          var m = list[+el.getAttribute("data-k")];
          if (!m.keep) closePop();
          m.run(el);
        });
      });
    });
  }
  // 三列格子：撤销、恢复、全选、复制、剪切、粘贴
  function openGrid(anchor, ids) {
    openPop('<div class="g3">' + ids.map(function (id) {
      return '<button data-g="' + id + '"' + (id === "paste" && !(navigator.clipboard && navigator.clipboard.readText) ? " disabled" : "") + ">" +
        ico(id) + "<span>" + BY[id].lb + "</span></button>";
    }).join("") + "</div>", false, function (pop) {
      [].slice.call(pop.querySelectorAll("[data-g]")).forEach(function (el) {
        el.addEventListener("click", function () {
          closePop();
          runTool(el.getAttribute("data-g"));
        });
      });
    });
  }

  var COLORS = ["#1a1c1e", "#d93025", "#e8710a", "#188038", "#1a73e8", "#9334e6", "#80868b"];
  var MARKS = ["none", "#fff59d", "#c8e6c9", "#bbdefb", "#f8bbd0"];
  function openColor() {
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
    });
  }
  function openSize() {
    openMenu(null, [["小", 2], ["正常", 3], ["大", 5], ["特大", 6]].map(function (s) {
      return { t: s[0], run: function () { exec("fontSize", String(s[1])); } };
    }), false);
  }
  function openLink() {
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
    });
    void s;
  }
  function openTable() {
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
    });
  }

  // ---- 图片 ----
  function pickImages() {
    ui.input.value = "";
    ui.input.click();
  }

  function addFiles(list) {
    var files = [].slice.call(list || []).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|bmp)$/i.test(f.name); });
    if (!files.length) return;
    var room = MAX - present().length;
    var html = "";
    var ids = [];
    files.slice(0, Math.max(0, room)).forEach(function (f) {
      var id = String(++seq);
      items[id] = { file: f, name: f.name || "image.jpg", thumb: URL.createObjectURL(f), status: "wait", pct: 0 };
      ids.push(id);
      html += "<div>" + imgHtml(id, items[id].thumb) + "</div>";
    });
    if (!html) return;
    exec("insertHTML", html + "<div><br></div>"); // 插在光标处，每张一行，后面空一行接着写
    ids.forEach(paint);
    pump();
    changed();
  }

  // 一张图的样子：传完什么都不盖；等着 / 上传中盖一层写百分比，底下一条进度；失败写「重试」
  function paint(id) {
    var it = items[id];
    if (!it || !ui.ed) return;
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

  // 大照片先压缩：长边 2560，JPEG 85%（作业照片够清楚，传得快很多）；压不了、压完更大就传原图
  function prepare(it) {
    var f = it.file;
    if (!/^image\/(jpeg|png|webp|bmp)$/i.test(f.type) || f.size < BIG || !window.createImageBitmap) return Promise.resolve(f);
    return createImageBitmap(f).then(function (bmp) {
      var k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      var g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      return new Promise(function (res) {
        c.toBlob(function (b) {
          if (b && b.size < f.size) {
            it.name = it.name.replace(/\.[^.]*$/, "") + ".jpg";
            res(b);
          } else res(f);
        }, "image/jpeg", 0.85);
      });
    }).catch(function () { return f; });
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
    it.pct = 0;
    paint(id);
    changed();
    prepare(it).then(function (blob) {
      if (it.gone || !vm) return;
      var fd = new FormData();
      fd.append("file", blob, it.name);
      var x = new XMLHttpRequest();
      it.xhr = x;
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

  function finish(id) {
    var it = items[id];
    it.xhr = null;
    if (it.gone) return;
    paint(id);
    changed();
    pump();
  }

  // ---- 提交 ----
  function submit() {
    if (!vm || submitting || ui.fab.disabled) return;
    closePop();
    if (panelOpen) closePanel();
    submitting = true;
    changed();
    vm.content = serialize(false);
    vm.$nextTick(function () {
      try {
        vm.saveEditor(); // 学校自己的提交：成功会提示并返回上一页（我们的页面跟着撤掉，草稿删掉）
      } catch (e) {
        submitting = false;
        changed();
        return;
      }
      var started = Date.now();
      (function wait() {
        if (!root) return;
        if (vm.btnLoading || Date.now() - started < 800) return setTimeout(wait, 300);
        // 学校页面不转圈了、我们还在：没交上（原因学校页面已经提示了），可以再点
        setTimeout(function () {
          if (!root || !vm || vm.btnLoading) return;
          submitting = false;
          changed();
        }, 800);
      })();
    });
  }

  window.__ZHGC_HOMEWORK__ = { tick: tick };
  window.addEventListener("hashchange", tick);
  setInterval(tick, 400);
  tick();
})();
