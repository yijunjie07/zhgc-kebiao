// 本地预览服务器（只听本机）：node dev/serve.mjs [端口]
// 然后打开 http://127.0.0.1:<端口>/dev/schedule/preview.html（课表）
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.argv[2] || 18765);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".mjs": "application/javascript; charset=utf-8" };

http.createServer((req, res) => {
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
}).listen(PORT, "127.0.0.1", () => console.log(`课表预览：http://127.0.0.1:${PORT}/dev/schedule/preview.html`));
