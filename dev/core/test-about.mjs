// 测 patch/core/about.js（「我的 → 关于」页：补丁版本、检查更新、增量更新、补丁开关），用假的 uni / plus 跑。
// 用法：node dev/core/test-about.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = "http://203.0.113.10:8090/abc-def/";
const BUILD = 20261204103000; // 手机上装的这个包的打包编号
const SRC = fs.readFileSync(path.join(ROOT, "patch/core/about.js"), "utf8");

// mine: 手机上装的包 {semver, pre}；server: latest.json / test/latest.json 的返回（函数可以按地址分开）
// dl: 下载结果 {status, size, hold: 不回调（还在下载）}，写成函数可以按地址分开；install: "ok" | "fail"
// delta: 增量更新用的 Java 类 {sha: 已装 APK 的指纹, statuses: 还原时 status() 依次返回的值, missing: 拿不到这个类}
// sw: 补丁开关 {on: 现在开没开, failSet: 存不上, dev: 网页调试开没开, noDev: 旧的包，没有网页调试}；beta: 设置里「接收测试版」开没开（下面大部分情况都开着）
// answer: 「发现新版本」确认框点哪个："confirm"（更新，默认）| "cancel"
function setup({ server, mine = {}, dl = { status: 200 }, install = "ok", files = [], delta = null, sw = null, beta = true, answer = "confirm" }) {
  const semver = mine.semver || "1.0.0";
  // 跟 patch/apply.py 写的 www/zhgc-patch.json 一样（mine.noInfo：读不到这个文件）
  const infoJson = JSON.stringify({ url: BASE, build: BUILD, semver, pre: !!mine.pre, ver: "v" + semver + (mine.pre ? " 测试版" : "") });
  const src = SRC;
  const log = { requests: [], downloads: [], installs: [], removed: [], shown: [], hashed: [], applied: [], sets: [], modals: [], devSets: [] };
  let swOn = sw ? sw.on !== false : true;
  let devOn = !!(sw && sw.dev);
  const Switch = {
    enabled: () => swOn,
    set: (ctx, on) => { log.sets.push(on); if (sw.failSet) return false; swOn = on; return true; },
  };
  if (!(sw && sw.noDev)) {
    Switch.devtools = () => devOn;
    Switch.setDevtools = (ctx, on) => { log.devSets.push(on); devOn = on; return true; };
  }
  const statuses = delta && delta.statuses ? delta.statuses.slice() : ["ok"];
  let hashedSha = "";
  const Delta = {
    hashAsync(p) { log.hashed.push(p); hashedSha = delta.sha || ""; },
    selfSha() { return hashedSha; },
    applyAsync(oldApk, patch, out) { log.applied.push([oldApk, patch, out]); return true; },
    status() { return statuses.length > 1 ? statuses.shift() : statuses[0]; },
  };
  const storage = { zhgc_patch_beta: beta };
  const ctx = {
    Date, Math, String, Number, JSON, RegExp,
    setTimeout: (fn) => fn(),
    // 假的 Vue：设置页的组件用它画
    Vue: { reactive: (o) => o, createElementVNode: (tag, props, children) => ({ tag, props: props || {}, children }) },
    uni: {
      getStorageSync: (k) => storage[k],
      setStorageSync: (k, v) => { storage[k] = v; },
      showModal(o) {
        log.modals.push(o);
        o.success({ confirm: answer === "confirm", cancel: answer === "cancel" });
      },
      request(o) {
        log.requests.push(o.url);
        const r = typeof server === "function" ? server(o.url) : server;
        if (r.fail) o.fail({ errMsg: "request:fail" });
        else o.success(r);
      },
    },
    plus: {
      downloader: {
        createDownload(url, opts, cb) {
          const listeners = [];
          return {
            addEventListener: (ev, fn) => listeners.push(fn),
            start() {
              log.downloads.push({ url, opts });
              const r = typeof dl === "function" ? dl(url) : dl;
              const total = r.size || 1000;
              listeners.forEach((fn) => fn({ state: 3, totalSize: total, downloadedSize: total / 2 }, 200));
              if (r.hold) return;
              cb({ filename: opts.filename + url.split("/").pop(), downloadedSize: total, totalSize: total }, r.status);
            },
          };
        },
      },
      runtime: {
        install(file, opts, ok, fail) {
          log.installs.push(file);
          if (install === "ok") ok();
          else fail({ message: "签名不一致" });
        },
      },
      android: delta || sw ? {
        importClass(name) {
          if (name === "com.zhgc.patch.ZhgcSwitch" && sw) return Switch;
          if (name === "com.zhgc.patch.ZhgcDelta" && delta && !delta.missing) return Delta;
          throw new Error("class not found");
        },
        runtimeMainActivity: () => ({}),
        invoke: (obj, m) => (m === "getPackageCodePath" ? "/data/app/com.yhkj.gcxy/base.apk" : null),
      } : undefined,
      io: {
        convertLocalFileSystemURL: (p) => "/sdcard/app/" + p,
        FileReader: function () {
          this.readAsText = () => this.onloadend({ target: { result: infoJson } });
        },
        resolveLocalFileSystemURL(dir, cb, fail) {
          if (dir === "_www/zhgc-patch.json") {
            if (mine.noInfo) return fail({ message: "not found" });
            return cb({ file: (ok) => ok({}) });
          }
          cb({ createReader: () => ({ readEntries: (fn) => fn(files.map((name) => ({ name, remove: () => log.removed.push(name) }))) }) });
        },
      },
    },
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const upd = ctx.__YHKJ_UPD__;
  // 关于页的响应式对象：记下每次显示的文字
  const page = () => {
    const o = { _v: "7.09.0202" };
    Object.defineProperty(o, "versionName", { get: () => o._v, set: (v) => { o._v = v; log.shown.push(v); } });
    return o;
  };
  return { upd, log, page, storage };
}

// 把设置页画出来：返回 { 文字: switch 节点 }，以及重新画的函数
function renderSettings(upd) {
  const comp = upd.settingsPage();
  const render = comp.setup();
  const draw = () => {
    const rows = {};
    (function walk(n) {
      if (!n || typeof n !== "object") return;
      if (n.props && n.props.class === "zhgc-row") rows[n.children[0].children] = n.children[1];
      if (n.props && n.props.class === "zhgc-ver") draw.ver = n;
      (Array.isArray(n.children) ? n.children : []).forEach(walk);
    })(render());
    return rows;
  };
  return draw;
}
// 连点设置页最下面的版本号 n 次，每下间隔 gap 毫秒（假的时钟，一直往前走）
let fakeNow = Date.now();
function tapVer(draw, n, gap = 100) {
  const real = Date.now;
  for (let k = 0; k < n; k++) {
    fakeNow += gap;
    Date.now = () => fakeNow;
    try { draw(); draw.ver.props.onClick(); } finally { Date.now = real; }
  }
}

// 服务器上的版本信息
const rel = (semver, build, extra = {}) => ({ statusCode: 200, data: { semver, prerelease: false, build, version: "v" + semver, apk: `zhgc-patch-${build}.apk`, size: 1000, ...extra } });
const pre = (semver, build, extra = {}) => ({ statusCode: 200, data: { semver, prerelease: true, build, version: `v${semver} 测试版`, apk: `test/zhgc-patch-${build}.apk`, size: 1000, ...extra } });
const NOTFOUND = { statusCode: 404, data: "not found" };
const both = (stable, test) => (u) => (u.includes("/test/") ? test : stable);
const ME = "7.09.0202 · 补丁 v1.0.0";

let failed = 0;
function check(name, cond, info) {
  if (cond) console.log("✓ " + name);
  else { failed++; console.log("✗ " + name + (info ? "\n    " + JSON.stringify(info) : "")); }
}

{
  const { upd, log, page } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND) });
  const o = page();
  upd.mount(o);
  check("打开关于页：显示补丁版本号，已是最新时不多写", o.versionName === ME, o.versionName);
  check("正式版、测试版都问（带时间戳防缓存）", /^http:\/\/203\.0\.113\.10:8090\/abc-def\/latest\.json\?t=\d+$/.test(log.requests[0]) && /\/abc-def\/test\/latest\.json\?t=\d+$/.test(log.requests[1]), log.requests);
  upd.click(o);
  check("点检查更新：已是最新（不弹确认框）", o.versionName === ME + " · 已是最新" && log.downloads.length === 0 && log.modals.length === 0, o.versionName);
}
{
  const { upd, log, page } = setup({ server: both(rel("1.1.0", BUILD + 100), NOTFOUND), dl: { status: 200, size: 1000 } });
  const o = page();
  upd.mount(o);
  check("打开关于页：有新版只提示（写正式版、带下载大小），不下载、不弹框", o.versionName === ME + " · 有新版 v1.1.0 正式版（1 KB）" && log.downloads.length === 0 && log.modals.length === 0, o.versionName);
  upd.click(o);
  const m = log.modals[0] || {};
  check("点检查更新：先弹确认框「发现新版本」，写版本号、正式版、大小", log.modals.length === 1 && m.title === "发现新版本" && m.content === "v1.1.0 正式版（1 KB），现在更新吗？" && m.confirmText === "更新" && m.cancelText === "取消", m);
  check("点了「更新」：下载服务器上的 APK", log.downloads[0] && log.downloads[0].url === BASE + `zhgc-patch-${BUILD + 100}.apk` && log.downloads[0].opts.filename === "_doc/update/", log.downloads);
  check("下载进度写在版本行里", log.shown.some((t) => t.endsWith("· 下载中 50%")), log.shown);
  check("下载完交给系统安装", log.installs[0] === `_doc/update/zhgc-patch-${BUILD + 100}.apk`, log.installs);
  check("最后显示正在安装", o.versionName.endsWith("· 正在安装"), o.versionName);
}

