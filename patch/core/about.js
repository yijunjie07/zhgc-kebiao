// 「我的 → 关于」页：版本那一行显示补丁版本；点「检查更新」从自己的服务器拉新 APK，交给系统安装；
// 「补丁设置 ›」进我们自己的设置页（settingsPage）：「补丁功能」一键打开 / 关闭所有功能补丁，「接收测试版」。
// 补丁版本、检查更新、设置页本身不归「补丁功能」管，关了照样能更新、能再打开。
//
// apply.py 只在打包时设置了 UPDATE_URL 时，才把这个文件原样插到 App 的 app-service.js 最前面；
// 每次打包会变的东西（更新地址、版本号、打包编号）另外写在 www/zhgc-patch.json，这里运行时去读。
// 这样 app-service.js（压缩后快 1 MB）平时不变，增量补丁才小。
// 服务器（server/ 里的更新容器）上有两个版本：latest.json 是正式版（main 分支），test/latest.json 是测试版
// （test 分支）。设置里「接收测试版」打开才看测试版（默认关）；装比手机上新的、最新的那个。新旧先比版本号（VERSION），一样的话正式版比测试版新，
// 再一样比打包时间：测试版改了几次、忘了改版本号，手机都照样能更新。
//
// 点「检查更新」发现新版时弹一个确认框，点「更新」才下载；检查、下载进度、出错都只写在版本那一行里。
// 最后系统会弹出「要更新此应用吗」，点安装。
// 安全：安卓只接受同一个签名文件签的 APK 覆盖安装，服务器上的文件被换掉也装不上去。
var __YHKJ_UPD__ = (function () {
  var INFO_FILE = "_www/zhgc-patch.json";
  // 从 zhgc-patch.json 读：更新地址、打包编号、版本号、是不是测试版、显示用的版本
  var BASE = "";
  var BUILD = 0;
  var SEMVER = "";
  var PRE = false;
  var VER = "";
  // 下载到 App 自己的目录（App 自带的升级也用这里）
  var DIR = "_doc/update/";
  var st = { vm: null, base: "", text: "", busy: false };

  // 新旧比较用的键：[主, 次, 修订, 正式版=1/测试版=0, 打包编号]
  function key(semver, pre, build) {
    var p = String(semver || "0.0.0").split(".");
    return [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0, pre ? 0 : 1, Number(build) || 0];
  }
  function keyOf(d) { return key(d.semver, d.prerelease, d.build); }
  function newer(a, b) {
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  }
  var MINE = null;

  // 读 zhgc-patch.json（很快）；读不到的话一键更新就不能用
  var info = 0; // 0 没读，1 在读，2 读好了，3 读不到
  var infoWait = [];
  function loadInfo(cb) {
    if (info >= 2) return cb();
    infoWait.push(cb);
    if (info === 1) return;
    info = 1;
    function done(d) {
      if (d && d.url && d.build && d.semver) {
        BASE = String(d.url);
        BUILD = Number(d.build);
        SEMVER = String(d.semver);
        PRE = !!d.pre;
        VER = String(d.ver || "v" + d.semver);
        MINE = key(SEMVER, PRE, BUILD);
        info = 2;
      } else {
        info = 3;
      }
      var w = infoWait;
      infoWait = [];
      for (var i = 0; i < w.length; i++) w[i]();
    }
    try {
      plus.io.resolveLocalFileSystemURL(INFO_FILE, function (entry) {
        entry.file(function (file) {
          var r = new plus.io.FileReader();
          r.onloadend = function (e) {
            var d = null;
            try { d = JSON.parse(e.target.result); } catch (x) {}
            done(d);
          };
          r.onerror = function () { done(null); };
          r.readAsText(file, "utf-8");
        }, function () { done(null); });
      }, function () { done(null); });
    } catch (e) {
      done(null);
    }
  }

  // 关于页的 versionName 会显示成 "版本：V" + versionName
  function show(t) {
    st.text = t || "";
    if (!st.vm) return;
    if (info === 3) st.vm.versionName = st.base + " · 读不到补丁版本";
    else if (info === 2) st.vm.versionName = st.base + " · 补丁 " + VER + (st.text ? " · " + st.text : "");
  }

  function fileUrl(name) {
    return /^https?:\/\//i.test(name) ? name : BASE + name;
  }

  // cb(版本信息或 null, 是否连上了服务器)
  function fetchJson(path, cb) {
    uni.request({
      url: BASE + path + "?t=" + Date.now(),
      method: "GET",
      timeout: 10000,
      success: function (r) {
        var d = r.data;
        if (typeof d === "string") {
          try { d = JSON.parse(d); } catch (e) { d = null; }
        }
        cb(r.statusCode === 200 && d && d.build && d.apk ? d : null, true);
      },
      fail: function () { cb(null, false); }
    });
  }

  // 正式版（接收测试版的话还有测试版）都问一下，取最新的
  function fetchLatest(cb) {
    var got = [];
    var reached = false;
    var paths = betaOn() ? ["latest.json", "test/latest.json"] : ["latest.json"];
    var left = paths.length;
    function done(d, ok) {
      if (d) got.push(d);
      if (ok) reached = true;
      if (--left) return;
      var best = null;
      for (var i = 0; i < got.length; i++) {
        if (!best || newer(keyOf(got[i]), keyOf(best))) best = got[i];
      }
      if (best) cb(null, best);
      else cb(reached ? "服务器上没有更新信息" : "连不上更新服务器");
    }
    for (var i = 0; i < paths.length; i++) fetchJson(paths[i], done);
  }

  // 下载过的安装包、补丁删掉（安装包一个 37MB；zhgc-kebiao-* 是仓库改名前的名字）：要么已经装上了，要么没装（再点检查更新会重新下）
  function cleanup() {
    if (st.busy) return;
    try {
      plus.io.resolveLocalFileSystemURL(DIR, function (dir) {
        dir.createReader().readEntries(function (list) {
          for (var i = 0; i < list.length; i++) {
            if (/^zhgc-(patch|kebiao)-\d+(\(\d+\))?\.apk$|^[0-9a-f]{16}-\d+(\(\d+\))?\.zdelta$/.test(String(list[i].name))) list[i].remove();
          }
        });
      });
    } catch (e) {}
  }

  // ---- 补丁开关 ----
  // 存在安卓的 SharedPreferences（Java 类 com.zhgc.patch.ZhgcSwitch，patch/core/java/），默认打开。
  // 注入器 ZhgcInjector 和功能补丁（比如课表的 app_week.js）都看它：关了就不注入网页、不向校历要周次。下次打开网页生效。
  var Sw = null;
  function sw() {
    if (Sw === null) {
      try { Sw = plus.android.importClass("com.zhgc.patch.ZhgcSwitch") || false; } catch (e) { Sw = false; }
    }
    return Sw || null;
  }
  function patchOn() {
    var S = sw();
    try { return S ? !!S.enabled(plus.android.runtimeMainActivity()) : true; } catch (e) { return true; }
  }
  function setPatch(on) {
    var S = sw();
    try { return S ? !!S.set(plus.android.runtimeMainActivity(), !!on) : false; } catch (e) { return false; }
  }
  // 网页调试（ZhgcSwitch.devtools）：旧的包没有这个方法就当没有这个开关
  function hasDev() {
    var S = sw();
    return !!(S && S.devtools && S.setDevtools);
  }
  function devOn() {
    var S = sw();
    try { return hasDev() && !!S.devtools(plus.android.runtimeMainActivity()); } catch (e) { return false; }
  }
  function setDev(on) {
    var S = sw();
    try { return hasDev() && !!S.setDevtools(plus.android.runtimeMainActivity(), !!on); } catch (e) { return false; }
  }
  // 连点版本号 7 次以后一直显示「网页调试」那一行
  var DEV_SHOWN_KEY = "zhgc_patch_dev_shown";
  function devShown() {
    try { return uni.getStorageSync(DEV_SHOWN_KEY) === true; } catch (e) { return false; }
  }

  // 接收测试版：只有这里（检查更新）用，存在 App 自己的存储里，默认关
  var BETA_KEY = "zhgc_patch_beta";
  function betaOn() {
    try { return uni.getStorageSync(BETA_KEY) === true; } catch (e) { return false; }
  }
  function setBeta(on) {
    try { uni.setStorageSync(BETA_KEY, !!on); return true; } catch (e) { return false; }
  }

  // ---- 补丁设置页（packagesMy/my/zhgcSettings/zhgcSettings，apply.py 注册路由、__definePage） ----
  // 两行：「补丁功能：[开关]」「接收测试版：[开关]」，样式在 patch/core/settings.css。不弹窗、不写提示；没存上就拨回去。
  // 最下面一行小字是补丁版本号，连点 7 次（每下间隔不超过 1.5 秒）多出一行「网页调试：[开关]」（开发者用，见 ZhgcSwitch）
  function settingsPage() {
    return {
      __name: "zhgcSettings",
      setup: function () {
        var V = Vue;
        var dev = devOn();
        var s = V.reactive({ on: patchOn(), beta: betaOn(), dev: dev, shown: hasDev() && (dev || devShown()), ver: VER });
        var taps = 0, last = 0;
        loadInfo(function () { s.ver = VER; });
        function tapVer() {
          var now = Date.now();
          taps = now - last <= 1500 ? taps + 1 : 1;
          last = now;
          if (taps >= 7 && !s.shown && hasDev()) {
            s.shown = true;
            try { uni.setStorageSync(DEV_SHOWN_KEY, true); } catch (e) {}
          }
        }
        function change(key, save) {
          return function (x) {
            var on = !!(x && x.detail && x.detail.value);
            s[key] = on;
            if (!save(on)) setTimeout(function () { s[key] = !on; }, 0);
          };
        }
        function row(label, key, save) {
          return V.createElementVNode("view", { class: "zhgc-row" }, [
            V.createElementVNode("view", { class: "zhgc-label" }, label),
            V.createElementVNode("switch", { class: "zhgc-switch", checked: s[key], onChange: change(key, save) })
          ]);
        }
        return function () {
          return V.createElementVNode("view", { class: "zhgc-page" }, [
            V.createElementVNode("view", { class: "zhgc-card" }, [
              row("补丁功能：", "on", setPatch),
              row("接收测试版：", "beta", setBeta)
            ].concat(s.shown ? [row("网页调试：", "dev", setDev)] : [])),
            V.createElementVNode("view", { class: "zhgc-ver", onClick: tapVer }, "补丁 " + (s.ver || ""))
          ]);
        };
      }
    };
  }

  // ---- 增量更新 ----
  // 服务器给每个新版准备了从最近几个旧版到它的补丁（latest.json 的 patches：旧版 APK 的 SHA-256 → 补丁文件）。
  // 手机算出自己装的 APK 的 SHA-256，有对应的补丁就只下补丁，用 Java 类 com.zhgc.patch.ZhgcDelta（patch/core/java/）
  // 在后台用「已装的 APK + 补丁」还原出新版，核对 SHA-256 后安装。哪一步不行都改为下载完整安装包。
  var Delta = null;
  function delta() {
    if (Delta === null) {
      try { Delta = plus.android.importClass("com.zhgc.patch.ZhgcDelta") || false; } catch (e) { Delta = false; }
    }
    return Delta || null;
  }
  function selfApk() {
    try { return String(plus.android.invoke(plus.android.runtimeMainActivity(), "getPackageCodePath") || ""); } catch (e) { return ""; }
  }
  // 打开关于页就在后台算自己的指纹（不到一秒），点检查更新时一般已经算好
  function startHash() {
    var D = delta();
    var apk = D && selfApk();
    if (apk) {
      try { D.hashAsync(apk); } catch (e) {}
    }
  }
  function selfSha() {
    var D = delta();
    try { return D ? String(D.selfSha() || "") : ""; } catch (e) { return ""; }
  }
  // 指纹还没算好就最多等 5 秒
  function withSha(cb) {
    if (!delta() || selfSha() || !selfApk()) return cb();
    var n = 0;
    (function wait() {
      if (selfSha() || ++n > 25) return cb();
      setTimeout(wait, 200);
    })();
  }
  function patchFor(d) {
    var sha = selfSha();
    var p = sha && d.sha256 && d.patches && d.patches[sha];
    return p && p.file ? p : null;
  }
  function sizeText(d) {
    var p = patchFor(d);
    var n = Number(p ? p.size : d.size) || 0;
    if (!n) return "";
    return "（" + (n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB") + "）";
  }

  // install=false：只看看有没有新版；install=true：有新版就问一下，点了「更新」才下载安装
  function check(install) {
    if (st.busy) return;
    st.busy = true;
    if (install) show("检查中…");
    fetchLatest(function (err, d) {
      if (err) {
        st.busy = false;
        return show(install ? err : "");
      }
      if (!newer(keyOf(d), MINE)) {
        st.busy = false;
        return show(install ? "已是最新" : "");
      }
      withSha(function () {
        st.busy = false;
        show("有新版 " + verText(d) + sizeText(d));
        if (install) ask(d);
      });
    });
  }

  // 「v1.4.0 正式版」「v1.4.0 测试版」：两个版本的版本号可能一样，都写出来是哪个
  function verText(d) {
    if (!d.semver) return String(d.version || "");
    return "v" + d.semver + (d.prerelease ? " 测试版" : " 正式版");
  }

  function ask(d) {
    uni.showModal({
      title: "发现新版本",
      content: verText(d) + sizeText(d) + "，现在更新吗？",
      confirmText: "更新",
      cancelText: "取消",
      success: function (r) {
        if (r && r.confirm && !st.busy) download(d);
      }
    });
  }

  function download(d) {
    var p = patchFor(d);
    if (p) downloadPatch(d, p);
    else downloadFull(d);
  }

  function downloadFull(d) {
    st.busy = true;
    show("下载中 0%");
    fetchFile(fileUrl(d.apk), d.size, function (file, why) {
      if (!file) {
        st.busy = false;
        return show(why);
      }
      installApk(file);
    });
  }

  function downloadPatch(d, p) {
    st.busy = true;
    show("下载中 0%");
    fetchFile(fileUrl(p.file), p.size, function (file) {
      if (!file) return downloadFull(d);
      show("还原中…");
      var D = delta();
      var out = DIR + "zhgc-patch-" + d.build + ".apk";
      var started = false;
      try {
        started = !!D.applyAsync(selfApk(), plus.io.convertLocalFileSystemURL(file), plus.io.convertLocalFileSystemURL(out));
      } catch (e) {}
      if (!started) return downloadFull(d);
      var n = 0;
      (function poll() {
        var s;
        try { s = String(D.status()); } catch (e) { s = "error"; }
        if (s === "running" && ++n < 900) return setTimeout(poll, 200);
        if (s === "ok") return installApk(out);
        downloadFull(d);
      })();
    });
  }

  // 下载到 _doc/update/，核对大小；cb(文件, 出错时的提示)
  function fetchFile(url, size, cb) {
    var task = plus.downloader.createDownload(url, { filename: DIR, timeout: 30, retry: 1 }, function (dl, status) {
      if (status !== 200) return cb(null, "下载失败，再点一次");
      if (size && dl.downloadedSize && Number(dl.downloadedSize) !== Number(size)) return cb(null, "下载不完整，再点一次");
      cb(dl.filename);
    });
    task.addEventListener("statechanged", function (t) {
      if (t.state === 3 && t.totalSize > 0) show("下载中 " + Math.floor((t.downloadedSize / t.totalSize) * 100) + "%");
    });
    task.start();
  }

  function installApk(file) {
    show("下载完成，请点安装");
    plus.runtime.install(file, { force: false }, function () {
      st.busy = false;
      show("正在安装");
    }, function (e) {
      st.busy = false;
      show("安装失败：" + ((e && e.message) || "未知原因"));
    });
  }

  return {
    // 关于页打开时：显示补丁版本，后台看一眼有没有新版
    mount: function (vm) {
      st.vm = vm;
      st.base = vm.versionName || "";
      loadInfo(function () {
        show(st.text);
        if (info !== 2) return;
        cleanup();
        startHash();
        check(false);
      });
    },
    // 补丁设置页的组件（apply.py 插的 __definePage 调它）
    settingsPage: settingsPage,
    // 点「检查更新」
    click: function (vm) {
      if (vm && vm !== st.vm) {
        st.vm = vm;
        if (!st.base) st.base = vm.versionName || "";
      }
      loadInfo(function () {
        if (info !== 2) return show("");
        startHash();
        check(true);
      });
    }
  };
})();
