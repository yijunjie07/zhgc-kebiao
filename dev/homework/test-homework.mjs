// 测交作业的 patch/features/homework/page.js：无头 Chrome 打开假的智慧学习提交页（dev/homework/mock.html），
// 用 --host-resolver-rules 让 ijx.cqpue.edu.cn 指到本机的假服务器（假的上传接口；--no-proxy-server：开着代理的话
// 请求会被代理拿去真的连学校），注入 page.js 后按场景检查。
// 用法：node dev/homework/test-homework.mjs        SHOT=/tmp/hw node ...  另外存几张截图（357×700）
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PAGE_JS = fs.readFileSync(path.join(ROOT, "patch/features/homework/page.js"), "utf8");
const MOCK = fs.readFileSync(path.join(ROOT, "dev/homework/mock.html"));
const SHOT = process.env.SHOT || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (!fs.existsSync(CHROME)) {
  console.log("- 没有 Google Chrome，跳过");
  process.exit(0);
}

// ---- 测试图片：小 PNG 两张、一张 3 MB 的大 PNG（要压缩）、一张名字带 bad 的（第一次上传失败） ----
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(w, h, noise) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = noise ? (Math.random() * 256) | 0 : (x * 7 + y * 3) & 255;
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 0 })), chunk("IEND", Buffer.alloc(0))]);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zhgc-hw-"));
const file = (name, buf) => { const p = path.join(tmp, name); fs.writeFileSync(p, buf); return p; };
const A = file("a.png", png(120, 90, false)), B = file("b.png", png(90, 120, false));
const BIG = file("big.png", png(1000, 1000, true)), BAD = file("bad.png", png(60, 60, false));

// ---- 假服务器：页面 + 上传接口（要带对登录凭证；bad.png 第一次失败） ----
const uploads = [];
// JPEG 的宽高（找 SOF 段）
function jpegSize(buf) {
  for (let i = buf.indexOf(Buffer.from([0xff, 0xd8])) + 2; i > 1 && i < buf.length - 9; ) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xc3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
let failedBad = false;
let uploadDelay = 400;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/integration_platform/studentApp.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(MOCK);
  }
  if (u.pathname === "/file-server/fileUpload/publicSingleFile" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const head = body.slice(0, 400).toString("latin1");
      const name = (head.match(/name="file"; filename="([^"]*)"/) || [])[1] || "";
      const type = (head.match(/Content-Type: ([^\r\n]*)/) || [])[1] || "";
      uploads.push({ auth: req.headers.authorization, name, type, size: body.length, body });
      setTimeout(() => {
        res.writeHead(200, { "content-type": "application/json" });
        if (name.startsWith("bad") && !failedBad) {
          failedBad = true;
          return res.end(JSON.stringify({ code: "50000", message: "服务器忙" }));
        }
        if (req.headers.authorization !== "tok-123") return res.end(JSON.stringify({ code: "41301", message: "未登录" }));
        res.end(JSON.stringify({ code: "40001", content: { publicUrl: "https://ijx.cqpue.edu.cn/files/" + uploads.length + "-" + name } }));
      }, uploadDelay);
    });
    return;
  }
  res.writeHead(404);
  res.end("not found");
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const PORT = server.address().port;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "zhgc-hw-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", `--host-resolver-rules=MAP ijx.cqpue.edu.cn 127.0.0.1`, "--no-proxy-server", "about:blank"], { stdio: "ignore" });
const chromeExited = new Promise((r) => chrome.once("exit", r));

