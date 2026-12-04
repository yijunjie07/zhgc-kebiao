// 测课表的 patch/features/schedule/app_week.js（插进 App webPage.js 标题事件的那段：打开课表时向学校校历要本周），用假的 uni / 请求跑。
// 链路：getComponentList 找"今日日程"卡片的 componentCode → todaySchedule（第N周）+ listTeachYearActionMonthly（本月周名）
// 用法：node dev/schedule/test-app-week.mjs
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// 跟 patch/apply.py 一样：去掉整行 // 注释
const src = fs.readFileSync(path.join(ROOT, "patch/features/schedule/app_week.js"), "utf8");
const snippet = src.split("\n").filter((l) => l.trim() && !l.trim().startsWith("//")).join("\n");
if (/\bfe\(/.test(snippet)) throw new Error("补丁代码不应该调用 fe()（会弹窗/清登录）");

const BASE = "https://app.example.edu.cn"; // 学校 App 服务器（占位，测试只看地址拼得对不对）
const RE = {
  getComponentList: BASE + "/business-center-front/cPortalInfo/getComponentList",
  todaySchedule: BASE + "/business-center-calendar/calendarTeachYear/todaySchedule",
  listTeachYearActionMonthly: BASE + "/business-center-calendar/calendarTeachYear/listTeachYearActionMonthly",
};

// routes: { 接口名: (params) => {statusCode, data} 或 {fail} }
async function run({ now, title = "学生课表查询（按学期）", stored = null, portal = JSON.stringify({ myPortal: { code: "P1", childPortalCode: "C1" } }), routes, patchOff = false }) {
  const fixed = new Date(now).getTime();
  const RealDate = Date;
  function FakeDate(...a) { return a.length ? new RealDate(...a) : new RealDate(fixed); }
  FakeDate.prototype = RealDate.prototype;
  FakeDate.now = () => fixed;
  const sent = [];
  const reqs = [];
  const storage = {
    base_url: BASE,
    _newOfficeHallApp_auth: JSON.stringify({ authInfo: { business_center_token: "BCT", auth_server_token: "AST", appSecret: "SEC" } }),
    _newOfficeHallApp_myPortal: portal,
  };
  if (stored) storage.__YHKJ_OFFICIAL_WK__ = stored;
  const ctx = {
    Date: FakeDate, Math, String, Array, JSON, Object, parseInt,
    setTimeout: (fn) => fn(),
    i: { name: "title", data: title },
    t: { $refs: { webViewRef: { receiveMsgFromNative: (m) => sent.push(m) } } },
    uni: {
      getStorageSync: (k) => storage[k] || "",
      setStorageSync: (k, v) => { storage[k] = v; },
      request: (o) => {
        reqs.push(o);
        const name = Object.keys(RE).find((k) => o.url === RE[k]);
        const res = name && routes[name] ? routes[name](o.data) : { statusCode: 404, data: "<html>404</html>" };
        res.fail ? o.fail({ errMsg: res.fail }) : o.success(res);
      },
    },
    re: RE,
    // 补丁开关（ZhgcSwitch）；不给 plus 的时候 importClass 会出错，当成开着
    plus: patchOff ? { android: { importClass: () => ({ enabled: () => false }), runtimeMainActivity: () => ({}) } } : undefined,
    Yi: (p) => Object.assign({}, p, { userType: "STUDENT" }),
    go: () => "NONCE",
    mo: (d, ts, nc, sec) => `SIGN(${Object.keys(d).sort().join("+")})`,
  };
  vm.runInNewContext(snippet, ctx);
  return { sent: [...new Set(sent)], stored: storage.__YHKJ_OFFICIAL_WK__, reqs };
}

let bad = 0;
function check(name, ok, detail = "") {
  if (!ok) bad++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : "\n    " + detail}`);
}
const weeks = (r) => [...new Set(r.sent.filter((m) => m.startsWith("__YHKJ_OFFICIAL_WK__:")).map((m) => m.split(":")[1]))];
const dbg = (r) => r.sent.filter((m) => m.startsWith("__YHKJ_DBG__:")).map((m) => m.slice(13));
const ok = (content) => ({ statusCode: 200, data: { code: "40001", content } });
const cards = (code) => () => ok({ indexCardList: [{ categoryCode: "NEWS_INFO", componentCode: "N1" }, { categoryCode: "TODAY_SCHEDULE", componentCode: code }] });

let r = await run({
  now: "2026-12-03T15:00",
  routes: {
    getComponentList: cards("SCH9"),
    todaySchedule: (p) => ok(p.componentCode === "SCH9" ? { week: "第14周", dayOfWeek: "星期四", calendarTypes: [] } : null),
    listTeachYearActionMonthly: (p) => ok(p.componentCode === "SCH9" ? { weekNames: ["第14周", "第15周", "第16周", "第17周", "第18周"] } : null),
  },
});
const urls = r.reqs.map((q) => q.url);
check("卡片列表走 front 服务，地址正确", urls[0] === RE.getComponentList, urls[0]);
check("卡片列表带门户代码", r.reqs[0].data.portalInfoCode === "P1" && r.reqs[0].data.portalInfoChildCode === "C1" && r.reqs[0].data.modeType === "APP", JSON.stringify(r.reqs[0].data));
check("日历接口地址正确（不是 …/undefined）", urls.includes(RE.todaySchedule) && urls.includes(RE.listTeachYearActionMonthly), JSON.stringify(urls));
check("用卡片的 componentCode 去问", r.reqs.slice(1).every((q) => q.data.componentCode === "SCH9"), JSON.stringify(r.reqs.map((q) => q.data)));
check("带登录信息和签名", r.reqs.every((q) => q.header.business_center_token === "BCT" && q.header.sign.startsWith("SIGN(")), JSON.stringify(r.reqs[0].header));
check("得到第14周", JSON.stringify(weeks(r)) === '["14"]', JSON.stringify(weeks(r)));
check("存进 storage", r.stored && r.stored.w === 14, JSON.stringify(r.stored));
check("诊断一路都有", ["title ok", "cards http 200", "schedule=SCH9", "today(card)", "week=第14周", "month(card)"].every((k) => dbg(r).some((m) => m.includes(k))), JSON.stringify(dbg(r)));
check("消息里没有会弄坏 javascript: 地址的字符", r.sent.every((m) => !/['"\\%#\r\n]/.test(m)), JSON.stringify(r.sent));

r = await run({
  now: "2026-12-17T09:00",
  routes: { getComponentList: cards("SCH9"), todaySchedule: () => ok({}), listTeachYearActionMonthly: () => ok({ weekNames: ["14", "15", "16", "17", "18"] }) },
});
check("todaySchedule 没给周次时，用本月周名（12月17日 → 16）", JSON.stringify(weeks(r)) === '["16"]', JSON.stringify(weeks(r)));

r = await run({
  now: "2026-12-03T15:00",
  routes: { getComponentList: () => ({ fail: "timeout" }), todaySchedule: (p) => ok(p.componentCode === "Wv2x421" ? { week: "第14周" } : {}), listTeachYearActionMonthly: () => ok({}) },
});
check("卡片列表失败 → 用默认代码 Wv2x421", r.reqs.slice(1).every((q) => q.data.componentCode === "Wv2x421") && JSON.stringify(weeks(r)) === '["14"]', JSON.stringify(r.reqs.map((q) => q.data)));
check("诊断里写了 default", dbg(r).some((m) => m.includes("today(default)")), JSON.stringify(dbg(r)));

r = await run({
  now: "2026-12-03T15:00", portal: { myPortal: { code: "P2", childPortalCode: "C2" } },
  routes: { getComponentList: cards("X"), todaySchedule: () => ok({ week: "第14周" }), listTeachYearActionMonthly: () => ok({}) },
});
check("门户存的是对象（不是字符串）也能读", r.reqs[0].data.portalInfoCode === "P2", JSON.stringify(r.reqs[0].data));

r = await run({
  now: "2026-12-03T15:00",
  routes: { getComponentList: cards("SCH9"), todaySchedule: () => ({ statusCode: 200, data: { code: "500", message: "参数错误" } }), listTeachYearActionMonthly: () => ({ fail: "timeout" }) },
});
check("都失败：不发周次，诊断里有错误", weeks(r).length === 0 && dbg(r).some((m) => m.includes("code 500 参数错误")) && dbg(r).some((m) => m.includes("fail timeout")), JSON.stringify(dbg(r)));

r = await run({ now: "2026-12-03T15:00", stored: { w: 13, ts: 1 }, routes: {} });
check("全失败时，照样发 storage 里存的周次", JSON.stringify(weeks(r)) === '["13"]', JSON.stringify(weeks(r)));

r = await run({ now: "2027-01-25T09:00", routes: { getComponentList: cards("S"), todaySchedule: () => ok({ week: "" }), listTeachYearActionMonthly: () => ok({ weekNames: ["第18周", "第19周", "", "", ""] }) } });
check("寒假：按最近一行往后推（22）", JSON.stringify(weeks(r)) === '["22"]', JSON.stringify(weeks(r)));

r = await run({ now: "2026-12-03T15:00", title: "教务系统首页", routes: { getComponentList: cards("S") } });
check("标题里没有“课表”就什么都不做", r.sent.length === 0 && r.reqs.length === 0, JSON.stringify(r.sent));

r = await run({ now: "2026-12-03T15:00", patchOff: true, routes: { getComponentList: cards("SCH9") } });
check("补丁开关关着：不向校历要周次，也不给网页发消息", r.reqs.length === 0 && r.sent.length === 0, JSON.stringify(r));

console.log(bad ? `\n${bad} 项失败` : "\n全部通过");
process.exit(bad ? 1 : 0);