{
  const { upd, log, page } = setup({ server: both(pre("1.1.0", BUILD + 100), NOTFOUND), answer: "cancel" });
  const o = page();
  upd.mount(o);
  upd.click(o);
  check("确认框写「测试版」", (log.modals[0] || {}).content === "v1.1.0 测试版（1 KB），现在更新吗？", log.modals[0]);
  check("点了「取消」：不下载，版本行还写着有新版", log.downloads.length === 0 && log.installs.length === 0 && o.versionName === ME + " · 有新版 v1.1.0 测试版（1 KB）", o.versionName);
  upd.click(o);
  check("取消以后再点检查更新：再问一次", log.modals.length === 2, log.modals.length);
}
{
  const { upd, log, page } = setup({ server: { fail: true } });
  const o = page();
  upd.mount(o);
  upd.click(o);
  check("连不上服务器：不弹确认框", log.modals.length === 0);
}

// ---- 版本号怎么比 ----
const cases = [
  ["版本号更大、打包时间更早：也更新（先比版本号）", {}, both(rel("1.1.0", BUILD - 500), NOTFOUND), BUILD - 500],
  ["版本号更小、打包时间更晚：不更新", {}, both(rel("0.9.0", BUILD + 500), NOTFOUND), null],
  ["版本号一样、打包更晚（忘了改版本号）：照样更新", {}, both(rel("1.0.0", BUILD + 5), NOTFOUND), BUILD + 5],
  ["版本号一样的测试版：装着正式版时不更新", {}, both(NOTFOUND, pre("1.0.0", BUILD + 5)), null],
  ["版本号更大的测试版：更新到测试版", {}, both(rel("1.0.0", BUILD), pre("1.1.0", BUILD + 9)), BUILD + 9],
  ["装着测试版、正式版同一个版本号发了：更新到正式版", { pre: true, semver: "1.1.0" }, both(rel("1.1.0", BUILD - 9), NOTFOUND), BUILD - 9],
  ["装着测试版、测试版又改了一次（版本号没变）：更新", { pre: true, semver: "1.1.0" }, both(rel("1.0.0", BUILD - 900), pre("1.1.0", BUILD + 30)), BUILD + 30],
  ["测试版比正式版旧（已经合并发了正式版）：装正式版", {}, both(rel("1.1.0", BUILD + 50), pre("1.1.0", BUILD + 40)), BUILD + 50],
  ["服务器是没有版本号的旧格式：不更新", {}, both({ statusCode: 200, data: { build: BUILD + 5, apk: "zhgc-patch-x.apk" } }, NOTFOUND), null],
];
for (const [name, mine, server, want] of cases) {
  const { upd, log, page } = setup({ server, mine });
  upd.click(page());
  const got = log.downloads[0] ? Number(log.downloads[0].url.match(/zhgc-patch-(\d+)\.apk$/)[1]) : null;
  check(name, got === want, { want, got });
}