let failed = 0;
function check(name, cond, info) {
  console.log((cond ? "✓ " : "✗ ") + name);
  if (!cond) {
    failed++;
    if (info !== undefined) console.log("    " + JSON.stringify(info).slice(0, 600));
  }
}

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
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.j(new Error(JSON.stringify(m.error))) : p.r(m.result);
    } else if (m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails;
      errors.push((d.exception && d.exception.description) || d.text);
    }
  };
  const send = (method, params = {}) => new Promise((r, j) => { const id = ++seq; pending.set(id, { r, j }); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
  const until = async (expr, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(100); } return false; };
  const shot = async (name) => {
    if (!SHOT) return;
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(`${SHOT}-${name}.png`, Buffer.from(r.data, "base64"));
  };
  const SR = 'document.getElementById("zhgc-hw").shadowRoot';
  const setFiles = async (paths) => {
    const doc = await send("DOM.getDocument", { depth: -1, pierce: true });
    const host = await send("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "#zhgc-hw" });
    const { node } = await send("DOM.describeNode", { nodeId: host.nodeId, depth: 1, pierce: true });
    const shadow = (await send("DOM.requestNode", { objectId: (await send("DOM.resolveNode", { backendNodeId: node.shadowRoots[0].backendNodeId })).object.objectId })).nodeId;
    const { nodeId } = await send("DOM.querySelector", { nodeId: shadow, selector: "input[type=file]" });
    await js(`${SR}.querySelector("input[type=file]").value = ""`);
    await send("DOM.setFileInputFiles", { nodeId, files: paths });
  };
  // 打开假页面：先到 #/home，再进 #/mobEditor（这样「提交成功 → 返回上一页」能回到 #/home），然后像 App 一样注入 page.js
  let opened = 0;
  const open = async (qs = "", before = "") => {
    // 每次地址都不一样（n=…），不然只有 # 后面不同时浏览器不会真的重新加载
    await send("Page.navigate", { url: `http://ijx.cqpue.edu.cn:${PORT}/integration_platform/studentApp.html?n=${++opened}&${qs}#/home` });
    await sleep(600);
    // 假的 App 接口（触感、锁住外层滚动、显示 / 收起键盘）
    await js(`window.__lock = []; window.__kb = []; window.zhgcNative = { haptic() {}, lockScroll(v) { window.__lock.push(v); }, keyboard(v) { window.__kb.push(v); }, version() { return 3; } }`);
    await js(`localStorage.clear(); location.hash = "#/mobEditor"`);
    if (before) await js(before);
    await js(PAGE_JS);
    await sleep(700);
  };

  await send("Emulation.setDeviceMetricsOverride", { width: 357, height: 700, deviceScaleFactor: 2, mobile: true });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("DOM.enable");

  const ED = `${SR}.querySelector(".ed")`;
  const st = () => js(`(() => { const h = document.getElementById("zhgc-hw"); if (!h) return null; const r = h.shadowRoot;
    const fab = r.querySelector(".send"), ed = r.querySelector(".ed");
    return { ctx: r.querySelector(".ctx .t").textContent, fab: fab.disabled ? "灰" : "亮",
      fabLabel: fab.getAttribute("aria-label"), stat: r.querySelector(".stat").textContent, empty: ed.classList.contains("empty"),
      html: ed.innerHTML, quick: [...r.querySelectorAll(".qs [data-tool]")].map((b) => b.getAttribute("data-tool")),
      imgs: [...ed.querySelectorAll(".zh-img")].map((w) => { const m = w.querySelector(".pm"); return m.style.display === "none" ? "done" : m.getAttribute("data-t"); }) }; })()`);
  const tap = (sel) => js(`(() => { const el = ${SR}.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
  const type = async (text) => {
    await js(`(() => { const ed = ${ED}; ed.focus(); const s = ${SR}.getSelection(); if (!(s.rangeCount && ed.contains(s.anchorNode))) { s.selectAllChildren(ed); s.collapseToEnd(); } })()`);
    await send("Input.insertText", { text });
    await sleep(150);
  };
  const BTN = `(() => { const h = document.getElementById("zhgc-hw"); return h && h.shadowRoot.querySelector(".send"); })()`;
  const dlg = () => js(`(() => { const L = ${SR}.querySelector(".layer"); if (!L) return null; const v = (s) => L.querySelector(s);
    return { title: v("h2").textContent, pg: v(".pg").style.display === "none" ? "" : v(".pg").textContent, q: v(".qrow b").textContent,
      size: v(".szl span").textContent, edited: v(".ed2").style.display !== "none" }; })()`);
  const waitUploads = async (n, ms = 8000) => {
    const t0 = Date.now();
    while (uploads.length < n && Date.now() - t0 < ms) await sleep(50);
    await until(`(() => { const b = ${BTN}; return b && !b.disabled; })()`);
    return uploads.length >= n;
  };
  const dtap = (c) => js(`${SR}.querySelector('.layer [data-c="${c}"]').click()`);
  const queue = () => js(`(() => { const q = ${SR}.querySelector(".queue"); return { show: q.classList.contains("show"), title: q.querySelector(".qh b").textContent,
    count: q.querySelector(".qc").textContent, rows: [...q.querySelectorAll(".qr")].map((r) => r.querySelector(".n").textContent + "|" + r.querySelector(".s").textContent) }; })()`);
  // 鼠标在画布 / 舞台上拖（会触发 pointer 事件）
  const drag = async (sel, fx0, fy0, fx1, fy1) => {
    const r = await js(`(() => { const e = ${SR}.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [e.left, e.top, e.width, e.height]; })()`);
    const P = (fx, fy) => ({ x: r[0] + r[2] * fx, y: r[1] + r[3] * fy });
    const a = P(fx0, fy0), b = P(fx1, fy1);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: a.x, y: a.y, button: "left", clickCount: 1 });
    for (let k = 1; k <= 6; k++) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x + ((b.x - a.x) * k) / 6, y: a.y + ((b.y - a.y) * k) / 6, button: "left", buttons: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: 1 });
    await sleep(100);
  };

  // ---- 打开：盖上我们的编辑页 ----
  await open();
  let s = await st();
  check("进提交页：盖上我们的编辑页（不加自己的标题栏），卡片上写作业名，发送按钮是「提交」", s && s.ctx === "学唱《立春》" && s.fabLabel === "提交" &&
    !(await js(`!!${SR}.querySelector(".top,.ttl")`)), s);
  check("作业名左边有小图标（交作业是「回复」箭头）", await js(`!!${SR}.querySelector(".ctx .ci svg")`));
  check("什么都没写：发送是灰的，正文显示「写点什么吧…」，常用按钮是默认的", s && s.fab === "灰" && s.empty && s.quick.join() === "image,bold,italic,heading,ul,quote,link,undo", s);
  const look = await js(`(() => { const h = document.getElementById("zhgc-hw"), r = h.shadowRoot, b = h.getBoundingClientRect();
    const fab = r.querySelector(".send").getBoundingClientRect(), card = r.querySelector(".card").getBoundingClientRect();
    return { pos: getComputedStyle(h).position, w: b.width, h: b.height, fab: Math.round(fab.width), cardBottom: Math.round(card.bottom), cardW: Math.round(card.width) }; })()`);
  check("样式生效：盖满整个页面（跟着可见区域），发送按钮是 44 的圆，工具卡片浮在底部", look && look.pos === "fixed" && look.w === 357 && look.h === 700 && look.fab === 44 && look.cardBottom === 700 && look.cardW === 333, look);
  await shot("1-empty");

  // ---- 打字、加粗、标题 ----
  await type("老师好");
  s = await st();
  check("写了字：发送亮了，显示字数", s && s.fab === "亮" && s.stat === "3 字" && !s.empty, s);
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); })()`);
  await sleep(100);
  await tap('[data-tool="bold"]');
  s = await st();
  check("选中文字点「粗体」：变粗，粗体按钮亮着", s && /font-weight: bold/.test(s.html) && (await js(`${SR}.querySelector('[data-tool="bold"]').classList.contains("on")`)), s && s.html);
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(100);
  await type("\n");
  await tap('[data-tool="bold"]');
  await type("第二行");
  await tap('[data-tool="heading"]');
  s = await st();
  check("点「标题」：这一行变成标题", s && /<h3>[^]*第二行[^]*<\/h3>/.test(s.html), s && s.html);
  await tap('[data-tool="heading"]');
  s = await st();
  check("再点一下：变回正文", s && !/<h3>/.test(s.html), s && s.html);

  // ---- 引用：几行是同一个引用块；空行回车跳出；引用里再点「引用」只把这一行移出来 ----
  const enter = async () => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r", unmodifiedText: "\r" });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await sleep(120);
  };
  const html0 = (await st()).html;
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(80);
  await enter();
  await type("引用一");
  await tap('[data-tool="quote"]');
  await enter();
  await type("引用二");
  await enter();
  await type("引用三");
  let qh = (await st()).html;
  check("引用里回车：还在同一个引用块里换行（一共一个引用，竖线连着）", (qh.match(/<blockquote/g) || []).length === 1 &&
    /<blockquote><div>引用一<\/div><div>引用二<\/div><div>引用三<\/div><\/blockquote>/.test(qh), qh);
  check("光标在引用里：「引用」按钮亮着", await js(`${SR}.querySelector('[data-tool="quote"]').classList.contains("on")`));
  await enter();
  await enter();
  await type("正文");
  qh = (await st()).html;
  check("空行再按回车：跳出引用，接着写正文", /<\/blockquote><div>正文<\/div>/.test(qh) && (qh.match(/<blockquote/g) || []).length === 1, qh);
  check("跳出以后「引用」按钮不亮", !(await js(`${SR}.querySelector('[data-tool="quote"]').classList.contains("on")`)));
  await js(`(() => { const ed = ${ED}, q = ed.querySelector("blockquote"), ln = q.children[1], s = ${SR}.getSelection(); s.collapse(ln.firstChild, 1); })()`);
  await sleep(80);
  await tap('[data-tool="quote"]');
  qh = (await st()).html;
  check("引用中间那行再点「引用」：只把这一行移出来（拆成上下两个引用）", /<blockquote><div>引用一<\/div><\/blockquote><div>引用二<\/div><blockquote><div>引用三<\/div><\/blockquote>/.test(qh), qh);
  check("撤销能用（写过字）", !(await js(`${SR}.querySelector('[data-tool="undo"]').disabled`)));
  await js(`(() => { const ed = ${ED}; ed.innerHTML = ${JSON.stringify(html0)}; const s = ${SR}.getSelection(); s.selectAllChildren(ed); s.collapseToEnd(); })()`);
  await sleep(150);

  // ---- 移动光标（「光标」菜单） ----
  await tap('[data-act="cursor"]');
  const menu = await js(`[...${SR}.querySelectorAll(".pop .mi")].map((b) => b.textContent)`);
  check("「光标」菜单：向左 / 右 / 上 / 下移动、扩展选区", JSON.stringify(menu) === JSON.stringify(["向左移动", "向右移动", "向上移动", "向下移动", "扩展选区"]), menu);
  await shot("5-cursor");
  await js(`${SR}.querySelectorAll(".pop .mi")[0].click()`);
  await js(`${SR}.querySelectorAll(".pop .mi")[0].click()`);
  await tap(".mask");
  await type("X");
  s = await st();
  check("向左移动两下再打字：插在光标处", s && /第X二行/.test(s.html), s && s.html);
  await tap('[data-act="editmenu"]');
  const grid = await js(`[...${SR}.querySelectorAll(".pop .g3 button")].map((b) => b.textContent)`);
  check("「编辑」菜单：撤销、恢复、全选、复制、剪切、粘贴、清空、学校原页面", grid.join() === "撤销,恢复,全选,复制,剪切,粘贴,清空,学校原页面", grid);
  await shot("6-editmenu");
  await js(`${SR}.querySelector('.pop [data-g="undo"]').click()`);
  s = await st();
  check("点撤销：刚打的 X 没了", s && !/第X二行/.test(s.html) && /第二行/.test(s.html), s && s.html);

  // ---- 光标钮：按住左右滑移动光标（每 12px 一个字）、首次提示、选择模式换图标 ----
  await js(`window.__hap = []; window.zhgcNative = { haptic: (k) => window.__hap.push(k) }`);
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(100);
  const knob = await js(`(() => { const e = ${SR}.querySelector('[data-act="cursor"]').getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: knob[0], y: knob[1], button: "left", clickCount: 1 });
  check("按下光标钮：前几次在上方冒提示", (await js(`(${SR}.querySelector(".hint") || {}).textContent`)) === "滑动移动光标 · 单击打开方向菜单");
  for (let k = 1; k <= 6; k++) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: knob[0] - k * 6, y: knob[1], button: "left", buttons: 1 });
  check("开始滑动：提示收起，钮变成按下的底色", !(await js(`!!${SR}.querySelector(".hint")`)) && (await js(`${SR}.querySelector('[data-act="cursor"]').classList.contains("dragging")`)));
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: knob[0] - 36, y: knob[1], button: "left", clickCount: 1 });
  await sleep(150);
  const hap = await js("window.__hap");
  check("左滑 36px：过了 8px 起步震一下（起步的位移也算），之后每满 12px 走一个字、震一下（都是最轻的 tick）", hap.length === 4 && hap.every((k) => k === "tick"), hap);
  check("滑完没有打开菜单", !(await js(`${SR}.querySelector(".pop").classList.contains("in")`)));
  await type("Y");
  check("光标往左走了三个字", /Y第二行/.test((await st()).html), (await st()).html);
  await tap('[data-tool="undo"]');
  await tap('[data-act="cursor"]');
  await js(`[...${SR}.querySelectorAll(".pop .mi")].find((b) => b.textContent === "扩展选区").click()`);
  await sleep(100);
  const ks = await js(`(() => { const k = ${SR}.querySelector('[data-act="cursor"]'); return { sel: k.classList.contains("sel"), label: k.getAttribute("aria-label"), hint: (${SR}.querySelector(".hint") || {}).textContent || "" }; })()`);
  check("扩展选区：光标钮换成选择图标（浅底），冒提示「选择模式：滑动即选择文本」", ks.sel && /选择模式/.test(ks.label) && ks.hint === "选择模式：滑动即选择文本", ks);
  await tap('[data-act="cursor"]');
  check("再打开菜单：扩展选区后面打勾", await js(`!![...${SR}.querySelectorAll(".pop .mi")].find((b) => b.textContent === "扩展选区").querySelector(".ck")`));
  await js(`[...${SR}.querySelectorAll(".pop .mi")].find((b) => b.textContent === "扩展选区").click()`);
  await sleep(100);
  check("再点一下：退出选择模式，图标换回来", !(await js(`${SR}.querySelector('[data-act="cursor"]').classList.contains("sel")`)));

  // ---- 点按钮：系统触感 ----
  await js(`window.__hap = []`);
  const tapAt = async (sel) => {
    const r = await js(`(() => { const e = ${SR}.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; })()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: r[0], y: r[1], button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r[0], y: r[1], button: "left", clickCount: 1 });
    await sleep(120);
  };
  await tapAt('[data-tool="italic"]');
  await tapAt('[data-tool="italic"]');
  check("点工具按钮：不震（照 fluxdo，只有长按、光标、选择才震）", JSON.stringify(await js("window.__hap")) === "[]", await js("window.__hap"));
  // 长按常用按钮：冒出名字，长按那种震动
  const qb = await js(`(() => { const e = ${SR}.querySelector('.qs [data-tool="heading"]').getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: qb[0], y: qb[1], button: "left", clickCount: 1 });
  await sleep(650);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: qb[0], y: qb[1], button: "left", clickCount: 1 });
  await sleep(100);
  check("长按常用按钮：冒出它的名字，长按震动，不会当成点击", (await js(`(${SR}.querySelector(".hint") || {}).textContent`)) === "标题" &&
    JSON.stringify(await js("window.__hap")) === '["long"]' && !/<h3>/.test((await st()).html), { hint: await js(`(${SR}.querySelector(".hint") || {}).textContent`), hap: await js("window.__hap") });

  // ---- 编辑菜单：不能用的灰掉 ----
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(100);
  await tap('[data-act="editmenu"]');
  let dis = await js(`[...${SR}.querySelectorAll(".pop .g3 button")].filter((b) => b.disabled).map((b) => b.textContent)`);
  check("没选中文字：复制、剪切是灰的", dis.includes("复制") && dis.includes("剪切") && !dis.includes("全选"), dis);
  await tap(".mask");
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); })()`);
  await sleep(100);
  await tap('[data-act="editmenu"]');
  dis = await js(`[...${SR}.querySelectorAll(".pop .g3 button")].filter((b) => b.disabled).map((b) => b.textContent)`);
  check("选中文字：可以复制、剪切", !dis.includes("复制") && !dis.includes("剪切"), dis);
  await tap(".mask");
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(100);

  // ---- 上拉展开 / 下拉收起；点小横条切换 ----
  await drag(".handle", 0.5, 0.5, 0.5, -12);
  await sleep(350);
  check("在卡片上往上拖：展开全部工具", await js(`${SR}.querySelector(".card").classList.contains("open")`));
  await drag(".card", 0.5, 0.02, 0.5, 0.7); // 从卡片顶上（小横条）往下拖
  await sleep(300);
  check("展开着往下拖：收起", !(await js(`${SR}.querySelector(".card").classList.contains("open")`)));
  await drag(".quick", 0.15, 0.5, 0.15, -0.6);
  await sleep(350);
  check("拖一小段（过了 16%）也会展开", await js(`${SR}.querySelector(".card").classList.contains("open")`));
  await tapAt(".handle");
  await sleep(300);
  check("点小横条：收起", !(await js(`${SR}.querySelector(".card").classList.contains("open")`)));

  // ---- 面板里搜索工具 ----
  await tap('[data-act="open"]');
  await sleep(300);
  await tap('[data-act="search"]');
  await js(`(() => { const i = ${SR}.querySelector(".foot input"); i.value = "表"; i.dispatchEvent(new Event("input")); })()`);
  const found = await js(`[...${SR}.querySelectorAll(".pbody .tile .lb")].map((e) => e.textContent)`);
  check("搜索「表」：只剩无序列表、有序列表、表格", JSON.stringify(found) === JSON.stringify(["无序列表", "有序列表", "表格"]), found);
  await tap('[data-act="search-off"]');
  check("返回：回到分组的样子", (await js(`${SR}.querySelectorAll(".pbody .sec").length`)) === 3);
  await tap('[data-act="close-panel"]');
  await sleep(250);

  // ---- 链接 ----
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(100);
  await tap('[data-tool="link"]');
  await shot("8-link");
  await js(`(() => { const p = ${SR}.querySelector(".pop"); p.querySelector('[data-f="url"]').value = "example.com/a"; p.querySelector('[data-f="text"]').value = "参考"; p.querySelector('[data-a="ok"]').click(); })()`);
  s = await st();
  check("插入链接：没写 http 的自动补上", s && /<a href="http:\/\/example.com\/a">参考<\/a>/.test(s.html), s && s.html);

  // ---- 展开全部工具、自定义常用按钮 ----
  await tap('[data-act="open"]');
  const secs = await js(`[...${SR}.querySelectorAll(".pbody .sec")].map((e) => e.textContent)`);
  const tiles = await js(`[...${SR}.querySelectorAll(".pbody .tile .lb")].map((e) => e.textContent)`);
  check("展开：常用的在上面，下面分「格式 / 插入 / 编辑」", secs.join() === "格式,插入,编辑" && tiles.slice(0, 8).join() === "图片,粗体,斜体,标题,无序列表,引用,链接,撤销", { secs, tiles });
  check("学校编辑器的功能都有（颜色、字号、对齐、表格、分隔线、清除格式、去掉链接、恢复…）",
    ["颜色", "字号", "左对齐", "居中", "右对齐", "表格", "分隔线", "清除格式", "去掉链接", "恢复", "下划线", "删除线", "有序列表", "上标", "下标"].every((t) => tiles.includes(t)), tiles);
  await shot("3-panel");
  // 长按格子：进入自定义（长按震动）
  await js(`window.__hap = []`);
  const tl = await js(`(() => { const c = ${SR}.querySelector('.pbody .tile[data-tool="hr"] .ic'); c.scrollIntoView({ block: "center" }); const e = c.getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: tl[0], y: tl[1], button: "left", clickCount: 1 });
  await sleep(650);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: tl[0], y: tl[1], button: "left", clickCount: 1 });
  await sleep(150);
  check("长按格子：进入自定义，长按震动，没有插入分隔线", (await js(`${SR}.querySelector(".card").classList.contains("custom")`)) &&
    JSON.stringify(await js("window.__hap")) === '["long"]' && !/<hr>/.test((await st()).html), await js("window.__hap"));
  await tap('[data-act="done"]');
  await tap('[data-act="customize"]');
  await shot("4-customize");
  await tap('.pbody .tile[data-tool="bold"]');
  await tap('.pbody .tile[data-tool="table"]');
  await tap('[data-act="done"]');
  s = await st();
  check("自定义：去掉粗体、加上表格，常用一排跟着变", s && s.quick.join() === "image,italic,heading,ul,quote,link,undo,table", s && s.quick);
  check("自定义存下来了", (await js(`localStorage.getItem("zhgc_hw_quick")`)) === JSON.stringify(["image", "italic", "heading", "ul", "quote", "link", "undo", "table"]));
  await tap('.pbody .tile[data-tool="hr"]');
  s = await st();
  check("面板里点「分隔线」：插进正文，面板收起", s && /<hr>/.test(s.html) && !(await js(`${SR}.querySelector(".card").classList.contains("open")`)), s && s.html);
  await tap('[data-act="open"]');
  await tap('[data-act="customize"]');
  await tap('[data-act="reset"]');
  await tap('[data-act="close-panel"]');
  s = await st();
  check("重置：常用按钮回到默认", s && s.quick.join() === "image,bold,italic,heading,ul,quote,link,undo", s && s.quick);

  // ---- 颜色 ----
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}.firstElementChild || ${ED}); })()`);
  await sleep(100);
  await tap('[data-tool="undo"]');
  await tap('[data-act="open"]');
  await tap('.pbody .tile[data-tool="color"]');
  await shot("7-color");
  const sw = await js(`${SR}.querySelectorAll(".pop .sw").length`);
  check("颜色：文字 7 种、背景 5 种", sw === 12, sw);
  await tap(".mask");

  // ---- 选图片：插在正文里，上传进度 ----
  uploadDelay = 900;
  await js(`(() => { const s = ${SR}.getSelection(); s.selectAllChildren(${ED}); s.collapseToEnd(); })()`);
  await sleep(100);
  await setFiles([A, B, BIG]);
  await sleep(200);
  let d = await dlg();
  check("选了三张：先出「上传图片确认」，1/3，压缩质量 85%", d && d.title === "上传图片确认" && d.pg === "1/3" && d.q === "85%", d);
  check("写原始大小，算出压缩后大概多大", (await until(`/约 /.test(${SR}.querySelector(".layer .szl span").textContent)`)) && /^原始大小（3 张）：/.test((await dlg()).size), await dlg());
  await shot("10-confirm");
  await dtap("next");
  check("点右边：翻到第 2 张", (await dlg()).pg === "2/3");
  check("还没点上传：正文里没有图片", (await st()).imgs.length === 0);
  await dtap("ok");
  await sleep(250);
  s = await st();
  check("点上传：插进正文，发送变灰", s && s.imgs.length === 3 && s.fab === "灰" && !(await dlg()), s);
  check("同时只传两张，第三张写「等待」", s && s.imgs.filter((t) => t === "等待").length === 1 && s.imgs.filter((t) => /%$/.test(t)).length === 2, s && s.imgs);
  check("图片上的百分比、× 不算进字数（是画上去的，不是文字）", s && /字$/.test(s.stat) && !/[%×]/.test(await js(`${ED}.textContent`)), s && s.stat);
  let qu = await queue();
  check("上面出上传队列：三行（名字、状态），0/3", qu.show && qu.count === "0/3" && qu.rows.length === 3 && /^(正在上传|正在准备)$/.test(qu.title) && qu.rows[2].startsWith("big.png|"), qu);
  await shot("2-uploading");
  check("全部传完", await until(`(() => { const b = ${BTN}; return b && !b.disabled; })()`), await st());
  qu = await queue();
  check("队列写「上传完成 3/3」", qu.title === "上传完成" && qu.count === "3/3", qu);
  check("过一会儿队列自己收起", await until(`!${SR}.querySelector(".queue").classList.contains("show")`, 4000));
  s = await st();
  check("传完：图片上什么都不盖", s && s.imgs.join() === "done,done,done", s && s.imgs);
  check("上传带了登录凭证（cookie 里的）", uploads.length === 3 && uploads.every((u) => u.auth === "tok-123"), uploads);
  const big = uploads.find((u) => u.name.startsWith("big"));
  check("按 85% 压成 JPEG 再传（名字改成 .jpg）", big && big.name === "big.jpg" && big.type === "image/jpeg" && big.size < fs.statSync(BIG).size &&
    uploads.every((u) => u.type === "image/jpeg"), uploads.map((u) => u.name + " " + u.type));
  await shot("2b-done");

  // ---- 删一张、提交 ----
  await js(`${SR}.activeElement && ${SR}.activeElement.blur()`);
  const px = await js(`(() => { const e = ${ED}.querySelector(".zh-img .px").getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: px[0], y: px[1], button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: px[0], y: px[1], button: "left", clickCount: 1 });
  await sleep(150);
  s = await st();
  check("点图片上的 ×：删掉，正文没有拿到焦点（不弹键盘）", s && s.imgs.length === 2 && !(await js(`${SR}.activeElement === ${ED}`)), s && s.imgs);
  check("草稿存下来了（没交的内容）", await until(`!!localStorage.getItem("zhgc_hw_draft:A1")`, 3000));
  await tap(".send");
  await sleep(100);
  check("点发送：纸飞机飞走、转圈，不能再点", await js(`(() => { const b = ${BTN}; return b.disabled && b.classList.contains("fly"); })()`));
  const saved = await js("window.__saved[0]");
  check("交给学校页面的 saveEditor：带格式的正文 + 图片地址（按顺序），没有我们自己的东西",
    typeof saved === "string" && /font-weight: bold/.test(saved) && /<a href="http:\/\/example.com\/a">参考<\/a>/.test(saved) &&
      saved.indexOf('<img src="https://ijx.cqpue.edu.cn/files/2-b.jpg" style="max-width:100%">') > 0 &&
      saved.indexOf("3-big.jpg") > saved.indexOf("2-b.jpg") && !/zh-img|blob:|data-zh|contenteditable/.test(saved), saved);
  check("提交成功、学校页面返回上一页：我们的页面撤掉，草稿删掉",
    (await until(`!document.getElementById("zhgc-hw") && location.hash === "#/home"`)) && !(await js(`localStorage.getItem("zhgc_hw_draft:A1")`)));

  // ---- 草稿：写了没交，离开再进来还在 ----
  await open();
  await type("先写一半");
  await sleep(1000);
  await js(`location.hash = "#/home"`);
  await until(`!document.getElementById("zhgc-hw")`);
  await js(`location.hash = "#/mobEditor"`);
  await until(`!!document.getElementById("zhgc-hw")`);
  await sleep(300);
  s = await st();
  check("草稿：离开再进来，没交的内容还在", s && /先写一半/.test(s.html) && s.fab === "亮", s);
  await tap('[data-act="editmenu"]');
  await js(`${SR}.querySelector('.pop [data-g="clearall"]').click()`);
  await sleep(150);
  s = await st();
  check("「编辑」→ 清空", s && s.empty && s.fab === "灰", s);

  // ---- 上传失败、点图片重试 ----
  uploadDelay = 100;
  await open();
  await setFiles([BAD, A]);
  await sleep(150);
  await dtap("ok");
  check("有一张没传上：红字写出来，发送是灰的", await until(`(() => { const r = document.getElementById("zhgc-hw").shadowRoot; return r.querySelector(".stat").textContent === "有 1 张没传上，点图片重试" && r.querySelector(".send").disabled; })()`), await st());
  s = await st();
  check("没传上的那张写「重试」", s && s.imgs[0] === "重试" && s.imgs[1] === "done", s && s.imgs);
  qu = await queue();
  check("队列写「有 1 张没传上」，那一行写「没传上，点这里重试」", qu.title === "有 1 张没传上" && qu.rows.some((r) => r.endsWith("没传上，点这里重试")), qu);
  await shot("9-fail");
  await js(`${ED}.querySelector(".zh-img").click()`);
  check("点它重试：传上了，可以发送", await until(`(() => { const b = ${BTN}; return b && !b.disabled; })()`), await st());

  // ---- 压缩质量拉到 100%：传原图；确认框里去掉一张 ----
  await open();
  const before = uploads.length;
  await setFiles([A, B]);
  await sleep(150);
  await dtap("drop");
  d = await dlg();
  check("确认框里点 ×：这张不传了，只剩一张（不显示翻页）", d && d.pg === "", d);
  await js(`(() => { const r = ${SR}.querySelector('.layer input[type=range]'); r.value = 100; r.dispatchEvent(new Event("input")); })()`);
  check("拉到 100%", (await dlg()).q === "100%");
  await dtap("ok");
  check("传的是原图（还是 PNG）", (await waitUploads(before + 1)) && uploads.length === before + 1 &&
    uploads[before].name === "b.png" && uploads[before].type === "image/png", uploads.slice(before).map((u) => u.name + " " + u.type));

  // ---- 隐私打码 ----
  await setFiles([B]);
  await sleep(150);
  await dtap("mosaic");
  await sleep(300);
  check("点「隐私打码」：全屏，有画布、笔刷大小、撤销", await js(`(() => { const f = ${SR}.querySelector(".full"); return !!f && f.querySelector(".hd b").textContent === "隐私打码" &&
    !!f.querySelector("canvas") && f.querySelectorAll("[data-z]").length === 3 && f.querySelector("[data-u]").disabled; })()`));
  const px0 = await js(`(() => { const c = ${SR}.querySelector(".full canvas"); return [...c.getContext("2d").getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data].join(); })()`);
  await drag(".full canvas", 0.3, 0.5, 0.7, 0.5);
  const px1 = await js(`(() => { const c = ${SR}.querySelector(".full canvas"); return [...c.getContext("2d").getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data].join(); })()`);
  check("手指涂过的地方变成马赛克（颜色变了），可以撤销", px0 !== px1 && !(await js(`${SR}.querySelector(".full [data-u]").disabled`)), { px0, px1 });
  await shot("11-mosaic");
  await js(`${SR}.querySelector(".full [data-u]").click()`);
  const px2 = await js(`(() => { const c = ${SR}.querySelector(".full canvas"); return [...c.getContext("2d").getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data].join(); })()`);
  check("点撤销：变回原样", px2 === px0, { px0, px2 });
  await drag(".full canvas", 0.2, 0.3, 0.8, 0.6);
  await js(`${SR}.querySelector('.full [data-h="ok"]').click()`);
  await sleep(300);
  check("点完成：回到确认框，写「已编辑」", (await dlg()).edited);
  const b2 = uploads.length;
  await dtap("ok");
  check("打过码的图按 JPEG 传", (await waitUploads(b2 + 1)) && uploads[b2] && uploads[b2].name === "b.jpg" && uploads[b2].type === "image/jpeg",
    uploads.slice(b2).map((u) => u.name + " " + u.type));

  // ---- 编辑图片：右转、裁剪 ----
  await setFiles([A]);
  await sleep(150);
  await dtap("edit");
  await sleep(300);
  check("点「编辑图片」：全屏，向左转、向右转、还原", await js(`(() => { const f = ${SR}.querySelector(".full"); return !!f && f.querySelector(".hd b").textContent === "编辑图片" && f.querySelectorAll("[data-r]").length === 3; })()`));
  await js(`${SR}.querySelector('.full [data-r="r"]').click()`);
  await sleep(100);
  await shot("12-crop");
  const b3 = uploads.length;
  await js(`${SR}.querySelector('.full [data-h="ok"]').click()`);
  await sleep(300);
  await dtap("ok");
  await waitUploads(b3 + 1);
  const sz = uploads[b3] && jpegSize(uploads[b3].body);
  check("向右转一次：传上去的图变成竖的（120×90 → 90×120）", sz && sz.w === 90 && sz.h === 120, sz);
  await setFiles([A]);
  await sleep(150);
  await dtap("edit");
  await sleep(300);
  await drag(".full .stage", 0.5, 0.5, 0.5, 0.5); // 先点一下（不动）
  const box = await js(`(() => { const s = ${SR}.querySelector(".full .stage").getBoundingClientRect(), c = ${SR}.querySelector(".full .crop").getBoundingClientRect();
    return [(c.right - 1 - s.left) / s.width, (c.bottom - 1 - s.top) / s.height, (c.left + c.width / 2 - s.left) / s.width, (c.top + c.height / 2 - s.top) / s.height]; })()`);
  await drag(".full .stage", box[0], box[1], box[2], box[3]); // 右下角拖到中间
  const b4 = uploads.length;
  await js(`${SR}.querySelector('.full [data-h="ok"]').click()`);
  await sleep(300);
  await dtap("ok");
  await waitUploads(b4 + 1);
  const sz2 = uploads[b4] && jpegSize(uploads[b4].body);
  check("拖右下角裁剪：传上去的图变小（大约一半）", sz2 && sz2.w >= 50 && sz2.w <= 70 && sz2.h >= 35 && sz2.h <= 55, sz2);

  // ---- 键盘收着、焦点还在正文上时点按钮：不要把键盘叫出来；菜单不会因为页面大小变了被关掉 ----
  await open();
  await type("abc");
  await js(`${SR}.querySelector('[data-act="cursor"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }))`);
  check("键盘收着时按下卡片上的按钮：正文还是 inputmode=none（不叫出键盘），焦点不丢", (await js(`${ED}.getAttribute("inputmode")`)) === "none" && (await js(`${SR}.activeElement === ${ED}`)));
  await tap('[data-act="cursor"]');
  await js(`window.dispatchEvent(new Event("resize"))`);
  check("页面大小变了（键盘出来 / 收起）：菜单还开着", await js(`${SR}.querySelector(".pop").classList.contains("in")`));
  await tap(".mask");

  // ---- 提交失败：按钮恢复 ----
  await open("fail=1");
  await type("只写字");
  await tap(".send");
  check("没交上：红字写出学校返回的原因（学校的提示被我们盖住了）", await until(`${SR}.querySelector(".stat").textContent === "没交上：服务器忙" && ${SR}.querySelector(".stat").classList.contains("bad")`, 5000), (await st()).stat);
  check("提交失败：发送恢复，可以再点", await until(`(() => { const b = ${BTN}; return b && !b.disabled && !b.classList.contains("fly"); })()`, 3000), await st());
  check("没交上：草稿还在", await until(`/只写字/.test(localStorage.getItem("zhgc_hw_draft:A1") || "")`, 3000));
  await type("！");
  check("接着写：红字没了", (await st()).stat === "4 字", (await st()).stat);
  check("只写字也能交", /^<div>只写字<\/div>$|^只写字$/.test(await js("window.__saved[0]")), await js("window.__saved[0]"));

  // ---- 点了发送马上离开（提交还没回来，最后没交上）：草稿不能丢 ----
  await open("fail=1&delay=1500");
  await type("网慢的时候");
  await sleep(1000);
  await tap(".send");
  await sleep(100);
  await js(`history.back()`);
  await sleep(2000);
  check("提交中就离开、后来没交上：草稿还在", /网慢的时候/.test(await js(`localStorage.getItem("zhgc_hw_draft:A1") || ""`)), await js(`localStorage.getItem("zhgc_hw_draft:A1")`));

  // ---- 只有一个空的列表：不算内容，不能交 ----
  await open();
  await js(`${ED}.focus()`);
  await tap('[data-tool="ul"]');
  await sleep(150);
  s = await st();
  check("空的列表不算内容：发送是灰的", s && s.fab === "灰" && /<li>/.test(s.html), s);

  // ---- 草稿记着当时学校的内容：学校的内容变了就不用旧草稿 ----
  const draftOf = (html, base) => `localStorage.setItem("zhgc_hw_draft:A1", ${JSON.stringify(JSON.stringify({ v: 2, html, base }))})`;
  await open("old=" + encodeURIComponent("<div>学校的新内容</div>"), draftOf("<div>我的旧草稿</div>", "<div>学校的旧内容</div>"));
  await sleep(500);
  s = await st();
  check("学校的内容变了（在别处交过 / 被打回）：用学校的，旧草稿删掉", s && /学校的新内容/.test(s.html) && !/旧草稿/.test(s.html) && !(await js(`localStorage.getItem("zhgc_hw_draft:A1")`)), s && s.html);
  await open("old=" + encodeURIComponent("<div>学校的旧内容</div>"), draftOf("<div>我的草稿</div>", "<div>学校的旧内容</div>"));
  await sleep(500);
  s = await st();
  check("学校的内容没变：用草稿", s && /我的草稿/.test(s.html), s && s.html);
  await open("", draftOf("<div>新作业的草稿</div>", ""));
  s = await st();
  check("还没交过的作业（学校没有内容）：直接用草稿", s && /新作业的草稿/.test(s.html), s && s.html);
  await open("", `localStorage.setItem("zhgc_hw_draft:A1", "<div>以前格式的草稿</div>")`);
  check("以前只存了 HTML 的草稿也认", /以前格式的草稿/.test((await st()).html));

  // ---- 学校原页面：把我们写的带过去 ----
  await open();
  await type("带过去");
  await tap('[data-act="editmenu"]');
  await js(`${SR}.querySelector('.pop [data-g="original"]').click()`);
  await sleep(300);
  check("切到学校原页面：我们写的放进学校的编辑器", /带过去/.test(await js("window.__vm.content")), await js("window.__vm.content"));

  // ---- 引用：中间空行回车拆成两段 ----
  // （拼音输入：电脑上的无头 Chrome 用 Input.imeSetComposition 模拟时，引用里会多出拼音字母，但页面上元素多几个少几个结果就不一样，
  //  把我们的事件、样式全关掉也一样，纯输入框不会；手机上用真的拼音输入法没有这个问题。所以这里不测，代码里拼音输入期间什么都不碰）
  await open();
  await js(`(() => { const ed = ${ED}; ed.innerHTML = "<blockquote><div>甲</div><div><br></div><div>乙</div></blockquote>"; ed.focus(); const s = ${SR}.getSelection(); s.collapse(ed.querySelector("blockquote").children[1], 0); })()`);
  await sleep(100);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r", unmodifiedText: "\r" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await sleep(120);
  s = await st();
  check("引用中间的空行回车：拆成上下两个引用，中间一行正文", s && /^<blockquote><div>甲<\/div><\/blockquote><div><br><\/div><blockquote><div>乙<\/div><\/blockquote>$/.test(s.html), s && s.html);

  // ---- 打回 / 保存过的：读回以前的内容；学校要「保存」 ----
  await open("save=1&old=" + encodeURIComponent('<div>上次写的</div><div><b>第二行</b>&amp;</div><div><img src="https://ijx.cqpue.edu.cn/files/old.jpg" onerror="alert(1)"></div>'));
  await sleep(400);
  s = await st();
  check("以前的内容：带格式填回去，图片算已经传好", s && /上次写的/.test(s.html) && /<b>第二行<\/b>/.test(s.html) && s.imgs.join() === "done", s);
  check("以前内容里的脚本属性去掉了", s && !/onerror/.test(s.html), s && s.html);
  check("学校说要「保存」：按钮是保存", s && s.fabLabel === "保存" && s.fab === "亮", s);
  await tap(".send");
  const saved2 = await js("window.__saved[0]");
  check("原样交回去：旧图片地址还在", typeof saved2 === "string" && saved2.indexOf('<img src="https://ijx.cqpue.edu.cn/files/old.jpg" style="max-width:100%">') >= 0 && !/onerror/.test(saved2), saved2);

  // ---- 「用学校原来的页面」 ----
  await open();
  await tap('[data-act="editmenu"]');
  await js(`${SR}.querySelector('.pop [data-g="original"]').click()`);
  await sleep(900);
  check("「编辑」→ 学校原页面：撤掉，这次不再盖上", !(await js(`!!document.getElementById("zhgc-hw")`)));

  // ---- 不该换的 ----
  await open("atype=PREVIEW");
  check("预习：不换，还是学校原来的", !(await js(`!!document.getElementById("zhgc-hw")`)));
  await open("type=other");
  check("别处借用编辑器（不是交作业）：不换", !(await js(`!!document.getElementById("zhgc-hw")`)));

  // ---- 键盘（照 fluxdo）：点工具不动键盘；展开面板收起键盘，点 ⌄ 收起面板再还回来；选图片不要键盘 ----
  await open();
  const kbState = () => js(`({ im: ${ED}.getAttribute("inputmode"), kb: window.__kb.join() })`);
  // 假装键盘弹出 / 收起：可见区域矮 300px
  const fakeKb = (on) => js(`(() => { const real = window.__realVV || (window.__realVV = window.visualViewport);
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => (${on} ? { offsetTop: 0, height: innerHeight - 300, addEventListener() {} } : real) });
    dispatchEvent(new Event("resize")); })()`);
  const tapEd = () => js(`(() => { const ed = ${ED}; ed.focus(); ed.click(); })()`);
  let k = await kbState();
  check("键盘收着时正文是 inputmode=none（点按钮、程序里 focus 都不会叫出键盘）", k.im === "none" && k.kb === "", k);
  await tap('.qs [data-tool="bold"]');
  k = await kbState();
  check("键盘收着点工具：不动键盘", k.im === "none" && k.kb === "", k);
  await tapEd();
  k = await kbState();
  check("点正文：去掉 none，让 App 弹键盘", k.im === null && k.kb === "true", k);
  await fakeKb(true);
  await tap('.qs [data-tool="italic"]');
  k = await kbState();
  check("键盘开着点工具：还开着", k.im === null && k.kb === "true", k);
  await tap('[data-act="open"]');
  await sleep(400);
  k = await kbState();
  check("展开面板：收起键盘，正文还拿着焦点", k.im === "none" && k.kb === "true,false" && (await js(`${SR}.activeElement === ${ED}`)), k);
  await fakeKb(false);
  await tap('[data-act="close-panel"]');
  await sleep(400);
  k = await kbState();
  check("点 ⌄ 收起面板：之前开着的键盘还回来", k.im === null && k.kb === "true,false,true", k);
  await fakeKb(true);
  await tap('[data-act="open"]');
  await sleep(400);
  await fakeKb(false);
  await tap('.pbody .tile[data-tool="hr"]');
  await sleep(400);
  k = await kbState();
  check("在面板里选了工具：键盘不回来", k.im === "none" && k.kb === "true,false,true,false", k);
  await tapEd();
  await fakeKb(true);
  await fakeKb(false);
  check("键盘自己收起（按返回键）：设回 none", (await kbState()).im === "none");
  await tap('[data-act="open"]');
  await sleep(400);
  await tapEd();
  await sleep(400);
  k = await kbState();
  check("面板开着点正文：收起面板，弹键盘", k.im === null && /true$/.test(k.kb) && !(await js(`${SR}.querySelector(".card").classList.contains("open")`)), k);
  // 空白处（没选字）点粗体：打开；再点：关掉（以前每次都重设选区，浏览器忘了开着，第二下又打开）
  await open();
  const boldOn = () => js(`${SR}.querySelector('.qs [data-tool="bold"]').classList.contains("on")`);
  await tap('.qs [data-tool="bold"]');
  const bo1 = await boldOn();
  await tap('.qs [data-tool="bold"]');
  const bo2 = await boldOn();
  check("空白处点粗体：开；再点：关", bo1 === true && bo2 === false, { bo1, bo2 });
  await tap('.qs [data-tool="bold"]');
  await type("x");
  check("开着粗体打字：字是粗的", /<b>x<\/b>|font-weight: ?(bold|700)/.test((await st()).html), (await st()).html);

  // 链接小窗：输入框拿走焦点；关掉时焦点还给正文，键盘回到之前的样子
  await fakeKb(true);
  await tap('.qs [data-tool="link"]');
  await sleep(300);
  await tap('.pop [data-a="no"]');
  k = await kbState();
  check("键盘开着点「链接」再取消：焦点回到正文，键盘还开着", k.im === null && /true$/.test(k.kb) && (await js(`${SR}.activeElement === ${ED}`)), k);
  await fakeKb(false);
  await tap('.qs [data-tool="link"]');
  await sleep(300);
  await fakeKb(true); // 输入框弹出键盘
  await tap('.pop [data-a="no"]');
  k = await kbState();
  check("键盘收着点「链接」再取消：键盘收起来", k.im === "none" && /false$/.test(k.kb) && (await js(`${SR}.activeElement === ${ED}`)), k);
  await tapEd();
  await fakeKb(true);
  await tap('.qs [data-tool="image"]');
  k = await kbState();
  check("点「图片」：先收起键盘（选图、确认、上传都不要键盘）", k.im === "none" && /false$/.test(k.kb), k);
  await fakeKb(false);
  await setFiles([A]);
  await sleep(500);
  await tap('.layer [data-c="ok"]');
  await sleep(600);
  k = await kbState();
  check("传完图片：键盘还是收着", k.im === "none" && /false$/.test(k.kb), k);

  // ---- 离开页面 ----
  await open();
  check("打开时让 App 锁住外层滚动（键盘弹出后外层容器会抢网页的滑动）", JSON.stringify(await js("window.__lock")) === "[true]", await js("window.__lock"));
  await js(`location.hash = "#/home"`);
  check("离开提交页：我们的页面撤掉", await until(`!document.getElementById("zhgc-hw")`));
  check("离开时解开", JSON.stringify(await js("window.__lock")) === "[true,false]", await js("window.__lock"));
  await js(`location.hash = "#/mobEditor"`);
  check("再进来：又盖上", await until(`!!document.getElementById("zhgc-hw")`));
  check("页面没报错", errors.length === 0, errors);
} finally {
  try { chrome.kill(); } catch {}
  await Promise.race([chromeExited, sleep(3000)]);
  server.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
