// 测 patch/app_update.js（一键更新：「我的 → 关于」页的版本行 + 检查更新），用假的 uni / plus 跑。
// 用法：node dev/test-app-update.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "http://203.0.113.10:8090/";
const BUILD = 202612041030;
// 跟 patch/apply.py 一样替换三个占位符
const src = fs.readFileSync(path.join(ROOT, "patch/app_update.js"), "utf8")
  .replace("@@UPDATE_URL@@", BASE)
  .replace("@@PATCH_BUILD@@", String(BUILD))
  .replace("@@PATCH_VER@@", "12-04 10:30");

// server: latest.json 和 test/latest.json 的返回 {statusCode, data} 或 {fail:true}；写成函数可以按地址分开
// dl: 下载结果 {status, size, hold: 不回调（还在下载）}；install: "ok" | "fail"
function setup({ server, dl = { status: 200 }, install = "ok", files = [] }) {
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
          const task = {
            addEventListener: (ev, fn) => listeners.push(fn),
            start() {
              log.downloads.push({ url, opts });
              const total = dl.size || 1000;
              listeners.forEach((fn) => fn({ state: 3, totalSize: total, downloadedSize: total / 2 }, 200));
              if (dl.hold) return;
              const name = url.split("/").pop();
              cb({ filename: opts.filename + name, downloadedSize: total, totalSize: total }, dl.status);
            },
          };
          return task;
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
          cb({
            createReader: () => ({
              readEntries: (fn) => fn(files.map((name) => ({ name, remove: () => log.removed.push(name) }))),
            }),
          });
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

const latest = (build, extra = {}) => ({ statusCode: 200, data: { build, version: "12-05 09:00", apk: `zhgc-kebiao-${build}.apk`, size: 1000, ...extra } });
let failed = 0;
function check(name, cond, info) {
  if (cond) console.log("✓ " + name);
  else { failed++; console.log("✗ " + name + (info ? "\n    " + JSON.stringify(info) : "")); }
}

{
  const { upd, log, page } = setup({ server: latest(BUILD) });
  const o = page();
  upd.mount(o);
  check("打开关于页：显示补丁版本，已是最新时不多写", o.versionName === "7.09.0202 · 补丁 12-04 10:30", o.versionName);
  check("正式版、测试版都问（带时间戳防缓存）", /^http:\/\/203\.0\.113\.10:8090\/latest\.json\?t=\d+$/.test(log.requests[0]) && /\/test\/latest\.json\?t=\d+$/.test(log.requests[1]), log.requests);
  upd.click(o);
  check("点检查更新：已是最新", o.versionName.endsWith("· 已是最新") && log.downloads.length === 0, o.versionName);
}
{
  const { upd, log, page } = setup({ server: latest(BUILD + 1), dl: { status: 200, size: 1000 } });
  const o = page();
  upd.mount(o);
  check("打开关于页：有新版只提示，不下载", o.versionName.endsWith("· 有新版 12-05 09:00") && log.downloads.length === 0, o.versionName);
  upd.click(o);
  check("点检查更新：下载服务器上的 APK", log.downloads[0] && log.downloads[0].url === BASE + `zhgc-kebiao-${BUILD + 1}.apk` && log.downloads[0].opts.filename === "_doc/update/", log.downloads);
  check("下载进度写在版本行里", log.shown.some((t) => t.endsWith("· 下载中 50%")), log.shown);
  check("下载完交给系统安装", log.installs[0] === `_doc/update/zhgc-kebiao-${BUILD + 1}.apk`, log.installs);
  check("最后显示正在安装", o.versionName.endsWith("· 正在安装"), o.versionName);
}
{
  const { upd, page } = setup({ server: { fail: true } });
  const o = page();
  upd.mount(o);
  check("连不上服务器：打开页面时不显示错误", o.versionName === "7.09.0202 · 补丁 12-04 10:30", o.versionName);
  upd.click(o);
  check("连不上服务器：点了以后写出来", o.versionName.endsWith("· 连不上更新服务器"), o.versionName);
}
{
  const { upd, page } = setup({ server: { statusCode: 404, data: "not found" } });
  const o = page();
  upd.click(o);
  check("服务器上没有 latest.json", o.versionName.endsWith("· 服务器上没有更新信息"), o.versionName);
}
{
  const { upd, log, page } = setup({ server: { statusCode: 200, data: JSON.stringify(latest(BUILD + 5).data) } });
  const o = page();
  upd.click(o);
  check("latest.json 当成字符串返回也能用", log.downloads.length === 1, log);
}
{
  const { upd, log, page } = setup({ server: latest(BUILD + 1, { apk: "https://cdn.example.com/x/zhgc-kebiao-9.apk" }) });
  upd.click(page());
  check("apk 写完整地址时照用", log.downloads[0].url === "https://cdn.example.com/x/zhgc-kebiao-9.apk", log.downloads);
}
{
  const { upd, log, page } = setup({ server: latest(BUILD + 1), dl: { status: 404 } });
  const o = page();
  upd.click(o);
  check("下载失败：不安装，提示再点一次", o.versionName.endsWith("· 下载失败，再点一次") && log.installs.length === 0, o.versionName);
  upd.click(o);
  check("下载失败后可以再点", log.downloads.length === 2, log.downloads);
}
{
  const { upd, log, page } = setup({ server: latest(BUILD + 1, { size: 1234 }), dl: { status: 200, size: 1000 } });
  const o = page();
  upd.click(o);
  check("大小对不上：不安装", o.versionName.endsWith("· 下载不完整，再点一次") && log.installs.length === 0, o.versionName);
}
{
  const { upd, page } = setup({ server: latest(BUILD + 1), install: "fail" });
  const o = page();
  upd.click(o);
  check("安装失败：写出原因", o.versionName.endsWith("· 安装失败：签名不一致"), o.versionName);
}
{
  const files = [`zhgc-kebiao-${BUILD - 100}.apk`, `zhgc-kebiao-${BUILD}(1).apk`, `zhgc-kebiao-${BUILD + 1}.apk`, "other.apk", "__UNI__x.wgt"];
  const { upd, log, page } = setup({ server: latest(BUILD), files });
  upd.mount(page());
  check("清掉已经装上的旧安装包，别的不动", JSON.stringify(log.removed) === JSON.stringify(files.slice(0, 2)), log.removed);
}
{
  // 下载还没完（hold）时又点一次：不重复下载；中途重新打开关于页，新页面上接着显示进度
  const { upd, log, page } = setup({ server: latest(BUILD + 1), dl: { status: 200, hold: true } });
  const o = page();
  upd.click(o);
  upd.click(o);
  check("下载中连点两次只下载一次", log.downloads.length === 1, log.downloads.length);
  const o2 = page();
  upd.mount(o2);
  check("下载中重新打开关于页：接着显示进度、不再去检查", o2.versionName === "7.09.0202 · 补丁 12-04 10:30 · 下载中 50%" && log.requests.length === 2, { v: o2.versionName, req: log.requests.length });
}

{
  // 测试版更新：test/latest.json 的编号更大，装测试版（地址带 test/）
  const NOTFOUND = { statusCode: 404, data: "not found" };
  const testInfo = { statusCode: 200, data: { build: BUILD + 9, version: "12-05 09:00 测试版", apk: `test/zhgc-kebiao-${BUILD + 9}.apk`, size: 1000 } };
  const { upd, log, page } = setup({ server: (u) => (u.includes("/test/") ? testInfo : latest(BUILD + 1)) });
  const o = page();
  upd.mount(o);
  check("测试版更新：提示有新版（带「测试版」）", o.versionName.endsWith("· 有新版 12-05 09:00 测试版"), o.versionName);
  upd.click(o);
  check("测试版更新：下载 test/ 下的安装包", log.downloads[0] && log.downloads[0].url === BASE + `test/zhgc-kebiao-${BUILD + 9}.apk` && log.installs[0] === `_doc/update/zhgc-kebiao-${BUILD + 9}.apk`, { d: log.downloads, i: log.installs });
}
{
  // 测试版比正式版旧（已经合并发了正式版）：装正式版
  const old = { statusCode: 200, data: { build: BUILD + 1, version: "旧测试版", apk: `test/zhgc-kebiao-${BUILD + 1}.apk` } };
  const { upd, log, page } = setup({ server: (u) => (u.includes("/test/") ? old : latest(BUILD + 3)) });
  upd.click(page());
  check("测试版比正式版旧：装正式版", log.downloads[0] && log.downloads[0].url === BASE + `zhgc-kebiao-${BUILD + 3}.apk`, log.downloads);
}
{
  // 没有测试版（404）：只看正式版
  const { upd, log, page } = setup({ server: (u) => (u.includes("/test/") ? { statusCode: 404, data: "" } : latest(BUILD + 2)) });
  upd.click(page());
  check("没有测试版：照常装正式版", log.downloads.length === 1 && !log.downloads[0].url.includes("/test/"), log.downloads);
}
{
  const { upd, page } = setup({ server: { statusCode: 404, data: "" } });
  const o = page();
  upd.click(o);
  check("两个都没有：服务器上没有更新信息", o.versionName.endsWith("· 服务器上没有更新信息"), o.versionName);
}

console.log(failed ? `\n${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