{
  const { upd, page } = setup({ server: both(NOTFOUND, pre("1.1.0", BUILD + 9)) });
  const o = page();
  upd.mount(o);
  check("有新的测试版：提示写「测试版」", o.versionName === ME + " · 有新版 v1.1.0 测试版（1 KB）", o.versionName);
}
{
  const { upd, page } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), mine: { pre: true, semver: "1.1.0" } });
  const o = page();
  upd.mount(o);
  check("手机上装的是测试版：版本行写「测试版」", o.versionName === "7.09.0202 · 补丁 v1.1.0 测试版", o.versionName);
}

// ---- 出错 ----
{
  const { upd, page } = setup({ server: { fail: true } });
  const o = page();
  upd.mount(o);
  check("连不上服务器：打开页面时不显示错误", o.versionName === ME, o.versionName);
  upd.click(o);
  check("连不上服务器：点了以后写出来", o.versionName.endsWith("· 连不上更新服务器"), o.versionName);
}
{
  const { upd, page } = setup({ server: NOTFOUND });
  const o = page();
  upd.click(o);
  check("两个都没有：服务器上没有更新信息", o.versionName.endsWith("· 服务器上没有更新信息"), o.versionName);
}
{
  const { upd, log, page } = setup({ server: both({ statusCode: 200, data: JSON.stringify(rel("1.2.0", BUILD + 5).data) }, NOTFOUND) });
  upd.click(page());
  check("latest.json 当成字符串返回也能用", log.downloads.length === 1, log);
}
{
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1, { apk: "https://cdn.example.com/x/zhgc-patch-9.apk" }), NOTFOUND) });
  upd.click(page());
  check("apk 写完整地址时照用", log.downloads[0] && log.downloads[0].url === "https://cdn.example.com/x/zhgc-patch-9.apk", log.downloads);
}
{
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1), NOTFOUND), dl: { status: 404 } });
  const o = page();
  upd.click(o);
  check("下载失败：不安装，提示再点一次", o.versionName.endsWith("· 下载失败，再点一次") && log.installs.length === 0, o.versionName);
  upd.click(o);
  check("下载失败后可以再点", log.downloads.length === 2, log.downloads);
}
{
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1, { size: 1234 }), NOTFOUND), dl: { status: 200, size: 1000 } });
  const o = page();
  upd.click(o);
  check("大小对不上：不安装", o.versionName.endsWith("· 下载不完整，再点一次") && log.installs.length === 0, o.versionName);
}
{
  const { upd, page } = setup({ server: both(rel("1.2.0", BUILD + 1), NOTFOUND), install: "fail" });
  const o = page();
  upd.click(o);
  check("安装失败：写出原因", o.versionName.endsWith("· 安装失败：签名不一致"), o.versionName);
}
{
  const files = [`zhgc-patch-${BUILD - 100}.apk`, `zhgc-patch-${BUILD}(1).apk`, `zhgc-patch-${BUILD + 1}.apk`, `0123456789abcdef-${BUILD + 1}.zdelta`,
    `zhgc-kebiao-${BUILD - 200}.apk`, "other.apk", "__UNI__x.wgt"];
  const { upd, log, page } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), files });
  upd.mount(page());
  check("打开关于页：删掉下载过的安装包和补丁（也删仓库改名前的 zhgc-kebiao-*），别的不动", JSON.stringify(log.removed) === JSON.stringify(files.slice(0, 5)), log.removed);
}
{
  // 下载还没完（hold）时又点一次：不重复下载；中途重新打开关于页，新页面上接着显示进度，也不删正在下的包
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1), NOTFOUND), dl: { status: 200, hold: true }, files: [`zhgc-patch-${BUILD + 1}.apk`] });
  const o = page();
  upd.click(o);
  upd.click(o);
  check("下载中连点两次只下载一次", log.downloads.length === 1, log.downloads.length);
  const o2 = page();
  upd.mount(o2);
  check("下载中重新打开关于页：接着显示进度、不再去检查、不删安装包", o2.versionName === ME + " · 下载中 50%" && log.requests.length === 2 && log.removed.length === 0, { v: o2.versionName, req: log.requests.length, rm: log.removed });
}

