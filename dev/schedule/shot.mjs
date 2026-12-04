// 用无头 Chrome 模拟手机（390 宽、触屏）打开 dev/schedule/mock.html，按步骤操作、截图、导出文字。
// 用法：node dev/schedule/shot.mjs '<模拟页参数>' <输出前缀> [步骤...]
// 步骤：shot:<名字>  text:<名字>  click:<选择器>  select:<选择器>=<值>
//       swipe:left|right  pull:<px>（往下拉不松手）  release  mdrag:x0,y0,x1,y1（鼠标拖）  scroll:<px>  wait:<毫秒>  prefs  eval:<js>
// 例：node dev/schedule/shot.mjs 'now=2026-12-03T10:00&app=14' /tmp/kb shot:main click:#ykb-wk-next text:next
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const [qs = "", outPrefix = "/tmp/kb", ...steps] = process.argv.slice(2);
// 默认是用户手机里课表网页的可用区域（1240×2772 屏，DPR≈3.47，去掉状态栏和 App 标题栏）
const W = Number(process.env.W || 357);
const H = Number(process.env.H || 700);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 小静态服务器（随机端口，只听本机）
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  // ?sleep=毫秒：晚这么久才回（模拟教务慢）
  const sleepMs = Math.min(Number(new URL(req.url, "http://x").searchParams.get("sleep") || 0), 30000);
  setTimeout(() => {
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(f).pipe(res);
  }, sleepMs);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "kbchrome-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
const chromeExited = new Promise((r) => chrome.once("exit", r));
const cleanup = async () => {
  try { chrome.kill(); } catch {}
  await Promise.race([chromeExited, sleep(3000)]);
  server.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};

try {
  let devPort;
  for (let i = 0; i < 100 && !devPort; i++) {
    try { devPort = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch { await sleep(100); }
  }
  const targets = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.j(new Error(JSON.stringify(m.error))) : p.r(m.result);
    } else if (m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails;
      console.log("[页面报错]", (d.exception && d.exception.description) || d.text);
    } else if (m.method === "Runtime.consoleAPICalled") {
      console.log("[console]", m.params.args.map((a) => a.value ?? a.description).join(" "));
    }
  };
  const send = (method, params = {}) => new Promise((r, j) => {
    const id = ++seq;
    pending.set(id, { r, j });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true })).result.value;
  const SR = 'document.getElementById("yhkj-kb-host").shadowRoot';

  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/dev/schedule/mock.html?${qs}` });
  await sleep(2500);

  for (const step of steps) {
    const i = step.indexOf(":");
    const kind = i < 0 ? step : step.slice(0, i);
    const arg = i < 0 ? "" : step.slice(i + 1);
    if (kind === "shot") {
      const r = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(`${outPrefix}-${arg}.png`, Buffer.from(r.data, "base64"));
      console.log(`[截图] ${outPrefix}-${arg}.png`);
    } else if (kind === "text") {
      const t = await evalJs(`(() => { const sr = ${SR}; return ["#yhkj-kb-root", "#yhkj-kb-modal"].map((s) => sr.querySelector(s)).filter(Boolean).map((e) => e.innerText).join("\\n----\\n"); })()`);
      console.log(`== ${arg} ==\n${String(t).replace(/\n+/g, " | ")}`);
    } else if (kind === "click") {
      const ok = await evalJs(`(() => { const el = ${SR}.querySelector(${JSON.stringify(arg)}); if (!el) return false; el.click(); return true; })()`);
      if (!ok) console.log("[找不到]", arg);
      await sleep(400);
    } else if (kind === "select") {
      const [sel, val] = arg.split("=");
      await evalJs(`${SR}.querySelector(${JSON.stringify(sel)}).value = ${JSON.stringify(val)}`);
    } else if (kind === "swipe") {
      const y = 500;
      const [x0, x1] = arg === "left" ? [320, 80] : [80, 320];
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] });
      for (let k = 1; k <= 5; k++) await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * k) / 5, y }] });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(400);
    } else if (kind === "pull") {
      // 从课表上部往下拉 arg 像素，不松手（之后用 release 松手）
      const d = Number(arg || 160);
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 300 }] });
      for (let k = 1; k <= 8; k++) await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 200, y: 300 + (d * k) / 8 }] });
      await sleep(150);
    } else if (kind === "mdrag") {
      // 用鼠标拖：mdrag:x0,y0,x1,y1（测 mouse=1 的鼠标转触摸）
      const [x0, y0, x1, y1] = arg.split(",").map(Number);
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: y0, button: "left", clickCount: 1 });
      for (let k = 1; k <= 8; k++) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0 + ((x1 - x0) * k) / 8, y: y0 + ((y1 - y0) * k) / 8, button: "left", buttons: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x1, y: y1, button: "left", clickCount: 1 });
      await sleep(400);
    } else if (kind === "release") {
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(200);
    } else if (kind === "scroll") {
      await evalJs(`${SR}.querySelector("#ykb-grid-scroll").scrollTop = ${Number(arg)}`);
      await sleep(200);
    } else if (kind === "wait") {
      await sleep(Number(arg));
    } else if (kind === "prefs") {
      console.log("[设置]", await evalJs('localStorage.getItem("yhkj_kb_prefs_v4")'));
    } else if (kind === "eval") {
      console.log("[eval]", await evalJs(arg));
    } else {
      console.log("[不认识的步骤]", step);
    }
  }
  ws.close();
} finally {
  await cleanup();
}
