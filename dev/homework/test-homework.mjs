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
      uploads.push({ auth: req.headers.authorization, name, type, size: body.length });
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
    await send("DOM.setFileInputFiles", { nodeId, files: paths });
  };
  // 打开假页面：先到 #/home，再进 #/mobEditor（这样「提交成功 → 返回上一页」能回到 #/home），然后像 App 一样注入 page.js
  let opened = 0;
  const open = async (qs = "") => {
    // 每次地址都不一样（n=…），不然只有 # 后面不同时浏览器不会真的重新加载
    await send("Page.navigate", { url: `http://ijx.cqpue.edu.cn:${PORT}/integration_platform/studentApp.html?n=${++opened}&${qs}#/home` });
    await sleep(600);
    await js(`localStorage.clear(); location.hash = "#/mobEditor"`);
    await js(PAGE_JS);
    await sleep(700);
  };

  await send("Emulation.setDeviceMetricsOverride", { width: 357, height: 700, deviceScaleFactor: 2, mobile: true });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("DOM.enable");

  const ED = `${SR}.querySelector(".ed")`;
  const st = () => js(`(() => { const h = document.getElementById("zhgc-hw"); if (!h) return null; const r = h.shadowRoot;
    const fab = r.querySelector(".fab"), ed = r.querySelector(".ed");
    return { title: r.querySelector(".ttl span").textContent, ctx: r.querySelector(".ctx .t").textContent, fab: fab.disabled ? "灰" : "亮",
      fabLabel: fab.getAttribute("aria-label"), stat: r.querySelector(".stat").textContent, empty: ed.classList.contains("empty"),
      html: ed.innerHTML, quick: [...r.querySelectorAll(".qs [data-tool]")].map((b) => b.getAttribute("data-tool")),
      imgs: [...ed.querySelectorAll(".zh-img")].map((w) => { const m = w.querySelector(".pm"); return m.style.display === "none" ? "done" : m.getAttribute("data-t"); }) }; })()`);
  const tap = (sel) => js(`(() => { const el = ${SR}.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
  const type = async (text) => {
    await js(`(() => { const ed = ${ED}; ed.focus(); const s = ${SR}.getSelection(); if (!(s.rangeCount && ed.contains(s.anchorNode))) { s.selectAllChildren(ed); s.collapseToEnd(); } })()`);
    await send("Input.insertText", { text });
    await sleep(150);
  };
  const BTN = `(() => { const h = document.getElementById("zhgc-hw"); return h && h.shadowRoot.querySelector(".fab"); })()`;

  // ---- 打开：盖上我们的编辑页 ----
  await open();
  let s = await st();
  check("进提交页：盖上我们的编辑页，标题「提交作业」，卡片上写作业名", s && s.title === "提交作业" && s.ctx === "学唱《立春》", s);
  check("什么都没写：发送是灰的，正文显示「写点什么吧…」，常用按钮是默认的", s && s.fab === "灰" && s.empty && s.quick.join() === "image,bold,italic,heading,ul,quote,link,undo", s);
  const look = await js(`(() => { const h = document.getElementById("zhgc-hw"), r = h.shadowRoot, b = h.getBoundingClientRect();
    const fab = r.querySelector(".fab").getBoundingClientRect(), card = r.querySelector(".card").getBoundingClientRect();
    return { pos: getComputedStyle(h).position, w: b.width, h: b.height, fab: Math.round(fab.width), cardBottom: Math.round(card.bottom), cardW: Math.round(card.width) }; })()`);
  check("样式生效：盖满整个页面，发送按钮是 52 的圆，工具卡片浮在底部", look && look.pos === "fixed" && look.w === 357 && look.h === 700 && look.fab === 52 && look.cardBottom === 688 && look.cardW === 333, look);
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
  check("「编辑」菜单：撤销、恢复、全选、复制、剪切、粘贴", grid.join() === "撤销,恢复,全选,复制,剪切,粘贴", grid);
  await shot("6-editmenu");
  await js(`${SR}.querySelector('.pop [data-g="undo"]').click()`);
  s = await st();
  check("点撤销：刚打的 X 没了", s && !/第X二行/.test(s.html) && /第二行/.test(s.html), s && s.html);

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
  await sleep(250);
  s = await st();
  check("选了三张：插进正文，发送变灰，写「上传中」", s && s.imgs.length === 3 && s.fab === "灰" && /^上传中 0\/3/.test(s.stat), s);
  check("同时只传两张，第三张写「等待」", s && s.imgs.filter((t) => t === "等待").length === 1 && s.imgs.filter((t) => /%$/.test(t)).length === 2, s && s.imgs);
  check("图片上的百分比、× 不算进字数（是画上去的，不是文字）", s && /字$/.test(s.stat) && !/[%×]/.test(await js(`${ED}.textContent`)), s && s.stat);
  await shot("2-uploading");
  check("全部传完", await until(`(() => { const b = ${BTN}; return b && !b.disabled; })()`), await st());
  s = await st();
  check("传完：图片上什么都不盖", s && s.imgs.join() === "done,done,done", s && s.imgs);
  check("上传带了登录凭证（cookie 里的）", uploads.length === 3 && uploads.every((u) => u.auth === "tok-123"), uploads);
  const big = uploads.find((u) => u.name.startsWith("big"));
  check("大照片先压缩成 JPEG 再传（名字改成 .jpg）", big && big.name === "big.jpg" && big.type === "image/jpeg" && big.size < fs.statSync(BIG).size, big);
  await shot("2b-done");

  // ---- 删一张、提交 ----
  await js(`${ED}.querySelector(".zh-img .px").click()`);
  s = await st();
  check("点图片上的 ×：删掉", s && s.imgs.length === 2, s && s.imgs);
  check("草稿存下来了（没交的内容）", await until(`!!localStorage.getItem("zhgc_hw_draft:A1")`, 3000));
  await tap(".fab");
  await sleep(100);
  check("点发送：转圈，不能再点", await js(`(() => { const b = ${BTN}; return b.disabled && !!b.querySelector(".spin"); })()`));
  const saved = await js("window.__saved[0]");
  check("交给学校页面的 saveEditor：带格式的正文 + 图片地址（按顺序），没有我们自己的东西",
    typeof saved === "string" && /font-weight: bold/.test(saved) && /<a href="http:\/\/example.com\/a">参考<\/a>/.test(saved) &&
      saved.indexOf('<img src="https://ijx.cqpue.edu.cn/files/2-b.png" style="max-width:100%">') > 0 &&
      saved.indexOf("3-big.jpg") > saved.indexOf("2-b.png") && !/zh-img|blob:|data-zh|contenteditable/.test(saved), saved);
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
  await tap('[data-act="more"]');
  await js(`[...${SR}.querySelectorAll(".pop .mi")].find((b) => b.textContent === "清空").click()`);
  await sleep(150);
  s = await st();
  check("「⋯」→ 清空", s && s.empty && s.fab === "灰", s);

  // ---- 上传失败、点图片重试 ----
  uploadDelay = 100;
  await open();
  await setFiles([BAD, A]);
  check("有一张没传上：红字写出来，发送是灰的", await until(`(() => { const r = document.getElementById("zhgc-hw").shadowRoot; return r.querySelector(".stat").textContent === "有 1 张没传上，点图片重试" && r.querySelector(".fab").disabled; })()`), await st());
  s = await st();
  check("没传上的那张写「重试」", s && s.imgs[0] === "重试" && s.imgs[1] === "done", s && s.imgs);
  await shot("9-fail");
  await js(`${ED}.querySelector(".zh-img").click()`);
  check("点它重试：传上了，可以发送", await until(`(() => { const b = ${BTN}; return b && !b.disabled; })()`), await st());

  // ---- 提交失败：按钮恢复 ----
  await open("fail=1");
  await type("只写字");
  await tap(".fab");
  check("提交失败（学校页面不转圈了、还停在这里）：发送恢复，可以再点", await until(`(() => { const b = ${BTN}; return b && !b.disabled && !b.querySelector(".spin"); })()`, 5000), await st());
  check("只写字也能交", /^<div>只写字<\/div>$|^只写字$/.test(await js("window.__saved[0]")), await js("window.__saved[0]"));

  // ---- 打回 / 保存过的：读回以前的内容；学校要「保存」 ----
  await open("save=1&old=" + encodeURIComponent('<div>上次写的</div><div><b>第二行</b>&amp;</div><div><img src="https://ijx.cqpue.edu.cn/files/old.jpg" onerror="alert(1)"></div>'));
  await sleep(400);
  s = await st();
  check("以前的内容：带格式填回去，图片算已经传好", s && /上次写的/.test(s.html) && /<b>第二行<\/b>/.test(s.html) && s.imgs.join() === "done", s);
  check("以前内容里的脚本属性去掉了", s && !/onerror/.test(s.html), s && s.html);
  check("学校说要「保存」：标题「保存作业」，按钮是保存", s && s.title === "保存作业" && s.fabLabel === "保存" && s.fab === "亮", s);
  await tap(".fab");
  const saved2 = await js("window.__saved[0]");
  check("原样交回去：旧图片地址还在", typeof saved2 === "string" && saved2.indexOf('<img src="https://ijx.cqpue.edu.cn/files/old.jpg" style="max-width:100%">') >= 0 && !/onerror/.test(saved2), saved2);

  // ---- 「用学校原来的页面」 ----
  await open();
  await tap('[data-act="more"]');
  await js(`[...${SR}.querySelectorAll(".pop .mi")].find((b) => b.textContent === "用学校原来的页面").click()`);
  await sleep(900);
  check("「⋯」→ 用学校原来的页面：撤掉，这次不再盖上", !(await js(`!!document.getElementById("zhgc-hw")`)));

  // ---- 不该换的 ----
  await open("atype=PREVIEW");
  check("预习：不换，还是学校原来的", !(await js(`!!document.getElementById("zhgc-hw")`)));
  await open("type=other");
  check("别处借用编辑器（不是交作业）：不换", !(await js(`!!document.getElementById("zhgc-hw")`)));

  // ---- 离开页面 ----
  await open();
  await js(`location.hash = "#/home"`);
  check("离开提交页：我们的页面撤掉", await until(`!document.getElementById("zhgc-hw")`));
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