// ---- 增量更新 ----
const SHA = "a".repeat(64);
const NEWSHA = "b".repeat(64);
const withPatch = (semver, build, patches, extra = {}) => rel(semver, build, { size: 39068434, sha256: NEWSHA, patches, ...extra });
const P = (b) => ({ [SHA]: { file: `patches/aaaaaaaaaaaaaaaa-${b}.zdelta`, size: 80000 } });
// 下载器按地址给出真实大小：补丁 80000 / 90000，完整包 39068434
const sizes = (u) => ({ status: 200, size: u.endsWith(".zdelta") ? (u.includes("/test/") ? 90000 : 80000) : 39068434 });
{
  const { upd, log, page } = setup({ server: both(withPatch("1.1.0", BUILD + 1, P(BUILD + 1)), NOTFOUND), delta: { sha: SHA, statuses: ["running", "running", "ok"] }, dl: sizes });
  const o = page();
  upd.mount(o);
  check("增量：打开关于页就在后台算自己安装包的指纹", log.hashed[0] === "/data/app/com.yhkj.gcxy/base.apk", log.hashed);
  check("增量：提示的是补丁大小", o.versionName === ME + " · 有新版 v1.1.0 正式版（78 KB）", o.versionName);
  upd.click(o);
  check("增量：只下载补丁", log.downloads.length === 1 && log.downloads[0].url === BASE + `patches/aaaaaaaaaaaaaaaa-${BUILD + 1}.zdelta`, log.downloads.map((d) => d.url));
  check("增量：用已装的 APK + 补丁还原到 _doc/update/", JSON.stringify(log.applied[0]) === JSON.stringify(["/data/app/com.yhkj.gcxy/base.apk", `/sdcard/app/_doc/update/aaaaaaaaaaaaaaaa-${BUILD + 1}.zdelta`, `/sdcard/app/_doc/update/zhgc-patch-${BUILD + 1}.apk`]), log.applied);
  check("增量：还原中显示「还原中…」，好了交给系统安装", log.shown.some((t) => t.endsWith("· 还原中…")) && log.installs[0] === `_doc/update/zhgc-patch-${BUILD + 1}.apk` && o.versionName.endsWith("· 正在安装"), { i: log.installs, v: o.versionName });
}
{
  const { upd, log, page } = setup({ server: both(withPatch("1.1.0", BUILD + 1, P(BUILD + 1)), NOTFOUND), delta: { sha: SHA, statuses: ["running", "error:还原出来的文件对不上"] }, dl: sizes });
  upd.click(page());
  check("增量：还原出错 → 改为下载完整安装包", log.downloads.length === 2 && log.downloads[1].url === BASE + `zhgc-patch-${BUILD + 1}.apk` && log.installs[0] === `_doc/update/zhgc-patch-${BUILD + 1}.apk`, log.downloads.map((d) => d.url));
}
{
  const { upd, log, page } = setup({ server: both(withPatch("1.1.0", BUILD + 1, P(BUILD + 1)), NOTFOUND), delta: { sha: SHA }, dl: (u) => (u.endsWith(".zdelta") ? { status: 404 } : { status: 200, size: 39068434 }) });
  upd.click(page());
  check("增量：补丁下载失败 → 下载完整安装包", log.downloads.length === 2 && log.applied.length === 0 && log.installs.length === 1, log.downloads.map((d) => d.url));
}
{
  const { upd, log, page } = setup({ server: both(withPatch("1.1.0", BUILD + 1, { ["c".repeat(64)]: { file: "patches/cccc-1.zdelta", size: 80000 } }), NOTFOUND), delta: { sha: SHA }, dl: sizes });
  const o = page();
  upd.mount(o);
  check("增量：没有从自己这个版本出发的补丁 → 提示完整大小", o.versionName === ME + " · 有新版 v1.1.0 正式版（37 MB）", o.versionName);
  upd.click(o);
  check("增量：没有对应补丁 → 下载完整安装包", log.downloads.length === 1 && log.downloads[0].url.endsWith(`zhgc-patch-${BUILD + 1}.apk`), log.downloads.map((d) => d.url));
}
{
  const { upd, log, page } = setup({ server: both(withPatch("1.1.0", BUILD + 1, P(BUILD + 1)), NOTFOUND), delta: { sha: SHA, missing: true } });
  upd.click(page());
  check("增量：App 里没有 Java 类（旧的包）→ 下载完整安装包", log.downloads.length === 1 && log.downloads[0].url.endsWith(".apk"), log.downloads.map((d) => d.url));
}
{
  const { upd, log, page } = setup({ server: both(withPatch("1.1.0", BUILD + 1, P(BUILD + 1)), NOTFOUND), delta: { sha: "" } });
  upd.click(page());
  check("增量：算不出自己的指纹 → 下载完整安装包", log.downloads.length === 1 && log.downloads[0].url.endsWith(".apk"), log.downloads.map((d) => d.url));
}
{
  const tp = { [SHA]: { file: `test/patches/aaaaaaaaaaaaaaaa-${BUILD + 9}.zdelta`, size: 90000 } };
  const t = pre("1.2.0", BUILD + 9, { size: 39068434, sha256: NEWSHA, patches: tp });
  const { upd, log, page } = setup({ server: both(rel("1.0.0", BUILD), t), delta: { sha: SHA }, dl: sizes });
  upd.click(page());
  check("增量：测试版的补丁在 test/patches/ 下", log.downloads[0] && log.downloads[0].url === BASE + `test/patches/aaaaaaaaaaaaaaaa-${BUILD + 9}.zdelta` && log.installs[0] === `_doc/update/zhgc-patch-${BUILD + 9}.apk`, log.downloads.map((d) => d.url));
}

