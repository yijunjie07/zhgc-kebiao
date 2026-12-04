// 测 patch/app_update.js（一键更新：「我的 → 关于」页的版本行 + 检查更新），用假的 uni / plus 跑。
// 用法：node dev/test-app-update.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "http://203.0.113.10:8090/abc-def/";
const BUILD = 20261204103000; // 手机上装的这个包的打包编号
const SRC = fs.readFileSync(path.join(ROOT, "patch/app_update.js"), "utf8");

// mine: 手机上装的包 {semver, pre}；server: latest.json / test/latest.json 的返回（函数可以按地址分开）
// dl: 下载结果 {status, size, hold: 不回调（还在下载）}；install: "ok" | "fail"
function setup({ server, mine = {}, dl = { status: 200 }, install = "ok", files = [] }) {
  const semver = mine.semver || "1.0.0";
  const pre = mine.pre ? "1" : "0";
  // 跟 patch/apply.py 一样替换占位符
  const src = SRC.replace("@@UPDATE_URL@@", BASE).replace("@@PATCH_BUILD@@", String(BUILD))
    .replace("@@PATCH_SEMVER@@", semver).replace("@@PATCH_PRE@@", pre)
    .replace("@@PATCH_VER@@", "v" + semver + (mine.pre ? " 测试版" : ""));
  const log = { requests: [], downloads: [], installs: [], removed: [], shown: [] };
  const ctx = {
    Date, Math, String, Number, JSON, RegExp,
    uni: {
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
              const total = dl.size || 1000;
              listeners.forEach((fn) => fn({ state: 3, totalSize: total, downloadedSize: total / 2 }, 200));
              if (dl.hold) return;
              cb({ filename: opts.filename + url.split("/").pop(), downloadedSize: total, totalSize: total }, dl.status);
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
      io: {
        resolveLocalFileSystemURL(dir, cb) {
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
  return { upd, log, page };
}

// 服务器上的版本信息
const rel = (semver, build, extra = {}) => ({ statusCode: 200, data: { semver, prerelease: false, build, version: "v" + semver, apk: `zhgc-kebiao-${build}.apk`, size: 1000, ...extra } });
const pre = (semver, build, extra = {}) => ({ statusCode: 200, data: { semver, prerelease: true, build, version: `v${semver} 测试版`, apk: `test/zhgc-kebiao-${build}.apk`, size: 1000, ...extra } });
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
  check("点检查更新：已是最新", o.versionName === ME + " · 已是最新" && log.downloads.length === 0, o.versionName);
}
{
  const { upd, log, page } = setup({ server: both(rel("1.1.0", BUILD + 100), NOTFOUND), dl: { status: 200, size: 1000 } });
  const o = page();
  upd.mount(o);
  check("打开关于页：有新版只提示，不下载", o.versionName === ME + " · 有新版 v1.1.0" && log.downloads.length === 0, o.versionName);
  upd.click(o);
  check("点检查更新：下载服务器上的 APK", log.downloads[0] && log.downloads[0].url === BASE + `zhgc-kebiao-${BUILD + 100}.apk` && log.downloads[0].opts.filename === "_doc/update/", log.downloads);
  check("下载进度写在版本行里", log.shown.some((t) => t.endsWith("· 下载中 50%")), log.shown);
  check("下载完交给系统安装", log.installs[0] === `_doc/update/zhgc-kebiao-${BUILD + 100}.apk`, log.installs);
  check("最后显示正在安装", o.versionName.endsWith("· 正在安装"), o.versionName);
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
  ["服务器是没有版本号的旧格式：不更新", {}, both({ statusCode: 200, data: { build: BUILD + 5, apk: "zhgc-kebiao-x.apk" } }, NOTFOUND), null],
];
for (const [name, mine, server, want] of cases) {
  const { upd, log, page } = setup({ server, mine });
  upd.click(page());
  const got = log.downloads[0] ? Number(log.downloads[0].url.match(/zhgc-kebiao-(\d+)\.apk$/)[1]) : null;
  check(name, got === want, { want, got });
}

{
  const { upd, page } = setup({ server: both(NOTFOUND, pre("1.1.0", BUILD + 9)) });
  const o = page();
  upd.mount(o);
  check("有新的测试版：提示写「测试版」", o.versionName === ME + " · 有新版 v1.1.0 测试版", o.versionName);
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
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1, { apk: "https://cdn.example.com/x/zhgc-kebiao-9.apk" }), NOTFOUND) });
  upd.click(page());
  check("apk 写完整地址时照用", log.downloads[0] && log.downloads[0].url === "https://cdn.example.com/x/zhgc-kebiao-9.apk", log.downloads);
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
  const files = [`zhgc-kebiao-${BUILD - 100}.apk`, `zhgc-kebiao-${BUILD}(1).apk`, `zhgc-kebiao-${BUILD + 1}.apk`, "other.apk", "__UNI__x.wgt"];
  const { upd, log, page } = setup({ server: both(rel("1.0.0", BUILD), NOTFOUND), files });
  upd.mount(page());
  check("打开关于页：删掉下载过的安装包，别的不动", JSON.stringify(log.removed) === JSON.stringify(files.slice(0, 3)), log.removed);
}
{
  // 下载还没完（hold）时又点一次：不重复下载；中途重新打开关于页，新页面上接着显示进度，也不删正在下的包
  const { upd, log, page } = setup({ server: both(rel("1.2.0", BUILD + 1), NOTFOUND), dl: { status: 200, hold: true }, files: [`zhgc-kebiao-${BUILD + 1}.apk`] });
  const o = page();
  upd.click(o);
  upd.click(o);
  check("下载中连点两次只下载一次", log.downloads.length === 1, log.downloads.length);
  const o2 = page();
  upd.mount(o2);
  check("下载中重新打开关于页：接着显示进度、不再去检查、不删安装包", o2.versionName === ME + " · 下载中 50%" && log.requests.length === 2 && log.removed.length === 0, { v: o2.versionName, req: log.requests.length, rm: log.removed });
}

console.log(failed ? `\n${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
