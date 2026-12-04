// 交作业：智慧学习（ijx.cqpue.edu.cn/integration_platform/studentApp.html，App 里打开的网页）的
// 「提交作业结果」页（#/mobEditor）盖上我们自己的页面：写几句话 + 从相册一次选多张图片，每张显示上传进度，传完点提交。
//
// 学校原来的页面是富文本编辑器（vue-html5-editor），插图片的工具栏要键盘弹出来才显示，很难点到。
// 我们只换「写内容、选图片」：图片照原来的办法传到学校的文件接口（vm.$publicSingleFile()，带登录凭证），
// 拿到图片地址后跟文字拼成一段 HTML（图片是 <img src="地址">，跟原来编辑器插的一样），
// 放进学校页面组件的 content，再调它自己的 saveEditor() 提交：接口、参数、提示、提交完返回都是学校原来的。
// 一次选多张靠 App 那边的 ZhgcPicker（<input type="file" accept="image/*" multiple> 时打开系统相册多选）。
// 详细见 docs/homework.md。
(function () {
  if (location.hostname !== "ijx.cqpue.edu.cn" || location.pathname.indexOf("/integration_platform/studentApp") !== 0) return;
  if (window.__ZHGC_HOMEWORK__) return;

  var MAX = 30; // 最多几张（跟 App 相册一次最多选的一样）
  var BIG = 1.5 * 1024 * 1024; // 大于这个的照片先压缩（长边 2560，JPEG 85%）再传
  var BLUE = "#2a96f3";
  var root = null; // 我们的页面（宿主元素，界面画在它的 Shadow DOM 里，跟学校页面的样式互不影响）
  var vm = null; // 学校的提交页组件（有 saveEditor 的那个）
  var items = []; // 图片：{id, file, name, thumb, status: wait/up/done/fail, pct, url, xhr, el}
  var seq = 0;
  var touched = false; // 用户动过（写了字、加了图）就不再用学校返回的旧内容覆盖
  var submitting = false;
  var unwatch = null;
  var ui = {};

  var CSS =
    ":host{all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#f5f6f8;display:flex;flex-direction:column;" +
    "font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;color:#333;-webkit-tap-highlight-color:transparent;text-align:left}" +
    "*{box-sizing:border-box}" +
    ".zh-main{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 12px 0}" +
    ".zh-card{background:#fff;border-radius:8px;padding:14px 16px;margin-bottom:12px}" +
    ".zh-title{font-size:18px;font-weight:600;line-height:1.4}" +
    ".zh-sub{font-size:13px;color:#999;margin-top:4px;line-height:1.4}" +
    ".zh-text{display:block;width:100%;min-height:96px;border:0;outline:0;resize:none;padding:0;margin:0;background:transparent;" +
    "font:inherit;font-size:15px;line-height:1.6;color:#333}" +
    ".zh-text::placeholder{color:#c0c4cc}" +
    ".zh-row{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px}" +
    ".zh-label{font-size:15px;font-weight:500}" +
    ".zh-count{font-size:13px;color:#999}" +
    ".zh-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}" +
    ".zh-tile{position:relative;padding-top:100%;border-radius:6px;overflow:hidden;background:#f2f3f5}" +
    ".zh-tile img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}" +
    ".zh-add:before,.zh-add:after{content:'';position:absolute;left:50%;top:50%;background:#b5b9c0;border-radius:1px}" +
    ".zh-add:before{width:28px;height:2px;margin:-1px 0 0 -14px}" +
    ".zh-add:after{width:2px;height:28px;margin:-14px 0 0 -1px}" +
    ".zh-mask{position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);color:#fff;font-size:14px;" +
    "display:flex;align-items:center;justify-content:center}" +
    ".zh-bar{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.3)}" +
    ".zh-bar i{display:block;height:100%;width:0;background:" + BLUE + ";transition:width .2s}" +
    ".zh-del{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;background:rgba(0,0,0,.5);" +
    "color:#fff;font-size:16px;line-height:22px;text-align:center;font-style:normal}" +
    ".zh-foot{background:#fff;padding:10px 16px;padding-bottom:calc(10px + env(safe-area-inset-bottom));border-top:1px solid #eee}" +
    ".zh-btn{display:block;width:100%;height:44px;border:0;border-radius:6px;background:" + BLUE + ";color:#fff;font-size:16px;font-family:inherit}" +
    ".zh-btn:disabled{background:#d9d9d9}" +
    ".zh-spin{display:inline-block;width:14px;height:14px;margin-right:8px;vertical-align:-2px;border:2px solid rgba(255,255,255,.45);" +
    "border-top-color:#fff;border-radius:50%;animation:zhgc-spin .8s linear infinite}" +
    "@keyframes zhgc-spin{to{transform:rotate(360deg)}}";

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // 学校的提交页组件：从任意一个组件的 $root 往下找有 saveEditor 的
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
      return;
    }
    if (root && vm && document.body.contains(vm.$el)) return;
    if (root) unmount(); // 换了一个作业（组件重新建了）
    var v = findVm();
    // 只换「提交作业 / 实践 / 任务结果」；预习、别处借用这个编辑器的，还用学校原来的
    if (!v || v.editType !== "activity" || v.tchTeachingActivityType === "PREVIEW") return;
    mount(v);
  }

  function mount(v) {
    vm = v;
    items = [];
    touched = false;
    submitting = false;
    var a = (vm.commonality && vm.commonality.stuPreviewActivity) || {};
    var what = (vm.activityTitleStr && vm.activityTitleStr()) || "作业";
    root = document.createElement("div");
    root.id = "zhgc-hw";
    var sr = root.attachShadow({ mode: "open" });
    sr.innerHTML =
      "<style>" + CSS + "</style>" +
      '<div class="zh-main">' +
      '<div class="zh-card"><div class="zh-title">提交' + esc(what) + "结果</div>" +
      (a.tchTeachingActivityName ? '<div class="zh-sub">' + esc(a.tchTeachingActivityName) + "</div>" : "") + "</div>" +
      '<div class="zh-card"><textarea class="zh-text" placeholder="写点什么（可以不写）"></textarea></div>' +
      '<div class="zh-card"><div class="zh-row"><span class="zh-label">图片</span><span class="zh-count"></span></div>' +
      '<div class="zh-grid"><div class="zh-tile zh-add"></div></div></div>' +
      "</div>" +
      '<div class="zh-foot"><button class="zh-btn" type="button"></button></div>' +
      '<input type="file" accept="image/*" multiple style="display:none">';
    document.body.appendChild(root);
    ui.text = sr.querySelector(".zh-text");
    ui.grid = sr.querySelector(".zh-grid");
    ui.add = sr.querySelector(".zh-add");
    ui.count = sr.querySelector(".zh-count");
    ui.btn = sr.querySelector(".zh-btn");
    ui.input = sr.querySelector("input[type=file]");
    ui.text.addEventListener("input", function () {
      touched = true;
      render();
    });
    ui.add.addEventListener("click", function () {
      ui.input.value = "";
      ui.input.click();
    });
    ui.input.addEventListener("change", function () {
      addFiles(ui.input.files);
    });
    ui.btn.addEventListener("click", submit);
    // 打回、保存过的作业：学校会把以前的内容读进 content（异步），拿来填上
    prefill(vm.content);
    unwatch = vm.$watch("content", function (c) {
      if (!touched && !submitting) prefill(c);
    });
    render();
  }

  function unmount() {
    items.forEach(function (it) {
      it.gone = true;
      if (it.xhr) try { it.xhr.abort(); } catch (e) {}
    });
    if (unwatch) unwatch();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = vm = unwatch = null;
    items = [];
    ui = {};
  }

  // 以前的内容（HTML）→ 文字 + 已经传好的图片
  function prefill(html) {
    if (!root || !html) return;
    var box = document.createElement("div");
    box.innerHTML = html;
    var imgs = [].slice.call(box.querySelectorAll("img")).map(function (i) { return i.getAttribute("src"); }).filter(Boolean);
    var text = html.replace(/<img[^>]*>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(div|p|li|h\d|tr)>/gi, "\n");
    box.innerHTML = text;
    ui.text.value = (box.textContent || "").replace(/ /g, " ").replace(/\n{3,}/g, "\n\n").replace(/^\s+|\s+$/g, "");
    items.forEach(function (it) { if (it.el && it.el.parentNode) it.el.parentNode.removeChild(it.el); });
    items = imgs.map(function (src) { return { id: ++seq, url: src, thumb: src, status: "done", pct: 100 }; });
    items.forEach(addTile);
    render();
  }

  function addFiles(list) {
    var files = [].slice.call(list || []).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|bmp)$/i.test(f.name); });
    if (!files.length) return;
    touched = true;
    files.slice(0, Math.max(0, MAX - items.length)).forEach(function (f) {
      var it = { id: ++seq, file: f, name: f.name || "image.jpg", thumb: URL.createObjectURL(f), status: "wait", pct: 0 };
      items.push(it);
      addTile(it);
    });
    render();
    pump();
  }

  function addTile(it) {
    var el = document.createElement("div");
    el.className = "zh-tile";
    el.innerHTML = '<img alt=""><div class="zh-mask"></div><div class="zh-bar"><i></i></div><em class="zh-del">×</em>';
    el.querySelector("img").src = it.thumb;
    el.querySelector(".zh-del").addEventListener("click", function (e) {
      e.stopPropagation();
      remove(it);
    });
    el.addEventListener("click", function () {
      if (it.status === "fail") {
        it.status = "wait";
        pump();
        render();
      }
    });
    it.el = el;
    ui.grid.insertBefore(el, ui.add);
    paint(it);
  }

  function remove(it) {
    if (submitting) return;
    touched = true;
    it.gone = true;
    if (it.xhr) try { it.xhr.abort(); } catch (e) {}
    if (it.el && it.el.parentNode) it.el.parentNode.removeChild(it.el);
    items = items.filter(function (x) { return x !== it; });
    render();
    pump();
  }

  // 一张图的样子：传完什么都不盖；等着 / 上传中盖一层写百分比，底下一条进度；失败写「重试」
  function paint(it) {
    if (!it.el) return;
    var mask = it.el.querySelector(".zh-mask");
    var bar = it.el.querySelector(".zh-bar");
    mask.style.display = it.status === "done" ? "none" : "flex";
    bar.style.display = it.status === "up" || it.status === "wait" ? "block" : "none";
    mask.textContent = it.status === "fail" ? "重试" : it.status === "wait" ? "等待" : it.pct + "%";
    bar.firstChild.style.width = (it.status === "up" ? it.pct : 0) + "%";
  }

  function render() {
    if (!root) return;
    var up = 0, done = 0, fail = 0;
    items.forEach(function (it) {
      if (it.status === "done") done++;
      else if (it.status === "fail") fail++;
      else up++;
    });
    ui.add.style.display = items.length >= MAX || submitting ? "none" : "";
    ui.count.textContent = items.length ? items.length + " 张" + (items.length >= MAX ? "（最多 " + MAX + " 张）" : "") : "点 + 从相册选，可以多选";
    var hasText = /\S/.test(ui.text.value);
    var label = vm && vm.isSave ? "保存" : "提交";
    if (submitting) {
      ui.btn.disabled = true;
      ui.btn.innerHTML = '<span class="zh-spin"></span>' + label + "中";
    } else if (up) {
      ui.btn.disabled = true;
      ui.btn.innerHTML = '<span class="zh-spin"></span>上传中 ' + done + "/" + items.length;
    } else if (fail) {
      ui.btn.disabled = true;
      ui.btn.textContent = "有 " + fail + " 张没传上，点图片重试";
    } else {
      ui.btn.disabled = !(hasText || done);
      ui.btn.textContent = label;
    }
  }

  // 同时传两张
  function pump() {
    var active = items.filter(function (it) { return it.status === "up"; }).length;
    items.forEach(function (it) {
      if (active < 2 && it.status === "wait") {
        active++;
        upload(it);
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

  function upload(it) {
    it.status = "up";
    it.pct = 0;
    paint(it);
    render();
    prepare(it).then(function (blob) {
      if (it.gone || !vm) return;
      var fd = new FormData();
      fd.append("file", blob, it.name);
      var x = new XMLHttpRequest();
      it.xhr = x;
      x.upload.onprogress = function (e) {
        if (!e.lengthComputable) return;
        it.pct = Math.min(99, Math.floor((e.loaded / e.total) * 100));
        paint(it);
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
        finish(it);
      };
      x.onerror = x.ontimeout = function () {
        it.status = "fail";
        finish(it);
      };
      x.open("POST", vm.$publicSingleFile());
      var t = token();
      if (t) x.setRequestHeader("Authorization", t);
      x.timeout = 180000;
      x.send(fd);
    });
  }

  function finish(it) {
    it.xhr = null;
    if (it.gone) return;
    paint(it);
    render();
    pump();
  }

  // 文字一行一个 <div>（跟编辑器里回车一样），图片一张一个 <div><img></div>
  function buildHtml() {
    var out = [];
    var text = ui.text.value.replace(/\s+$/, "");
    if (/\S/.test(text)) text.split("\n").forEach(function (l) { out.push("<div>" + (esc(l) || "<br>") + "</div>"); });
    items.forEach(function (it) {
      if (it.status === "done" && it.url) out.push('<div><img src="' + esc(it.url) + '" style="max-width:100%"></div>');
    });
    return out.join("");
  }

  function submit() {
    if (!vm || submitting || ui.btn.disabled) return;
    submitting = true;
    render();
    vm.content = buildHtml();
    vm.$nextTick(function () {
      try {
        vm.saveEditor(); // 学校自己的提交：成功会提示并返回上一页（我们的页面跟着撤掉）
      } catch (e) {
        submitting = false;
        render();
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
          render();
        }, 800);
      })();
    });
  }

  window.__ZHGC_HOMEWORK__ = { tick: tick };
  window.addEventListener("hashchange", tick);
  setInterval(tick, 400);
  tick();
})();