{
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1), NOTFOUND), mine: { noInfo: true } });
  const o = page();
  upd.mount(o);
  upd.click(o);
  check("读不到 zhgc-patch.json：版本行写出来，不去检查更新", o.versionName === "7.09.0202 · 读不到补丁版本" && log.requests.length === 0, { v: o.versionName, r: log.requests });
}

// ---- 补丁设置页 ----
{
  const { upd, page } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND) });
  const rows = renderSettings(upd)();
  check("设置页：两行「补丁功能：」「接收测试版：」，都是开关", JSON.stringify(Object.keys(rows)) === JSON.stringify(["补丁功能：", "接收测试版："]) && Object.values(rows).every((n) => n.tag === "switch"), Object.keys(rows));
  check("设置页：旧的包没有开关类 → 补丁功能当成开着", rows["补丁功能："].props.checked === true);
  void page;
}
{
  const { upd, log } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), sw: { on: false }, beta: false });
  const draw = renderSettings(upd);
  let rows = draw();
  check("设置页：读出现在的状态（补丁关着、测试版关着）", rows["补丁功能："].props.checked === false && rows["接收测试版："].props.checked === false);
  rows["补丁功能："].props.onChange({ detail: { value: true } });
  rows = draw();
  check("设置页：打开补丁功能 → 存下来、开关变成开", JSON.stringify(log.sets) === "[true]" && rows["补丁功能："].props.checked === true, log.sets);
  rows["补丁功能："].props.onChange({ detail: { value: false } });
  check("设置页：再关掉", JSON.stringify(log.sets) === "[true,false]" && draw()["补丁功能："].props.checked === false, log.sets);
}
{
  const { upd } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), sw: { on: true, failSet: true } });
  const draw = renderSettings(upd);
  draw()["补丁功能："].props.onChange({ detail: { value: false } });
  check("设置页：没存上 → 开关拨回去", draw()["补丁功能："].props.checked === true);
}
{
  const { upd, log, page, storage } = setup({ server: both(rel("1.0.0", BUILD), pre("1.1.0", BUILD + 9)), beta: false });
  const o = page();
  upd.mount(o);
  check("接收测试版关着：只问正式版，不提示测试版", log.requests.length === 1 && log.requests[0].includes("/latest.json") && o.versionName === ME, { r: log.requests, v: o.versionName });
  const draw = renderSettings(upd);
  draw()["接收测试版："].props.onChange({ detail: { value: true } });
  check("设置页：打开接收测试版 → 存下来", storage.zhgc_patch_beta === true && draw()["接收测试版："].props.checked === true, storage);
  upd.click(o);
  check("打开以后：检查更新也问测试版，装上测试版", log.requests.some((u) => u.includes("/test/latest.json")) && log.downloads[0] && log.downloads[0].url.includes("/test/"), log.requests);
}
// ---- 网页调试（藏着的）----
{
  const { upd, log, storage } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), sw: { on: true } });
  const draw = renderSettings(upd);
  draw();
  check("设置页最下面是补丁版本号", draw.ver && draw.ver.children === "补丁 v1.0.0", draw.ver && draw.ver.children);
  tapVer(draw, 6);
  check("连点 6 次：还没有「网页调试」", !("网页调试：" in draw()));
  tapVer(draw, 6, 2000);
  check("点得太慢（间隔 2 秒）不算", !("网页调试：" in draw()));
  tapVer(draw, 7);
  let rows = draw();
  check("连点 7 次：多出「网页调试：」开关，默认关", JSON.stringify(Object.keys(rows)) === JSON.stringify(["补丁功能：", "接收测试版：", "网页调试："]) && rows["网页调试："].props.checked === false, Object.keys(rows));
  check("记住了，下次进来还显示", storage.zhgc_patch_dev_shown === true, storage);
  rows["网页调试："].props.onChange({ detail: { value: true } });
  check("打开网页调试 → 存下来（ZhgcSwitch.setDevtools）", JSON.stringify(log.devSets) === "[true]" && draw()["网页调试："].props.checked === true, log.devSets);
  const draw2 = renderSettings(upd);
  check("重新进设置页：显示着、开着", draw2()["网页调试："] && draw2()["网页调试："].props.checked === true);
}
{
  const { upd } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), sw: { on: true, dev: true } });
  check("网页调试开着（以前打开过）：不用点就显示", renderSettings(upd)()["网页调试："].props.checked === true);
}
{
  const { upd } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), sw: { on: true, noDev: true } });
  const draw = renderSettings(upd);
  tapVer(draw, 8);
  check("旧的包（开关类没有网页调试）：点多少次都不出现", !("网页调试：" in draw()));
}
{
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1), NOTFOUND), sw: { on: false } });
  const o = page();
  upd.mount(o);
  upd.click(o);
  check("补丁功能关着：照样能检查更新、下载安装", log.downloads.length === 1 && log.installs.length === 1, log.downloads);
}

console.log(failed ? `\n${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
