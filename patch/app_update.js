// 一键更新：「我的 → 关于」页的版本那一行显示补丁版本；点「检查更新」从自己的服务器拉新 APK，交给系统安装。
//
// apply.py 只在打包时设置了 UPDATE_URL 时，才把这个文件插到 App 的 app-service.js 最前面，
// 并把下面 BASE / BUILD / VER 三个值换成打包时的真实值。
// 服务器（server/ 里的更新容器）上有两个版本：latest.json 是正式版（main 分支），test/latest.json 是测试版
// （test 分支），装比手机上新的、最新的那个。新旧先比版本号（VERSION），一样的话正式版比测试版新，
// 再一样比打包时间：测试版改了几次、忘了改版本号，手机都照样能更新。
//
// 不弹窗：检查、下载进度、出错都只写在版本那一行里。最后系统会弹出「要更新此应用吗」，点安装。
// 安全：安卓只接受同一个签名文件签的 APK 覆盖安装，服务器上的文件被换掉也装不上去。
var __YHKJ_UPD__ = (function () {
  var BASE = "@@UPDATE_URL@@";
  var BUILD = Number("@@PATCH_BUILD@@");
  var SEMVER = "@@PATCH_SEMVER@@";
  var PRE = "@@PATCH_PRE@@" === "1";
  var VER = "@@PATCH_VER@@";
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
  var MINE = key(SEMVER, PRE, BUILD);

  // 关于页的 versionName 会显示成 "版本：V" + versionName
  function show(t) {
    st.text = t || "";
    if (st.vm) st.vm.versionName = st.base + " · 补丁 " + VER + (st.text ? " · " + st.text : "");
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

  // 正式版、测试版都问一下，取编号大的
  function fetchLatest(cb) {
    var got = [];
    var reached = false;
    var left = 2;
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
    fetchJson("latest.json", done);
    fetchJson("test/latest.json", done);
  }

  // 下载过的安装包删掉（一个 37MB）：要么已经装上了，要么没装（再点检查更新会重新下）
  function cleanup() {
    if (st.busy) return;
    try {
      plus.io.resolveLocalFileSystemURL(DIR, function (dir) {
        dir.createReader().readEntries(function (list) {
          for (var i = 0; i < list.length; i++) {
            if (/^zhgc-kebiao-\d+(\(\d+\))?\.apk$/.test(String(list[i].name))) list[i].remove();
          }
        });
      });
    } catch (e) {}
  }

  // install=false：只看看有没有新版；install=true：有新版就下载安装
  function check(install) {
    if (st.busy) return;
    st.busy = true;
    if (install) show("检查中…");
    fetchLatest(function (err, d) {
      st.busy = false;
      if (err) return show(install ? err : "");
      if (!newer(keyOf(d), MINE)) return show(install ? "已是最新" : "");
      if (!install) return show("有新版 " + (d.version || ""));
      download(d);
    });
  }

  function download(d) {
    st.busy = true;
    show("下载中 0%");
    var task = plus.downloader.createDownload(fileUrl(d.apk), { filename: DIR, timeout: 30, retry: 1 }, function (dl, status) {
      if (status !== 200) {
        st.busy = false;
        return show("下载失败，再点一次");
      }
      if (d.size && dl.downloadedSize && Number(dl.downloadedSize) !== Number(d.size)) {
        st.busy = false;
        return show("下载不完整，再点一次");
      }
      show("下载完成，请点安装");
      plus.runtime.install(dl.filename, { force: false }, function () {
        st.busy = false;
        show("正在安装");
      }, function (e) {
        st.busy = false;
        show("安装失败：" + ((e && e.message) || "未知原因"));
      });
    });
    task.addEventListener("statechanged", function (t) {
      if (t.state === 3 && t.totalSize > 0) show("下载中 " + Math.floor((t.downloadedSize / t.totalSize) * 100) + "%");
    });
    task.start();
  }

  return {
    // 关于页打开时：显示补丁版本，后台看一眼有没有新版
    mount: function (vm) {
      st.vm = vm;
      st.base = vm.versionName || "";
      show(st.text);
      cleanup();
      check(false);
    },
    // 点「检查更新」
    click: function (vm) {
      if (vm && vm !== st.vm) {
        st.vm = vm;
        if (!st.base) st.base = vm.versionName || "";
      }
      check(true);
    }
  };
})();
