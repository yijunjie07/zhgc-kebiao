(function () {
  "use strict";

  var HOST_ID = "yhkj-kb-host";
  var ROOT_ID = "yhkj-kb-root";
  var FLOAT_ID = "yhkj-kb-float";
  var MODAL_ID = "yhkj-kb-modal";
  var STORAGE_KEY = "yhkj_kb_prefs_v4";
  var OLD_STORAGE_KEY = "yhkj_kb_prefs_v3";
  var DAY_MS = 86400000;

  // 作息表：PERIOD_TIMES[第几节] = [上课, 下课]
  var PERIOD_TIMES = [
    null,
    ["08:30", "09:15"], ["09:20", "10:05"], ["10:25", "11:10"], ["11:15", "12:00"],
    ["12:10", "12:55"], ["13:00", "13:45"],
    ["14:00", "14:45"], ["14:50", "15:35"], ["15:45", "16:30"], ["16:35", "17:20"],
    ["17:30", "18:15"], ["18:30", "19:15"], ["19:20", "20:05"]
  ];
  var PERIOD_COUNT = PERIOD_TIMES.length - 1;
  // 这几节下面画粗线，把上午 / 中午 / 下午 / 晚上分开
  var SECTION_ENDS = { 4: true, 6: true, 10: true };
  var ROW_PX = 58;
  var AXIS_PX = 32;
  var PULL_TRIGGER = 48; // 下拉超过这么多（px）松手就刷新
  var DAY_SHORT = ["", "一", "二", "三", "四", "五", "六", "日"];

  // 课程颜色：实色块配白字，按课程第一次出现的顺序分配
  var PALETTE = ["#4F7CD9", "#2F9C95", "#D9822B", "#8B6BD1", "#4C9A5B", "#D65A5A", "#3E8FC2", "#C9578F", "#B08A3E", "#6D7FCC"];

  var TYPE_MARKS = {
    "\u2605": "\u7406\u8BBA",
    "\u2606": "\u5B9E\u9A8C",
    "\u25C6": "\u4E0A\u673A",
    "\u25A0": "\u5B9E\u8DF5",
    "@": "\u7EBF\u4E0A",
    "&": "\u7EBF\u4E0B"
  };

  var DAY_NAMES = ["", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"];
  var DAY_FULL = ["", "\u661F\u671F\u4E00", "\u661F\u671F\u4E8C", "\u661F\u671F\u4E09", "\u661F\u671F\u56DB", "\u661F\u671F\u4E94", "\u661F\u671F\u516D", "\u661F\u671F\u65E5"];

  // 周次来源的显示名
  var SRC_LABEL = { manual: "手动设置", app: "App 校历", cal: "课表日历", api: "课表接口", legacy: "旧版设置" };

  if (window.__YHKJ_KB_PATCH_INIT__) {
    if (typeof window.__YHKJ_KB_RESCAN__ === "function") {
      window.__YHKJ_KB_RESCAN__();
    }
    return;
  }
  window.__YHKJ_KB_PATCH_INIT__ = true;

  var state = {
    active: false,
    showOriginal: false,
    selectedWeek: 1,
    userPickedWeek: false,
    userPickedSem: false,
    homeSemKey: "",
    showNonCurrent: false,
    courses: [],
    xhrCourses: null,
    xhrJsonMeta: "",
    rqazcSample: "",
    rqazcInfo: "",
    semesterText: "",
    // 第 1 周周一的日期（YYYY-MM-DD）
    anchors: { manual: {}, cal: {}, app: null, legacy: null },
    // 自动找学期（见 autoStep）：queue 要查的学期，probe 正在等结果的学期，sent 是不是自己发的查询
    auto: { done: false, queue: null, target: "", pageKey: "", probe: "", mode: "", since: 0, tries: 0, seen: false, waited: false, timer: null, relocs: 0, requeried: false, log: [] },
    // 发出去还没回来的课表请求数
    kbPending: 0,
    // 查过的学期有几门课："学年值|学期值" → 门数
    semCount: {},
    maxPeriod: PERIOD_COUNT,
    maxWeek: 20,
    origViewport: null,
    observer: null,
    scanTimer: null,
    touchStartX: 0,
    touchStartY: 0,
    lastHash: "",
    lastDay: "",
    lastDisplayCount: 0,
    appMsgLog: [],
    appDbgLog: [],
    xsxxSample: "",
    xqbzSample: "",
    lastRefresh: 0,
    refreshing: false,
    loading: false,
    loadingSince: 0,
    loadingTimer: null,
    sawXhr: false,
    startedAt: 0,
    colorMap: {},
    viewSemKey: "",
    pendingWeekReset: false,
    pingedApp: false,
    slotMap: {},
    shadow: null
  };

  // ---- 日期工具 ----
  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function startOfDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function addDays(d, n) {
    var x = startOfDay(d);
    x.setDate(x.getDate() + n);
    return x;
  }

  function mondayOf(d) {
    var wd = d.getDay();
    return addDays(d, wd === 0 ? -6 : 1 - wd);
  }

  function daysBetween(a, b) {
    return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
  }

  function ymd(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function parseYmd(s) {
    var m = String(s || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    return m ? new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)) : null;
  }

  function fmtMD(d) {
    return (d.getMonth() + 1) + "月" + d.getDate() + "日";
  }

  function fmtSlash(d) {
    return (d.getMonth() + 1) + "/" + d.getDate();
  }

  function getTodayWeekday() {
    var d = new Date().getDay();
    return d === 0 ? 7 : d;
  }

  // dateObj 那天是第 week 周 → 第 1 周周一是哪天
  function startFromWeek(dateObj, week) {
    return ymd(addDays(mondayOf(dateObj), -7 * (week - 1)));
  }

  // 第 1 周周一是 startYmd → dateObj 是第几周（开学前是 0 或负数）
  function weekOfDate(startYmd, dateObj) {
    var s = parseYmd(startYmd);
    if (!s) return null;
    return Math.floor(daysBetween(s, dateObj) / 7) + 1;
  }

  // ---- 本周是第几周 ----
  // 优先级：手动设置（按学期）> App 首页周次（只算当前学期）> 课表接口（按学期）> 旧版设置
  // 正在显示的学期：查询新学期时，数据回来之前还按原来的学期显示（周次、日期不乱跳）
  function semKey() {
    return state.viewSemKey || selectSemKey();
  }

  // 页面下拉框里选的学期（正在查询的那个）
  function selectSemKey() {
    var xnm = document.getElementById("xnm");
    var xqm = document.getElementById("xqm");
    if (xnm && xqm && xnm.value && xqm.value) return String(xnm.value) + "|" + String(xqm.value);
    return "_";
  }

  // 没手动切过学期，或者又切回了原来那个学期
  function isHomeTerm(k) {
    return !state.userPickedSem || k === state.homeSemKey;
  }

  // App 首页给的周次如果是很久以前的学期，就不用了
  function plausibleNow(startYmd) {
    var w = weekOfDate(startYmd, new Date());
    return w !== null && w >= -8 && w <= 30;
  }

  // ---- 学期 ----
  // 学期写成 { y: 学年开始那年, n: 第几学期 }，例如 2026-2027 第1学期 = { y: 2026, n: 1 }
  // 第 1 周周一在 7–12 月是第 1 学期，1–6 月是第 2 学期
  function termOfStart(startYmd) {
    var s = parseYmd(startYmd);
    if (!s) return null;
    return s.getMonth() >= 6 ? { y: s.getFullYear(), n: 1 } : { y: s.getFullYear() - 1, n: 2 };
  }

  // 只看日期：8 月到次年 1 月算第 1 学期，2–7 月算第 2 学期
  function termOfDate(d) {
    var m = d.getMonth() + 1;
    var y = d.getFullYear();
    if (m >= 8) return { y: y, n: 1 };
    if (m === 1) return { y: y - 1, n: 1 };
    return { y: y - 1, n: 2 };
  }

  function prevTerm(t) {
    return t.n === 2 ? { y: t.y, n: 1 } : { y: t.y - 1, n: 2 };
  }

  // 现在是哪个学期：App 校历给的周次还在学期里就按它，否则按日期
  function currentTerm() {
    var app = state.anchors.app;
    if (app && app.start) {
      var w = weekOfDate(app.start, new Date());
      if (w !== null && w >= -6 && w <= 24) return termOfStart(app.start);
    }
    return termOfDate(new Date());
  }

  // 学期 → 下拉框里的 "学年值|学期值"；下拉框里没有这个学期就是 null
  function termKey(t) {
    var xnm = document.getElementById("xnm");
    var xqm = document.getElementById("xqm");
    if (!t || !xnm || !xqm) return null;
    var yv = null;
    var qv = null;
    for (var i = 0; i < xnm.options.length; i++) {
      var yo = xnm.options[i];
      var yov = String(yo.value || "").trim();
      if (yov && (yov === String(t.y) || String(yo.text || "").trim().indexOf(t.y + "-") === 0)) { yv = yov; break; }
    }
    for (var j = 0; j < xqm.options.length; j++) {
      var qo = xqm.options[j];
      var qt = String(qo.text || "").replace(/\s+/g, "");
      if (qo.value && (qt === String(t.n) || qt === "第" + t.n + "学期")) { qv = String(qo.value); break; }
    }
    // 正方的学期值：第 1 学期是 3，第 2 学期是 12
    var std = t.n === 1 ? "3" : "12";
    if (qv === null && hasOption(xqm, std)) qv = std;
    return yv && qv ? yv + "|" + qv : null;
  }

  // "第 1 周周一是哪天"只用在它自己那个学期上
  function anchorFits(startYmd, k) {
    var tk = termKey(termOfStart(startYmd));
    if (tk) return tk === k;
    // 认不出学期下拉框：没手动换过学期、日期也说得过去才用
    return isHomeTerm(k) && plausibleNow(startYmd);
  }

  function resolveAnchor() {
    var k = semKey();
    var a = state.anchors;
    if (a.manual[k]) return { start: a.manual[k], src: "manual" };
    if (a.app && a.app.start && anchorFits(a.app.start, k)) return { start: a.app.start, src: "app" };
    if (a.cal[k] && a.cal[k].start) return { start: a.cal[k].start, src: a.cal[k].src || "cal" };
    if (a.legacy && anchorFits(a.legacy, k)) return { start: a.legacy, src: "legacy" };
    return null;
  }

  function currentWeek() {
    var an = resolveAnchor();
    return an ? weekOfDate(an.start, new Date()) : null;
  }

  function weekMonday(w) {
    var an = resolveAnchor();
    var s = an ? parseYmd(an.start) : null;
    return s ? addDays(s, 7 * (w - 1)) : null;
  }

  function termPhase(cw) {
    if (cw === null || cw === undefined) return "unknown";
    if (cw < 1) return "before";
    if (cw > state.maxWeek) return "after";
    return "in";
  }

  function weekStatusText() {
    var an = resolveAnchor();
    var cw = currentWeek();
    var ph = termPhase(cw);
    if (ph === "unknown") return "还没设置本周";
    var s = ph === "in" ? "本周是第" + cw + "周" : (ph === "before" ? "还没开学" : "本学期已结束");
    return s + " · " + (SRC_LABEL[an.src] || an.src);
  }

  function hasCoursesInWeek(w) {
    for (var i = 0; i < state.courses.length; i++) {
      if (isInWeek(state.courses[i], w)) return true;
    }
    return false;
  }

  function firstCourseWeek(fromWeek) {
    for (var w = Math.max(1, fromWeek); w <= state.maxWeek; w++) {
      if (hasCoursesInWeek(w)) return w;
    }
    return null;
  }

  function lastCourseWeek() {
    for (var w = state.maxWeek; w >= 1; w--) {
      if (hasCoursesInWeek(w)) return w;
    }
    return null;
  }

  // 自动显示哪一周：本周；学期结束了显示最后一个有课的周；开学前或不知道本周，显示第一个有课的周
  function autoWeek() {
    var cw = currentWeek();
    if (cw !== null && cw >= 1 && cw <= state.maxWeek) return cw;
    if (cw !== null && cw > state.maxWeek) return lastCourseWeek() || state.maxWeek;
    return firstCourseWeek(1) || 1;
  }

  function onAnchorChanged() {
    savePrefs();
    if (!state.userPickedWeek) state.selectedWeek = autoWeek();
    relocateIfNeeded();
    if (qShadow("#" + ROOT_ID)) render();
  }

  function setManualWeek(w) {
    state.anchors.manual[semKey()] = startFromWeek(new Date(), w);
    state.userPickedWeek = false;
    onAnchorChanged();
  }

  function clearManualWeek() {
    delete state.anchors.manual[semKey()];
    state.userPickedWeek = false;
    onAnchorChanged();
  }

  function goWeek(w) {
    w = Math.max(1, Math.min(state.maxWeek, w));
    state.userPickedWeek = true;
    if (w === state.selectedWeek) return;
    state.selectedWeek = w;
    render();
  }

  function goCurrentWeek() {
    state.userPickedWeek = false;
    state.selectedWeek = autoWeek();
    render();
  }

  // ---- 设置存储 ----
  function loadPrefs() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (e) {}
    if (p && typeof p === "object") {
      if (p.manual && typeof p.manual === "object") state.anchors.manual = p.manual;
      if (p.cal && typeof p.cal === "object") state.anchors.cal = p.cal;
      if (p.app && p.app.start) state.anchors.app = p.app;
      if (p.legacy) state.anchors.legacy = String(p.legacy);
      if (typeof p.showNonCurrent === "boolean") state.showNonCurrent = p.showNonCurrent;
      if (p.lastRefresh) state.lastRefresh = Number(p.lastRefresh) || 0;
      return;
    }
    // 从旧版（v3）迁移：旧版存的是"某个周一是第几周"
    try {
      var old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY) || "null");
      if (old && typeof old === "object") {
        if (old.anchorMondayMs && old.anchorWeek) state.anchors.legacy = startFromWeek(new Date(old.anchorMondayMs), old.anchorWeek);
        if (typeof old.showNonCurrent === "boolean") state.showNonCurrent = old.showNonCurrent;
        savePrefs();
      }
    } catch (e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        manual: state.anchors.manual,
        cal: state.anchors.cal,
        app: state.anchors.app,
        legacy: state.anchors.legacy,
        showNonCurrent: state.showNonCurrent,
        lastRefresh: state.lastRefresh
      }));
    } catch (e) {}
  }

  // App 首页的"今日日程"卡片会存下"第N周"和当时的时间，打开课表页时传进来：
  //   "__YHKJ_OFFICIAL_WK__:<周次>:<时间戳毫秒>"（旧版 App 没有时间戳）
  function installNativeMsgHook() {
    if (window.__YHKJ_NATIVE_MSG_HOOKED__) return;
    window.__YHKJ_NATIVE_MSG_HOOKED__ = true;
    var prev = window.receiveMsgFromNative;
    window.receiveMsgFromNative = function (msg) {
      try {
        var s = String(msg || "");
        if (s.indexOf("__YHKJ_DBG__:") === 0) {
          var dm = s.slice(13);
          if (state.appDbgLog.indexOf(dm) === -1) {
            state.appDbgLog.push(dm);
            if (state.appDbgLog.length > 6) state.appDbgLog.shift();
            if (qShadow("#" + ROOT_ID) && termPhase(currentWeek()) === "unknown") render();
          }
          return;
        }
        if (s.indexOf("__YHKJ_OFFICIAL_WK__:") === 0) {
          var nowD = new Date();
          state.appMsgLog.push(pad2(nowD.getHours()) + ":" + pad2(nowD.getMinutes()) + ":" + pad2(nowD.getSeconds()) + " " + s.slice(21));
          if (state.appMsgLog.length > 4) state.appMsgLog.shift();
          var parts = s.split(":");
          var wk = parseInt(parts[1], 10);
          var ts = parseInt(parts[2], 10);
          if (wk >= 1 && wk <= 30) {
            var at = ts > 0 ? new Date(ts) : new Date();
            state.anchors.app = { start: startFromWeek(at, wk), week: wk, at: ymd(at) };
            onAnchorChanged();
          }
          return;
        }
      } catch (e) {}
      if (typeof prev === "function") return prev.apply(this, arguments);
    };
  }

  // App 只在网页标题变化、而且标题里有"课表"时才发周次过来。消息可能在脚本注入前就到了，
  // 所以注入后如果今天还没收到过，就给标题末尾加 / 去掉一个看不见的字符，让 App 再发一次。
  function requestWeekFromApp(force) {
    if (state.pingedApp && !force) return;
    var app = state.anchors.app;
    if (!force && app && app.at === ymd(new Date())) return;
    state.pingedApp = true;
    try {
      var t = String(document.title || "");
      if (t.indexOf("课表") === -1) return;
      document.title = t.charAt(t.length - 1) === "\u200B" ? t.slice(0, -1) : t + "\u200B";
    } catch (e) {}
    // 10 秒后还没有任何回应，就在提示条里写出来
    setTimeout(function () {
      if (!state.appDbgLog.length && qShadow("#" + ROOT_ID) && termPhase(currentWeek()) === "unknown") render();
    }, 10000);
  }

  // ---- 刷新 ----
  function markRefreshed() {
    state.lastRefresh = Date.now();
    savePrefs();
  }

  function refreshText() {
    if (!state.lastRefresh) return "";
    var d = new Date(state.lastRefresh);
    var hm = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    return (ymd(d) === ymd(new Date()) ? hm : pad2(d.getMonth() + 1) + "-" + pad2(d.getDate())) + " 更新";
  }

  // 查询教务时先留着旧课表，转圈；新数据回来再整体换掉，12 秒没回来就停止转圈
  function startLoading() {
    state.loading = true;
    state.loadingSince = Date.now();
    clearTimeout(state.loadingTimer);
    state.loadingTimer = setTimeout(function () { finishLoading(); }, 12000);
    if (qShadow("#" + ROOT_ID)) render();
  }

  function finishLoading(skipRender) {
    if (!state.loading) return;
    state.loading = false;
    clearTimeout(state.loadingTimer);
    state.refreshing = false;
    if (!skipRender && qShadow("#" + ROOT_ID)) render();
  }

  function doRefresh() {
    if (state.refreshing) return;
    state.refreshing = true;
    // 刷新时回到本周
    state.userPickedWeek = false;
    state.selectedWeek = autoWeek();
    requestWeekFromApp(true);
    clickOriginalQuery();
  }

  function hasOption(sel, v) {
    for (var i = 0; i < sel.options.length; i++) {
      if (String(sel.options[i].value) === String(v)) return true;
    }
    return false;
  }

  function hashString(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function getPaletteIndex(name) {
    return hashString(name || "course") % PALETTE.length;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseWeeks(raw) {
    var set = {};
    var text = String(raw || "")
      .replace(/[（(]\s*\d+(?:\s*[-~—–至]\s*\d+)?\s*\u8282\s*[）)]/g, "")
      .replace(/\s+/g, "");
    if (!text) return set;
    var parts = text.split(/[,，、;；]/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p) continue;
      var odd = p.indexOf("\u5355") !== -1;
      var even = p.indexOf("\u53CC") !== -1;
      var mRange = p.match(/(\d+)\s*[-~—–至]\s*(\d+)/);
      if (mRange) {
        var a = parseInt(mRange[1], 10);
        var b = parseInt(mRange[2], 10);
        if (a > b) { var tmp = a; a = b; b = tmp; }
        for (var w = a; w <= b && w <= 30; w++) {
          if (odd && w % 2 === 0) continue;
          if (even && w % 2 !== 0) continue;
          set[w] = true;
        }
      } else {
        var mSingle = p.match(/(\d+)/);
        if (mSingle) {
          var sw = parseInt(mSingle[1], 10);
          if (sw >= 1 && sw <= 30) set[sw] = true;
        }
      }
    }
    return set;
  }

  function getMaxWeekFromSet(set) {
    var mx = 0;
    for (var k in set) {
      if (Object.prototype.hasOwnProperty.call(set, k)) {
        var n = parseInt(k, 10);
        if (n > mx) mx = n;
      }
    }
    return mx;
  }

  function isInWeek(course, weekNum) {
    if (!weekNum || weekNum <= 0) return true;
    var keys = Object.keys(course.weeksSet || {});
    if (keys.length === 0) return true;
    return !!course.weeksSet[weekNum];
  }

  function splitTypeMarks(rawName) {
    var name = String(rawName || "").trim();
    var types = [];
    for (var sym in TYPE_MARKS) {
      if (Object.prototype.hasOwnProperty.call(TYPE_MARKS, sym)) {
        if (name.indexOf(sym) !== -1) {
          types.push(TYPE_MARKS[sym]);
          name = name.split(sym).join("");
        }
      }
    }
    name = name.replace(/\s+/g, " ").trim();
    return { cleanName: name || rawName, types: types };
  }

  // ---- Page detection ----
  function findScheduleTable(doc) {
    if (!doc) return null;
    var t = doc.getElementById("kbgrid_table_0") || doc.querySelector("table[id^='kbgrid_table']");
    if (t) return t;
    var tables = doc.querySelectorAll("table");
    for (var i = 0; i < tables.length; i++) {
      var txt = (tables[i].innerText || "").slice(0, 400);
      if (txt.indexOf("\u661F\u671F\u4E00") !== -1 && txt.indexOf("\u661F\u671F\u4E8C") !== -1 && (txt.indexOf("\u8282\u6B21") !== -1 || txt.indexOf("\u65F6\u95F4\u6BB5") !== -1)) {
        return tables[i];
      }
    }
    return null;
  }

  function isSchedulePage() {
    var href = String(location.href || "");
    var title = String(document.title || "");
    if (/xskbcx|kbcx|kbgrid/i.test(href)) return true;
    if (title.indexOf("\u8BFE\u8868") !== -1) return true;
    if (findScheduleTable(document)) return true;
    var bodyTxt = (document.body && document.body.innerText || "").slice(0, 800);
    if (bodyTxt.indexOf("\u5B66\u751F\u8BFE\u8868\u67E5\u8BE2") !== -1 || bodyTxt.indexOf("\u7684\u8BFE\u8868") !== -1) return true;
    return false;
  }

  // ---- Data Extraction: XHR Hook ----
  function parseZfJsonKbList(kbList) {
    if (!Array.isArray(kbList)) return [];
    var out = [];
    for (var i = 0; i < kbList.length; i++) {
      var it = kbList[i];
      if (!it) continue;
      var day = parseInt(it.xqj, 10);
      if (!day || day < 1 || day > 7) continue;
      var jcs = String(it.jcs || it.jcor || "");
      var m = jcs.match(/(\d+)(?:\s*[-~]\s*(\d+))?/);
      var start = m ? parseInt(m[1], 10) : 1;
      var end = m && m[2] ? parseInt(m[2], 10) : start;
      var nameInfo = splitTypeMarks(it.kcmc || "\u672A\u547D\u540D\u8BFE\u7A0B");
      var weeksRaw = String(it.zcd || "").trim();
      var extra = [];
      if (it.jxbmc) extra.push("\u6559\u5B66\u73ED: " + it.jxbmc);
      if (it.kcxz) extra.push("\u6027\u8D28: " + it.kcxz);
      if (it.xf) extra.push("\u5B66\u5206: " + it.xf);
      if (it.khfsmc) extra.push("\u8003\u6838: " + it.khfsmc);
      if (it.xqmc) extra.push("\u6821\u533A: " + it.xqmc);
      out.push({
        name: nameInfo.cleanName,
        rawName: it.kcmc || "",
        types: nameInfo.types,
        day: day,
        start: start,
        end: end,
        weeksRaw: weeksRaw,
        weeksSet: parseWeeks(weeksRaw),
        room: String(it.cdmc || "").trim(),
        teacher: String(it.xm || "").trim(),
        extra: extra
      });
    }
    return out;
  }

  // rqazcList 里每条大概是 { 日期, 周次 }：用每条算出"第 1 周周一"，取票数最多的
  function startFromRqazcList(list) {
    if (!Array.isArray(list) || list.length === 0) return null;
    try { state.rqazcSample = JSON.stringify(list[0]).slice(0, 180); } catch (e) {}
    var votes = {};
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || typeof it !== "object") continue;
      var date = null;
      var wk = null;
      for (var k in it) {
        if (!Object.prototype.hasOwnProperty.call(it, k)) continue;
        var v = String(it[k] == null ? "" : it[k]).trim();
        if (!v) continue;
        var dm = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
        if (dm && !date) date = new Date(parseInt(dm[1], 10), parseInt(dm[2], 10) - 1, parseInt(dm[3], 10));
        if (wk === null && /zc/i.test(k)) {
          var wm = v.match(/^\D*(\d{1,2})\D*$/);
          if (wm) {
            var n = parseInt(wm[1], 10);
            if (n >= 1 && n <= 30) wk = n;
          }
        }
      }
      if (date && wk) {
        var s = startFromWeek(date, wk);
        votes[s] = (votes[s] || 0) + 1;
        if (!best || votes[s] > votes[best]) best = s;
      }
    }
    state.rqazcInfo = best ? best + "（" + votes[best] + "/" + list.length + " 条）" : "没认出日期和周次";
    return best;
  }

  function installXhrHook() {
    if (window.__YHKJ_XHR_HOOKED__) return;
    window.__YHKJ_XHR_HOOKED__ = true;
    var origOpen = XMLHttpRequest.prototype.open;
    var origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__yhkjUrl = String(url || "");
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (body) {
      var xhr = this;
      if (xhr.__yhkjUrl && /kb|xskbcx|xsgrkb/i.test(xhr.__yhkjUrl)) {
        var key = reqSemKey(xhr.__yhkjUrl, body);
        xhr.addEventListener("load", function () {
          try {
            if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
              var json = JSON.parse(xhr.responseText);
              if (json && Array.isArray(json.kbList)) handleKbJson(json, key);
            }
          } catch (e) {}
        });
        xhr.addEventListener("loadend", function () { state.kbPending--; });
        onKbSend(key);
        try {
          return origSend.apply(this, arguments);
        } catch (err) {
          state.kbPending--;
          throw err;
        }
      }
      return origSend.apply(this, arguments);
    };
  }

  // 这次请求查的是哪个学期：正方把 xnm、xqm 放在 POST 请求体里；找不到就按发请求时下拉框选的
  function reqSemKey(url, body) {
    var s = String(url || "").split("?")[1] || "";
    try {
      if (typeof body === "string") s += "&" + body;
      else if (body && typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) s += "&" + body.toString();
      else if (body && typeof FormData !== "undefined" && body instanceof FormData) s += "&xnm=" + (body.get("xnm") || "") + "&xqm=" + (body.get("xqm") || "");
    } catch (e) {}
    var y = s.match(/(?:^|&)xnm=([^&]+)/);
    var q = s.match(/(?:^|&)xqm=([^&]+)/);
    var xnm = document.getElementById("xnm");
    var xqm = document.getElementById("xqm");
    if (y && q && xnm && xqm) {
      try {
        var yv = decodeURIComponent(y[1]);
        var qv = decodeURIComponent(q[1]);
        // 跟下拉框的值对得上才用
        if (hasOption(xnm, yv) && hasOption(xqm, qv)) return yv + "|" + qv;
      } catch (e) {}
    }
    return selectSemKey();
  }

  function handleKbJson(json, reqKey) {
    var courses = parseZfJsonKbList(json.kbList);
    var k = reqKey || selectSemKey();
    state.sawXhr = true;
    // 下拉框已经换成别的学期了：这次返回的不显示，只记下这学期有没有课
    if (k !== selectSemKey()) {
      autoLog("返回 " + k + " " + courses.length + " 门（不是当前学期，不显示）");
      onSemResult(k, courses.length);
      return;
    }
    autoLog("返回 " + k + " " + courses.length + " 门");
    state.xhrCourses = courses;
    markRefreshed();
    try {
      var ks = Object.keys(json);
      var metaKs = [];
      for (var ki = 0; ki < ks.length; ki++) {
        if (ks[ki] !== "kbList" && ks[ki] !== "sjkList") metaKs.push(ks[ki]);
      }
      state.xhrJsonMeta = metaKs.join(",");
    } catch (e) {}
    try { state.xsxxSample = JSON.stringify(json.xsxx || null).slice(0, 400); } catch (e) {}
    try { state.xqbzSample = JSON.stringify(json.xqbzxxszList || null).slice(0, 300); } catch (e) {}
    state.semesterText = "";
    if (json.xsxx && json.xsxx.XNMC) {
      state.semesterText = json.xsxx.XNMC + " 第" + (json.xsxx.XQMMC || "") + "学期";
    }
    var calStart = startFromRqazcList(json.rqazcList);
    if (calStart) {
      state.anchors.cal[k] = { start: calStart, src: "cal" };
      savePrefs();
    } else {
      var jwWk = parseInt(json.djz || json.dqzc || json.zc || (json.xsxx && (json.xsxx.DJZ || json.xsxx.DQZC)) || "", 10);
      var prev = state.anchors.cal[k];
      if (jwWk >= 1 && jwWk <= 25 && !(prev && prev.src === "cal")) {
        state.anchors.cal[k] = { start: startFromWeek(new Date(), jwWk), src: "api" };
        savePrefs();
      }
    }
    // 等教务页面自己也处理完这次返回，再把学期、课程、周次一起换掉
    setTimeout(function () {
      // 自动找学期时这学期没课，会接着去查下一个：先别换，继续转圈
      onSemResult(k, courses.length);
      if (state.auto.probe && state.auto.mode !== "wait" && state.auto.probe !== k) return;
      finishLoading(true);
      state.viewSemKey = selectSemKey();
      if (state.pendingWeekReset) {
        state.pendingWeekReset = false;
        state.userPickedWeek = false;
      }
      state.lastHash = "";
      refreshFromPage();
    }, 80);
  }

  // ---- Data Extraction: DOM Parser ----
  function parseCourseBlock(el, fallbackDay, fallbackPeriod) {
    var rawText = (el.innerText || el.textContent || "").trim();
    if (!rawText) return null;
    var rawLines = rawText.split(/\r?\n/);
    var lines = [];
    for (var li = 0; li < rawLines.length; li++) {
      var trimmed = rawLines[li].trim();
      if (trimmed) lines.push(trimmed);
    }
    if (lines.length === 0) return null;

    var titleEl = el.querySelector(".title, span.title, b, strong");
    var rawName = "";
    if (titleEl) {
      var tt = (titleEl.innerText || titleEl.textContent || "").trim();
      if (tt && tt.indexOf("\n") === -1 && tt.length <= 45) rawName = tt;
    }
    if (!rawName) rawName = lines[0];

    var start = fallbackPeriod || 1;
    var end = start;
    var weeksRaw = "";
    var room = "";
    var teacher = "";
    var extra = [];
    var periodLineIdx = -1;

    var pNodes = el.querySelectorAll("p");
    if (pNodes.length > 0) {
      for (var i = 0; i < pNodes.length; i++) {
        var p = pNodes[i];
        var pTxt = (p.innerText || p.textContent || "").replace(/\s+/g, " ").trim();
        if (!pTxt) continue;
        var spanIcon = p.querySelector("span[title], i[title], span[class*='glyphicon'], i[class*='glyphicon']");
        var iconTitle = spanIcon ? (spanIcon.getAttribute("title") || "") : "";
        var iconCls = spanIcon ? (spanIcon.className || "") : "";
        var mPeriod = pTxt.match(/[（(]\s*(\d+)(?:\s*[-~—–]\s*(\d+))?\s*\u8282\s*[）)]\s*([\s\S]*)/);
        if (mPeriod || iconTitle.indexOf("\u8282") !== -1 || iconTitle.indexOf("\u5468") !== -1 || iconCls.indexOf("time") !== -1) {
          if (mPeriod) {
            start = parseInt(mPeriod[1], 10);
            end = mPeriod[2] ? parseInt(mPeriod[2], 10) : start;
            weeksRaw = (mPeriod[3] || "").trim();
          } else {
            weeksRaw = pTxt;
          }
          continue;
        }
        if (iconTitle.indexOf("\u5730\u70B9") !== -1 || iconTitle.indexOf("\u6559\u5BA4") !== -1 || iconCls.indexOf("map-marker") !== -1) {
          room = pTxt;
          continue;
        }
        if (iconTitle.indexOf("\u6559\u5E08") !== -1 || iconTitle.indexOf("\u8001\u5E08") !== -1 || iconCls.indexOf("user") !== -1) {
          teacher = pTxt;
          continue;
        }
        if (pTxt !== rawName) extra.push(pTxt);
      }
    }

    var joinedFlat = rawText.replace(/\r?\n/g, " ");
    for (var j = 0; j < lines.length; j++) {
      var ln = lines[j];
      var mp = ln.match(/[（(]\s*(\d+)(?:\s*[-~—–]\s*(\d+))?\s*\u8282\s*[）)]\s*(.*)/);
      if (mp) {
        if (!weeksRaw) {
          start = parseInt(mp[1], 10);
          end = mp[2] ? parseInt(mp[2], 10) : start;
          weeksRaw = (mp[3] || "").trim();
        }
        periodLineIdx = j;
        break;
      }
    }
    if (!weeksRaw) {
      var mpFlat = joinedFlat.match(/[（(]\s*(\d+)(?:\s*[-~—–]\s*(\d+))?\s*\u8282\s*[）)]\s*([^\s]+(?:\u5468(?:\([单双]\)|\（[单双]\）)?(?:[,，][^\s]+)*)?)/);
      if (mpFlat) {
        start = parseInt(mpFlat[1], 10);
        end = mpFlat[2] ? parseInt(mpFlat[2], 10) : start;
        weeksRaw = (mpFlat[3] || "").trim();
      }
    }
    if (!room && periodLineIdx >= 0 && lines[periodLineIdx + 1]) room = lines[periodLineIdx + 1];
    if (!teacher && periodLineIdx >= 0 && lines[periodLineIdx + 2]) teacher = lines[periodLineIdx + 2];
    if (extra.length === 0 && periodLineIdx >= 0) {
      for (var k = periodLineIdx + 3; k < lines.length; k++) extra.push(lines[k]);
    }
    var cleanExtra = [];
    for (var ei = 0; ei < extra.length; ei++) {
      var ex = extra[ei];
      if (ex && ex !== room && ex !== teacher && ex !== rawName) cleanExtra.push(ex);
    }
    extra = cleanExtra;

    var nameInfo = splitTypeMarks(rawName);
    return {
      name: nameInfo.cleanName,
      rawName: rawName,
      types: nameInfo.types,
      day: fallbackDay,
      start: start,
      end: end >= start ? end : start,
      weeksRaw: weeksRaw,
      weeksSet: parseWeeks(weeksRaw),
      room: room,
      teacher: teacher,
      extra: extra
    };
  }

  function parseTableDom(table) {
    var courses = [];
    if (!table) return courses;

    var colToDay = {};
    var rows = table.querySelectorAll("tr");
    var headerRowIdx = 0;
    for (var hr = 0; hr < Math.min(rows.length, 6); hr++) {
      var hdrCells = rows[hr].querySelectorAll("th, td");
      var foundMap = {};
      var foundCount = 0;
      var colIdx = 0;
      for (var h = 0; h < hdrCells.length; h++) {
        var cTxt = (hdrCells[h].innerText || "").replace(/\s+/g, "");
        var cSpan = parseInt(hdrCells[h].getAttribute("colspan") || "1", 10) || 1;
        for (var d = 1; d <= 7; d++) {
          if (cTxt.indexOf(DAY_FULL[d]) !== -1 || cTxt.indexOf(DAY_NAMES[d]) !== -1) {
            foundMap[colIdx] = d;
            foundCount++;
            break;
          }
        }
        colIdx += cSpan;
      }
      if (foundCount >= 5) {
        colToDay = foundMap;
        headerRowIdx = hr;
        break;
      }
    }

    var occupied = [];
    for (var r = headerRowIdx + 1; r < rows.length; r++) {
      if (!occupied[r]) occupied[r] = {};
      var cells = rows[r].querySelectorAll("td, th");
      var cPtr = 0;
      var rowPeriod = null;

      for (var c = 0; c < cells.length; c++) {
        while (occupied[r][cPtr]) cPtr++;
        var cell = cells[c];
        var rs = parseInt(cell.getAttribute("rowspan") || "1", 10) || 1;
        var cs = parseInt(cell.getAttribute("colspan") || "1", 10) || 1;
        for (var rr = r; rr < r + rs; rr++) {
          if (!occupied[rr]) occupied[rr] = {};
          for (var cc = cPtr; cc < cPtr + cs; cc++) occupied[rr][cc] = true;
        }

        var cellId = cell.getAttribute("id") || "";
        var idMatch = cellId.match(/^([1-7])-(\d+)$/);
        var day = colToDay[cPtr] || (idMatch ? parseInt(idMatch[1], 10) : 0);
        var period = rowPeriod || (idMatch ? parseInt(idMatch[2], 10) : null);

        if (!day) {
          var plain = (cell.innerText || "").trim();
          if (/^\d{1,2}$/.test(plain)) rowPeriod = parseInt(plain, 10);
          cPtr += cs;
          continue;
        }

        var blocks = cell.querySelectorAll(".timetable_con");
        if (blocks.length > 0) {
          for (var b = 0; b < blocks.length; b++) {
            var parsed = parseCourseBlock(blocks[b], day, period || r);
            if (parsed) courses.push(parsed);
          }
        } else {
          var divs = cell.children;
          var foundChild = false;
          for (var dv = 0; dv < divs.length; dv++) {
            if ((divs[dv].innerText || "").trim().length > 2) {
              var p2 = parseCourseBlock(divs[dv], day, period || r);
              if (p2) { courses.push(p2); foundChild = true; }
            }
          }
          if (!foundChild && (cell.innerText || "").trim().length > 2) {
            var p3 = parseCourseBlock(cell, day, period || r);
            if (p3) courses.push(p3);
          }
        }
        cPtr += cs;
      }
    }
    return courses;
  }

  function dedupeCourses(list) {
    var seen = {};
    var res = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var key = [c.day, c.start, c.end, c.name, c.weeksRaw, c.room].join("|");
      if (!seen[key]) {
        seen[key] = true;
        res.push(c);
      }
    }
    return res;
  }

  function optionText(sel, v) {
    for (var i = 0; i < sel.options.length; i++) {
      if (String(sel.options[i].value) === v) return String(sel.options[i].text || "").trim();
    }
    return "";
  }

  // 正在显示的学期，例如"2026-2027 第1学期"
  function readSemesterInfo() {
    var xnm = document.getElementById("xnm");
    var xqm = document.getElementById("xqm");
    var k = semKey();
    if (xnm && xqm && k !== "_") {
      var p = k.split("|");
      var yText = optionText(xnm, p[0]);
      if (yText) return yText + " \u7B2C" + optionText(xqm, p[1]) + "\u5B66\u671F";
    }
    if (state.semesterText) return state.semesterText;
    var m = (document.body && document.body.innerText || "").match(/20\d{2}-20\d{2}\u5B66\u5E74\u7B2C\d+\u5B66\u671F/);
    if (m) return m[0];
    return "\u6211\u7684\u8BFE\u8868";
  }

  function setSelectAndQuery(key) {
    var xnm = document.getElementById("xnm");
    var xqm = document.getElementById("xqm");
    if (!xnm || !xqm) return false;
    var p = String(key).split("|");
    xnm.value = p[0];
    xqm.value = p[1];
    try {
      xnm.dispatchEvent(new Event("change", { bubbles: true }));
      xqm.dispatchEvent(new Event("change", { bubbles: true }));
      if (window.jQuery) {
        window.jQuery(xnm).trigger("chosen:updated").trigger("change");
        window.jQuery(xqm).trigger("chosen:updated").trigger("change");
      }
    } catch (e) {}
    state.pendingWeekReset = true;
    clickOriginalQuery();
    return true;
  }

  // ---- 自动找学期 ----
  // 教务页面默认选的学期不一定对（学校的学年下拉框里有 2029-2030 这种还没到的学年）。
  // 打开课表页时按日期（有 App 校历就按校历）算出本学期：先查本学期，没课再查上学期，
  // 都没课就停在本学期。用户自己换过学期以后就不再自动换。
  //
  // 页面自己的查询还没回来时，查询按钮点了没反应。所以每查一个学期分三步（auto.mode）：
  //   wait  页面默认就是这个学期：先等页面自己查完（页面上出了表格或"尚无您的课表"，最多 3.5 秒）；
  //         钩到了这次返回就直接用。课只认接口返回的，页面表格里的周次可能读错
  //   send  等页面空闲（按钮能点、没有在途的课表请求）再点查询
  //   sent  点过了：1.5 秒内没看到这个学期的请求发出去，就回到 send 再点（最多 4 次）
  function autoStep() {
    var a = state.auto;
    if (a.done || a.probe || state.userPickedSem) return;
    if (!document.getElementById("xnm") || !document.getElementById("xqm")) return;
    if (!a.pageKey) a.pageKey = selectSemKey();
    if (!a.queue) {
      var cur = currentTerm();
      a.target = termKey(cur) || "";
      // 下拉框里认不出学期：就用页面默认的
      if (!a.target) { a.done = true; autoLog("认不出学期下拉框，用页面默认的"); return; }
      a.queue = [a.target];
      var pk = termKey(prevTerm(cur));
      if (pk) a.queue.push(pk);
      autoLog("本学期 " + a.target + "，页面默认 " + a.pageKey);
    }
    var sel = selectSemKey();
    while (a.queue.length) {
      var k = a.queue[0];
      var n = state.semCount[k];
      if (n === undefined) {
        startProbe(k, k === sel && !a.waited ? "wait" : "send");
        if (a.mode === "wait") a.waited = true;
        return;
      }
      if (n > 0) break;
      a.queue.shift();
    }
    // 找到有课的学期；都没课就回到本学期。还没选上的话再查一次，结果回来才算找完
    var dest = a.queue.length ? a.queue[0] : a.target;
    if (dest !== sel) {
      startProbe(dest, "send");
      return;
    }
    a.done = true;
    autoLog("停在 " + sel);
  }

  // 量"过了多久"用的时钟：不受系统时间调整影响
  function mono() {
    return window.performance && performance.now ? performance.now() : Date.now();
  }

  function startProbe(k, mode) {
    var a = state.auto;
    a.probe = k;
    a.mode = mode;
    a.since = mono();
    a.tries = 0;
    a.seen = false;
    // 还没显示课的话，表头（第几周、日期）先按要查的这个学期显示
    if (!state.courses.length) state.viewSemKey = k;
    if (mode === "wait") autoLog("等页面自己查 " + k);
    else startLoading();
    autoPump();
  }

  function autoPump() {
    var a = state.auto;
    clearTimeout(a.timer);
    if (!a.probe || a.done) return;
    var el = mono() - a.since;
    if (a.mode === "wait") {
      // 3.5 秒还没等到页面自己的结果，就自己查（按钮不能点就最多等到 12 秒）
      if (el > 3500 && (queryReady() || el > 12000)) {
        a.mode = "send";
        a.since = mono();
        el = 0;
      }
    }
    if (a.mode === "send") {
      if (queryReady()) {
        a.tries++;
        a.mode = "sent";
        a.since = mono();
        a.seen = false;
        autoLog("查 " + a.probe + (a.tries > 1 ? "（第 " + a.tries + " 次点）" : ""));
        setSelectAndQuery(a.probe);
      } else if (el > 12000) {
        autoGiveUp("查询按钮一直不能点");
        return;
      }
    } else if (a.mode === "sent") {
      if (!a.seen && el > 1500) {
        if (a.tries < 4) {
          // 点了查询却没发出请求（页面还在忙）：等能点了再点
          a.mode = "send";
          a.since = mono();
        } else {
          autoGiveUp("点查询没反应");
          return;
        }
      } else if (a.seen && el > 12000) {
        autoGiveUp("等不到返回");
        return;
      }
    }
    a.timer = setTimeout(autoPump, 250);
  }

  // 页面空闲：查询按钮能点，也没有还没回来的课表请求
  function queryReady() {
    var b = findQueryButton();
    if (b && (b.disabled || /(^|\s)disabled(\s|$)/.test(b.className || ""))) return false;
    return state.kbPending <= 0;
  }

  function autoGiveUp(why) {
    var a = state.auto;
    clearTimeout(a.timer);
    autoLog("放弃 " + a.probe + "：" + why);
    a.probe = "";
    a.mode = "";
    a.done = true;
    finishLoading();
  }

  // 查到一个学期的结果（n 门课）
  function onSemResult(k, n) {
    state.semCount[k] = n;
    var a = state.auto;
    if (a.probe !== k) return;
    clearTimeout(a.timer);
    a.probe = "";
    a.mode = "";
    autoStep();
  }

  // 看到一个课表请求发出去了
  function onKbSend(k) {
    state.kbPending++;
    autoLog("请求 " + k);
    var a = state.auto;
    if (a.probe === k) a.seen = true;
  }

  function stopAuto() {
    var a = state.auto;
    clearTimeout(a.timer);
    a.probe = "";
    a.mode = "";
    a.done = true;
  }

  // App 校历的周次晚到、跟原来算的本学期不一样：重新找一次（最多两次）
  function relocateIfNeeded() {
    var a = state.auto;
    if (!a.queue || state.userPickedSem || a.relocs >= 2) return;
    var tk = termKey(currentTerm());
    if (!tk || tk === a.target) return;
    a.relocs++;
    a.done = false;
    a.queue = null;
    autoLog("本学期变成 " + tk + "，重新找");
    if (!a.probe) autoStep();
  }

  // 找学期的过程记下来，显示在"调试信息"里
  function autoLog(msg) {
    var t = (mono() / 1000).toFixed(1);
    state.auto.log.push(t + "s " + msg);
    if (state.auto.log.length > 24) state.auto.log.shift();
  }

  function domCourseCount() {
    var tbl = findScheduleTable(document);
    return tbl ? parseTableDom(tbl).length : 0;
  }

  function findQueryButton() {
    var qBtn = document.getElementById("search_go") || document.querySelector("button[id*='search'], #btn_cx");
    if (!qBtn) {
      var allBtns = document.querySelectorAll("button, input[type='button']");
      for (var k = 0; k < allBtns.length; k++) {
        if ((allBtns[k].innerText || allBtns[k].value || "").indexOf("\u67E5\u8BE2") !== -1) { qBtn = allBtns[k]; break; }
      }
    }
    return qBtn;
  }

  function clickOriginalQuery() {
    startLoading();
    var qBtn = findQueryButton();
    if (qBtn) qBtn.click();
    setTimeout(refreshFromPage, 400);
    setTimeout(refreshFromPage, 1000);
    setTimeout(refreshFromPage, 2000);
  }

  function isServerNoSchedule() {
    var txt = (document.body && document.body.innerText) || "";
    return txt.indexOf("\u5C1A\u65E0\u60A8\u7684\u8BFE\u8868") !== -1 || txt.indexOf("\u6682\u65E0\u8BFE\u8868") !== -1;
  }

  // 这学期确定没课：教务返回了空列表，或者页面上写着"尚无您的课表"
  function noSchedule() {
    return (state.xhrCourses !== null && state.xhrCourses.length === 0 && !state.loading) || isServerNoSchedule();
  }

  function applyMobileViewport(enable) {
    var meta = document.querySelector("meta[name='viewport']");
    if (enable) {
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "viewport";
        document.head.appendChild(meta);
        state.origViewport = "";
      } else if (state.origViewport === null) {
        state.origViewport = meta.getAttribute("content") || "";
      }
      meta.setAttribute("content", "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover");
    } else if (meta && state.origViewport !== null) {
      meta.setAttribute("content", state.origViewport || "width=device-width, initial-scale=1.0");
    }
  }

  // ---- Shadow DOM Container (100% CSS Isolation) ----
  var FONT = "-apple-system,'PingFang SC','HarmonyOS Sans SC','MiSans','Noto Sans CJK SC','Microsoft YaHei',sans-serif";

  function buildCssText() {
    var lines = [
      ":host { all:initial; }",
      "* { box-sizing:border-box; margin:0; padding:0; -webkit-tap-highlight-color:transparent; }",
      "button { font:inherit; color:inherit; background:none; border:none; cursor:pointer; }",
      "#" + ROOT_ID + ", .ykb-mask, #" + FLOAT_ID + " { font-family:" + FONT + "; color:#1C1C1E; -webkit-font-smoothing:antialiased; font-variant-numeric:tabular-nums; }",
      "#" + ROOT_ID + " { position:fixed; top:0; right:0; bottom:0; left:0; background:#FFFFFF; display:flex; flex-direction:column; overflow:hidden; pointer-events:auto; }",
      /* 转圈 */
      "@keyframes ykb-rot { to { transform:rotate(360deg); } }",
      ".ykb-spin { display:inline-block; width:14px; height:14px; border-radius:50%; border:2px solid #E3E3E8; border-top-color:#2D6AE3; vertical-align:-2px; flex-shrink:0; }",
      ".ykb-spin.go { animation:ykb-rot .7s linear infinite; }",
      ".ykb-spin.big { width:24px; height:24px; border-width:2.5px; }",
      /* 顶栏 */
      ".ykb-top { flex-shrink:0; background:#FFFFFF; border-bottom:1px solid #EDEDEF; }",
      ".ykb-bar { display:flex; align-items:center; justify-content:space-between; padding:6px 4px 2px 14px; }",
      ".ykb-title { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; text-align:left; padding:2px 0; }",
      ".ykb-title-line { display:flex; align-items:center; gap:3px; }",
      ".ykb-wk { font-size:19px; font-weight:600; }",
      ".ykb-title-line svg { color:#A1A1A6; }",
      ".ykb-cur { font-size:12px; color:#2D6AE3; margin-left:5px; }",
      ".ykb-sub { display:flex; align-items:center; gap:6px; font-size:11.5px; color:#8E8E93; margin-top:1px; white-space:nowrap; max-width:100%; overflow:hidden; }",
      ".ykb-actions { display:flex; align-items:center; flex-shrink:0; }",
      ".ykb-back { font-size:13px; color:#2D6AE3; padding:8px 6px; white-space:nowrap; }",
      ".ykb-ib { width:36px; height:36px; display:inline-flex; align-items:center; justify-content:center; color:#1C1C1E; border-radius:8px; }",
      ".ykb-ib:active { background:#F2F2F4; }",
      ".ykb-ib:disabled { color:#D1D1D6; }",
      /* 日期行 */
      ".ykb-days { display:grid; padding:2px 0 5px; }",
      ".ykb-corner { display:flex; flex-direction:column; align-items:center; justify-content:center; line-height:1.1; }",
      ".ykb-corner b { font-size:14px; font-weight:600; }",
      ".ykb-corner i { font-style:normal; font-size:10px; color:#8E8E93; }",
      ".ykb-day { display:flex; flex-direction:column; align-items:center; gap:1px; min-width:0; }",
      ".ykb-day .dn { font-size:11px; color:#8E8E93; }",
      ".ykb-day .dd { font-size:13px; font-weight:600; width:24px; height:24px; line-height:24px; text-align:center; border-radius:50%; }",
      ".ykb-day.wkend .dn, .ykb-day.wkend .dd { color:#B4B4B9; }",
      ".ykb-day.today .dn { color:#2D6AE3; }",
      ".ykb-day.today .dd { background:#2D6AE3; color:#FFFFFF; font-size:12px; }",
      ".ykb-note { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 6px 6px 14px; background:#FFF8E6; color:#8A5A00; font-size:12px; flex-shrink:0; }",
      ".ykb-note button { color:#2D6AE3; font-weight:600; font-size:13px; padding:4px 8px; }",
      /* 下拉刷新 */
      ".ykb-pull { height:0; overflow:hidden; display:flex; align-items:center; justify-content:center; flex-shrink:0; }",
      ".ykb-pull.anim { transition:height .2s ease; }",
      /* 课表 */
      ".ykb-scroll { flex:1; overflow-y:auto; -webkit-overflow-scrolling:touch; position:relative; }",
      ".ykb-grid { display:grid; position:relative; }",
      ".ykb-axis { display:flex; flex-direction:column; align-items:center; justify-content:center; border-bottom:1px solid #F2F2F4; }",
      ".ykb-axis .pn { font-size:12.5px; font-weight:600; line-height:1.25; }",
      ".ykb-axis .pt { font-size:8.5px; color:#A1A1A6; line-height:1.2; }",
      ".ykb-slot { border-bottom:1px solid #F2F2F4; }",
      ".ykb-slot.today { background:rgba(45,106,227,0.05); }",
      ".ykb-axis.sec, .ykb-slot.sec { border-bottom-color:#E0E0E5; }",
      ".ykb-card { margin:1px; padding:3px 3px; border-radius:5px; color:#FFFFFF; overflow:hidden; display:flex; flex-direction:column; justify-content:space-between; min-width:0; min-height:0; position:relative; z-index:2; }",
      ".ykb-card:active { filter:brightness(0.9); }",
      ".ykb-card .nm { font-size:11px; font-weight:600; line-height:14px; word-break:normal; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; overflow:hidden; }",
      ".ykb-card .rm { font-size:10.5px; line-height:13px; font-weight:500; opacity:0.95; word-break:normal; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; overflow:hidden; }",
      ".ykb-card.multi .rm { padding-right:14px; }",
      ".ykb-card .more { position:absolute; right:2px; bottom:2px; font-size:9px; line-height:12px; padding:0 3px; border-radius:3px; background:rgba(0,0,0,0.2); }",
      ".ykb-card.off { background:#F0F0F2 !important; color:#A1A1A6; }",
      ".ykb-card.off .more { background:rgba(0,0,0,0.06); }",
      ".ykb-now { position:relative; pointer-events:none; z-index:3; }",
      ".ykb-now i { position:absolute; left:0; right:1px; height:2px; margin-top:-1px; background:#E5484D; border-radius:1px; }",
      ".ykb-now i:before { content:''; position:absolute; left:-3px; top:-2px; width:6px; height:6px; border-radius:50%; background:#E5484D; }",
      ".ykb-center { position:absolute; left:0; right:0; top:36%; text-align:center; padding:0 24px; pointer-events:none; }",
      ".ykb-center .t { font-size:14px; color:#8E8E93; }",
      ".ykb-center .s { font-size:12px; color:#B4B4B9; margin-top:4px; }",
      ".ykb-center .btns { margin-top:6px; display:flex; justify-content:center; gap:14px; pointer-events:auto; }",
      ".ykb-center .btns button { color:#2D6AE3; font-size:13px; padding:6px 4px; }",
      /* 底部面板 */
      ".ykb-mask { position:fixed; top:0; right:0; bottom:0; left:0; z-index:50; background:rgba(0,0,0,0.32); display:flex; align-items:flex-end; justify-content:center; pointer-events:auto; }",
      ".ykb-sheet { width:100%; max-width:520px; max-height:80vh; overflow-y:auto; background:#FFFFFF; border-radius:14px 14px 0 0; padding:6px 16px calc(16px + env(safe-area-inset-bottom)); }",
      ".ykb-handle { width:32px; height:4px; border-radius:2px; background:#DCDCE0; margin:2px auto 12px; }",
      ".ykb-sh-title { display:flex; align-items:baseline; justify-content:space-between; gap:12px; margin-bottom:12px; }",
      ".ykb-sh-title b { font-size:16px; font-weight:600; }",
      ".ykb-sh-title span { font-size:12px; color:#8E8E93; text-align:right; }",
      ".ykb-hint { font-size:12.5px; color:#6B6B70; line-height:1.55; margin:-4px 0 12px; }",
      ".ykb-weeks { display:grid; grid-template-columns:repeat(5, 1fr); gap:6px; }",
      ".ykb-wk-cell { height:46px; border-radius:8px; background:#F4F4F6; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:1px; }",
      ".ykb-wk-cell .n { font-size:15px; font-weight:600; }",
      ".ykb-wk-cell .d { font-size:10px; color:#A1A1A6; min-height:12px; }",
      ".ykb-wk-cell.empty .n { color:#C7C7CC; }",
      ".ykb-wk-cell.cur .n, .ykb-wk-cell.cur .d { color:#2D6AE3; }",
      ".ykb-wk-cell.sel { background:#1C1C1E; }",
      ".ykb-wk-cell.sel .n, .ykb-wk-cell.sel .d { color:#FFFFFF; }",
      ".ykb-link { display:block; width:100%; text-align:center; color:#2D6AE3; font-size:14px; padding:14px 0 2px; }",
      ".ykb-list { border-radius:10px; background:#F4F4F6; overflow:hidden; }",
      ".ykb-row { width:100%; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:13px 14px; font-size:15px; text-align:left; }",
      ".ykb-row + .ykb-row { border-top:1px solid #E8E8EC; }",
      ".ykb-row span { font-size:13px; color:#8E8E93; text-align:right; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:62%; }",
      ".ykb-course { padding:2px 0 12px; }",
      ".ykb-course + .ykb-course { border-top:1px solid #EDEDEF; padding-top:14px; }",
      ".ykb-course h3 { font-size:17px; font-weight:600; display:flex; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px; }",
      ".ykb-course h3 i { width:10px; height:10px; border-radius:3px; flex-shrink:0; }",
      ".ykb-course h3 small { font-size:12px; font-weight:400; color:#8E8E93; }",
      ".ykb-kv { display:flex; gap:14px; font-size:14px; line-height:1.5; padding:2px 0; }",
      ".ykb-kv em { font-style:normal; color:#8E8E93; width:30px; flex-shrink:0; }",
      ".ykb-field { font-size:12px; color:#8E8E93; margin:2px 0 6px; }",
      ".ykb-select { width:100%; padding:11px 12px; font-size:15px; border-radius:10px; border:none; background:#F4F4F6; color:#1C1C1E; margin-bottom:12px; }",
      ".ykb-primary { width:100%; padding:12px; border-radius:10px; background:#2D6AE3; color:#FFFFFF; font-size:15px; margin-top:4px; }",
      ".ykb-pre { background:#F4F4F6; border-radius:10px; padding:10px; font-size:11px; line-height:1.5; font-family:ui-monospace,Menlo,monospace; color:#3A3A3C; max-height:50vh; overflow:auto; white-space:pre-wrap; word-break:break-all; }",
      "#" + FLOAT_ID + " { position:fixed; right:16px; bottom:calc(24px + env(safe-area-inset-bottom)); z-index:40; background:#2D6AE3; color:#FFFFFF; font-size:14px; padding:10px 16px; border-radius:20px; box-shadow:0 4px 12px rgba(0,0,0,0.18); pointer-events:auto; display:flex; }"
    ];
    for (var i = 0; i < PALETTE.length; i++) lines.push(".ykb-c" + i + " { background:" + PALETTE[i] + "; }");
    return lines.join("\n");
  }

  function ensureShadow() {
    var host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = HOST_ID;
      host.setAttribute("style", "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483000;pointer-events:none;");
      document.body.appendChild(host);
    }
    if (!state.shadow) {
      state.shadow = host.shadowRoot || (host.attachShadow ? host.attachShadow({ mode: "open" }) : host);
      var st = document.createElement("style");
      st.textContent = buildCssText();
      state.shadow.appendChild(st);
    }
    return state.shadow;
  }

  function qShadow(sel) {
    return state.shadow ? state.shadow.querySelector(sel) : null;
  }

  // ---- Modals ----
  function closeModal() {
    var m = qShadow("#" + MODAL_ID);
    if (m) m.remove();
  }

  function showSheet(innerHtml, onBind) {
    var sh = ensureShadow();
    closeModal();
    var mask = document.createElement("div");
    mask.id = MODAL_ID;
    mask.className = "ykb-mask";
    mask.innerHTML = '<div class="ykb-sheet"><div class="ykb-handle"></div>' + innerHtml + "</div>";
    mask.addEventListener("click", function (e) { if (e.target === mask) closeModal(); });
    sh.appendChild(mask);
    if (typeof onBind === "function") onBind(mask.querySelector(".ykb-sheet"));
  }

  function bindIn(scope, sel, fn) {
    var el = scope.querySelector(sel);
    if (el) el.onclick = fn;
  }

  function periodTimeText(start, end) {
    var a = PERIOD_TIMES[start];
    var b = PERIOD_TIMES[end];
    return a && b ? a[0] + "–" + b[1] : "";
  }

  var ICON = {
    left: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>'
  };

  function sheetTitle(title, sub) {
    return '<div class="ykb-sh-title"><b>' + escapeHtml(title) + "</b>" + (sub ? "<span>" + escapeHtml(sub) + "</span>" : "") + "</div>";
  }

  function kv(label, valueHtml) {
    return '<div class="ykb-kv"><em>' + label + "</em><span>" + valueHtml + "</span></div>";
  }

  function colorIndex(name) {
    return Object.prototype.hasOwnProperty.call(state.colorMap, name) ? state.colorMap[name] : getPaletteIndex(name);
  }

  // 按课程第一次出现的顺序（周一第 1 节起）分配颜色，同一学期里尽量不撞色
  function buildColorMap(list) {
    var order = list.slice().sort(function (a, b) { return (a.day * 100 + a.start) - (b.day * 100 + b.start); });
    var map = {};
    var n = 0;
    for (var i = 0; i < order.length; i++) {
      if (!Object.prototype.hasOwnProperty.call(map, order[i].name)) map[order[i].name] = n++ % PALETTE.length;
    }
    state.colorMap = map;
  }

  function openCourseDetail(group) {
    var html = sheetTitle(DAY_FULL[group[0].day], "");
    for (var i = 0; i < group.length; i++) {
      var c = group[i];
      var tags = "";
      if (c.types && c.types.length) tags += "<small>" + escapeHtml(c.types.join(" / ")) + "</small>";
      if (!isInWeek(c, state.selectedWeek)) tags += "<small>第" + state.selectedWeek + "周不上</small>";
      html += '<div class="ykb-course"><h3><i style="background:' + PALETTE[colorIndex(c.name)] + '"></i>' + escapeHtml(c.name) + tags + "</h3>";
      var tt = periodTimeText(c.start, c.end);
      html += kv("时间", "第" + c.start + (c.end > c.start ? "–" + c.end : "") + "节" + (tt ? "　" + tt : ""));
      if (c.room) html += kv("教室", escapeHtml(c.room));
      if (c.teacher) html += kv("老师", escapeHtml(c.teacher));
      if (c.weeksRaw) html += kv("周次", escapeHtml(c.weeksRaw));
      if (c.extra && c.extra.length) html += kv("其他", escapeHtml(c.extra.join(" / ")));
      html += "</div>";
    }
    showSheet(html);
  }

  function openWeekPicker() {
    var cw = currentWeek();
    var html = sheetTitle("选择周", weekStatusText());
    html += '<div class="ykb-weeks">';
    for (var w = 1; w <= state.maxWeek; w++) {
      var cls = "ykb-wk-cell";
      if (w === state.selectedWeek) cls += " sel";
      if (w === cw) cls += " cur";
      if (!hasCoursesInWeek(w)) cls += " empty";
      var mon = weekMonday(w);
      html += '<button class="' + cls + '" data-wk="' + w + '"><span class="n">' + w + '</span><span class="d">' + (w === cw ? "本周" : (mon ? fmtSlash(mon) : "")) + "</span></button>";
    }
    html += "</div>";
    html += '<button class="ykb-link" id="ykb-go-calib">' + (cw === null ? "设置今天是第几周" : "周次不对？校准一下") + "</button>";
    showSheet(html, function (sheet) {
      var btns = sheet.querySelectorAll("[data-wk]");
      for (var i = 0; i < btns.length; i++) {
        btns[i].onclick = function () {
          var w2 = parseInt(this.getAttribute("data-wk"), 10) || 1;
          closeModal();
          goWeek(w2);
        };
      }
      bindIn(sheet, "#ykb-go-calib", openCalibrate);
    });
  }

  function openCalibrate() {
    var k = semKey();
    var an = resolveAnchor();
    var cw = currentWeek();
    var today = new Date();
    var hint;
    if (an) {
      var ph = termPhase(cw);
      var nowTxt = ph === "in" ? "第" + cw + "周" : (ph === "before" ? "还没开学，第1周从" + fmtMD(parseYmd(an.start)) + "开始" : "第" + cw + "周，学期已结束");
      hint = "现在认的是" + nowTxt + "（" + (SRC_LABEL[an.src] || an.src) + "）。不对的话点今天所在的周，只改这学期。";
    } else {
      hint = "没认出本周。点今天所在的周，设一次就行。";
    }
    var html = sheetTitle("今天是第几周", fmtMD(today) + " " + DAY_NAMES[getTodayWeekday()]);
    html += '<div class="ykb-hint">' + escapeHtml(hint) + "</div>";
    html += '<div class="ykb-weeks">';
    var total = Math.max(state.maxWeek, 20);
    for (var w = 1; w <= total; w++) {
      html += '<button class="ykb-wk-cell' + (w === cw ? " cur" : "") + '" data-cw="' + w + '"><span class="n">' + w + '</span><span class="d">' + (w === cw ? "本周" : "") + "</span></button>";
    }
    html += "</div>";
    if (state.anchors.manual[k]) html += '<button class="ykb-link" id="ykb-calib-auto">恢复自动识别</button>';
    showSheet(html, function (sheet) {
      var btns = sheet.querySelectorAll("[data-cw]");
      for (var i = 0; i < btns.length; i++) {
        btns[i].onclick = function () {
          var w2 = parseInt(this.getAttribute("data-cw"), 10) || 1;
          closeModal();
          setManualWeek(w2);
        };
      }
      bindIn(sheet, "#ykb-calib-auto", function () {
        closeModal();
        clearManualWeek();
      });
    });
  }

  function menuItem(id, label, sub) {
    return '<button class="ykb-row" id="' + id + '">' + label + "<span>" + escapeHtml(sub) + "</span></button>";
  }

  function openMoreMenu() {
    var html = sheetTitle(readSemesterInfo(), "");
    html += '<div class="ykb-list">';
    html += menuItem("ykb-m-refresh", "刷新", refreshText() ? "上次 " + refreshText().replace(" 更新", "") : "");
    html += menuItem("ykb-m-sem", "切换学期", "");
    html += menuItem("ykb-m-calib", "校准周次", weekStatusText());
    html += menuItem("ykb-m-noncur", "显示非本周的课", state.showNonCurrent ? "开" : "关");
    html += menuItem("ykb-m-orig", "打开原网页", "可导出 PDF");
    html += menuItem("ykb-m-diag", "调试信息", state.courses.length + " 门课");
    html += "</div>";
    showSheet(html, function (sheet) {
      bindIn(sheet, "#ykb-m-refresh", function () {
        closeModal();
        doRefresh();
      });
      bindIn(sheet, "#ykb-m-sem", openSemesterPicker);
      bindIn(sheet, "#ykb-m-calib", openCalibrate);
      bindIn(sheet, "#ykb-m-noncur", function () {
        state.showNonCurrent = !state.showNonCurrent;
        savePrefs();
        closeModal();
        render();
      });
      bindIn(sheet, "#ykb-m-orig", function () {
        state.showOriginal = true;
        closeModal();
        render();
      });
      bindIn(sheet, "#ykb-m-diag", openDiagnostics);
    });
  }

  function openSemesterPicker() {
    var xnm = document.getElementById("xnm");
    var xqm = document.getElementById("xqm");
    if (!xnm || !xqm) {
      state.showOriginal = true;
      closeModal();
      render();
      return;
    }
    function options(sel) {
      var out = "";
      for (var i = 0; i < sel.options.length; i++) {
        var opt = sel.options[i];
        out += '<option value="' + escapeHtml(opt.value) + '"' + (opt.selected ? " selected" : "") + ">" + escapeHtml(opt.text) + "</option>";
      }
      return out;
    }
    var html = sheetTitle("切换学期", "");
    html += '<div class="ykb-field">学年</div><select class="ykb-select" id="ykb-sel-xnm">' + options(xnm) + "</select>";
    html += '<div class="ykb-field">学期</div><select class="ykb-select" id="ykb-sel-xqm">' + options(xqm) + "</select>";
    html += '<button class="ykb-primary" id="ykb-do-query">查询</button>';
    showSheet(html, function (sheet) {
      bindIn(sheet, "#ykb-do-query", function () {
        // 记住切换前的学期，切回来时还能用 App 校历的周次
        if (!state.userPickedSem) {
          state.userPickedSem = true;
          state.homeSemKey = semKey();
        }
        stopAuto();
        state.pendingWeekReset = true;
        xnm.value = sheet.querySelector("#ykb-sel-xnm").value;
        xqm.value = sheet.querySelector("#ykb-sel-xqm").value;
        try {
          xnm.dispatchEvent(new Event("change", { bubbles: true }));
          xqm.dispatchEvent(new Event("change", { bubbles: true }));
          if (window.jQuery) {
            window.jQuery(xnm).trigger("chosen:updated").trigger("change");
            window.jQuery(xqm).trigger("chosen:updated").trigger("change");
          }
        } catch (e) {}
        closeModal();
        clickOriginalQuery();
      });
    });
  }

  function openDiagnostics() {
    var k = semKey();
    var an = resolveAnchor();
    var a = state.anchors;
    var lines = [];
    lines.push("URL: " + location.href);
    lines.push("课程来源: " + (state.xhrCourses ? "XHR(" + state.xhrCourses.length + ")" : "DOM") + " | 总课程: " + state.courses.length + " | 第" + state.selectedWeek + "周: " + state.lastDisplayCount + " 门");
    lines.push("学期: " + k + (state.userPickedSem ? "（手动切换过，原学期 " + state.homeSemKey + "）" : ""));
    var au = state.auto;
    var xnmEl = document.getElementById("xnm");
    lines.push("  本学期: " + (termKey(currentTerm()) || "认不出") + " | 页面默认: " + (au.pageKey || "-") + " | 自动: " + (au.probe ? "在查 " + au.probe + "（" + au.mode + "）" : (au.done ? "完成" : "未开始")) + " | 已查: " + (JSON.stringify(state.semCount) || "-"));
    if (xnmEl && xnmEl.options.length) lines.push("  学年选项: " + xnmEl.options[0].text + " … " + xnmEl.options[xnmEl.options.length - 1].text + "（" + xnmEl.options.length + " 个）");
    for (var li = 0; li < au.log.length; li++) lines.push("  · " + au.log[li]);
    lines.push("本周: " + (an ? "第" + currentWeek() + "周 | 来源: " + (SRC_LABEL[an.src] || an.src) + " | 第1周周一: " + an.start : "未知"));
    lines.push("  手动: " + (a.manual[k] || "-") + " | 课表接口: " + (a.cal[k] ? a.cal[k].start + " (" + a.cal[k].src + ")" : "-"));
    lines.push("  App校历: " + (a.app ? a.app.start + "（" + a.app.at + " 是第" + a.app.week + "周）" : "-") + " | 旧版: " + (a.legacy || "-"));
    lines.push("上次刷新: " + (state.lastRefresh ? new Date(state.lastRefresh).toLocaleString() : "-"));
    lines.push("App 消息: " + (state.appMsgLog.length ? state.appMsgLog.join(" / ") : "没收到") + (state.pingedApp ? "（已请求重发）" : ""));
    for (var di = 0; di < state.appDbgLog.length; di++) lines.push("App 诊断: " + state.appDbgLog[di]);
    if (state.rqazcInfo) lines.push("rqazc: " + state.rqazcInfo);
    if (state.xsxxSample) lines.push("xsxx: " + state.xsxxSample);
    if (state.xqbzSample) lines.push("xqbzxxszList: " + state.xqbzSample);
    if (state.xhrJsonMeta) lines.push("JSON字段: " + state.xhrJsonMeta);
    if (state.rqazcSample) lines.push("rqazc[0]: " + state.rqazcSample);
    lines.push("----------------");
    for (var i = 0; i < state.courses.length; i++) {
      var c = state.courses[i];
      var wks = Object.keys(c.weeksSet || {}).join(",");
      lines.push((i + 1) + ". " + DAY_NAMES[c.day] + " " + c.start + "-" + c.end + "节 | " + c.name + " | 周:" + (c.weeksRaw || "空") + " -> [" + wks + "] | @" + (c.room || "-"));
    }
    var html = sheetTitle("调试信息", "");
    html += '<div class="ykb-pre ykb-diag-pre">' + escapeHtml(lines.join("\n")) + "</div>";
    html += '<button class="ykb-link" id="ykb-diag-close">关闭</button>';
    showSheet(html, function (sheet) {
      bindIn(sheet, "#ykb-diag-close", closeModal);
    });
  }

  // ---- Main Render ----
  function hasWeekendCourses(list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].day === 6 || list[i].day === 7) return true;
    }
    return false;
  }

  function toMin(hhmm) {
    var p = String(hhmm).split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
  }

  // "现在"在课表里的高度（px）：上课中按比例，课间停在下一节上沿；第 1 节前、最后一节后不显示
  function nowOffset() {
    var d = new Date();
    var m = d.getHours() * 60 + d.getMinutes();
    for (var p = 1; p <= PERIOD_COUNT; p++) {
      var st = toMin(PERIOD_TIMES[p][0]);
      var en = toMin(PERIOD_TIMES[p][1]);
      if (m < st) return p === 1 ? null : (p - 1) * ROW_PX;
      if (m <= en) return Math.round((p - 1) * ROW_PX + ((m - st) / (en - st)) * ROW_PX);
    }
    return null;
  }

  function updateNowLine() {
    var el = qShadow("#ykb-now-line");
    if (!el) return;
    var y = nowOffset();
    el.style.display = y === null ? "none" : "block";
    if (y !== null) el.style.top = y + "px";
  }

  function render() {
    var sh = ensureShadow();
    var root = qShadow("#" + ROOT_ID);
    var floatBtn = qShadow("#" + FLOAT_ID);

    if (state.showOriginal) {
      if (root) root.style.display = "none";
      applyMobileViewport(false);
      if (!floatBtn) {
        floatBtn = document.createElement("button");
        floatBtn.id = FLOAT_ID;
        floatBtn.textContent = "返回课表";
        floatBtn.onclick = function () {
          state.showOriginal = false;
          refreshFromPage();
          render();
        };
        sh.appendChild(floatBtn);
      }
      floatBtn.style.display = "flex";
      return;
    }

    if (floatBtn) floatBtn.style.display = "none";
    applyMobileViewport(true);

    if (!root) {
      root = document.createElement("div");
      root.id = ROOT_ID;
      sh.appendChild(root);
      bindGestures(root);
    }
    root.style.display = "flex";

    var today = new Date();
    var todayYmd = ymd(today);
    var cw = currentWeek();
    var phase = termPhase(cw);
    var sel = state.selectedWeek;
    var isCur = phase === "in" && sel === cw;
    var monday = weekMonday(sel);
    var busy = state.loading || !!state.auto.probe;

    var activeList = [];
    var inactiveList = [];
    for (var i = 0; i < state.courses.length; i++) {
      var c = state.courses[i];
      if (isInWeek(c, sel)) activeList.push(c);
      else if (state.showNonCurrent) inactiveList.push(c);
    }
    var displayList = activeList.concat(inactiveList);
    state.lastDisplayCount = activeList.length;
    // 周末整学期都没课时，周六日只占一半宽，把宽度让给周一到周五
    var wkFr = hasWeekendCourses(state.courses) ? "1fr" : "0.5fr";
    var cols = AXIS_PX + "px repeat(5, minmax(0, 1fr)) repeat(2, minmax(0, " + wkFr + "))";

    var sub = fmtMD(today) + " " + DAY_NAMES[getTodayWeekday()];
    if (phase === "before") sub += " · 还没开学";
    else if (phase === "after") sub += " · 学期已结束";
    else if (refreshText() && !(busy && !state.refreshing)) sub += " · " + refreshText();

    var html = '<div class="ykb-top"><div class="ykb-bar">';
    html += '<button class="ykb-title" id="ykb-wk-pick"><span class="ykb-title-line"><span class="ykb-wk">第' + sel + "周</span>" + ICON.down + (isCur ? '<span class="ykb-cur">本周</span>' : "") + "</span>";
    html += '<span class="ykb-sub"><span>' + escapeHtml(sub) + "</span>" + (busy && !state.refreshing ? '<i class="ykb-spin go"></i>' : "") + "</span></button>";
    html += '<div class="ykb-actions">';
    if (phase === "in" && !isCur) html += '<button class="ykb-back" id="ykb-back-cur">回本周</button>';
    html += '<button class="ykb-ib" id="ykb-wk-prev"' + (sel <= 1 ? " disabled" : "") + ">" + ICON.left + "</button>";
    html += '<button class="ykb-ib" id="ykb-wk-next"' + (sel >= state.maxWeek ? " disabled" : "") + ">" + ICON.right + "</button>";
    html += '<button class="ykb-ib" id="ykb-more">' + ICON.more + "</button>";
    html += "</div></div>";

    // 日期行：左上角月份（按这周周四算），星期 + 两位数日期，今天写"今"
    html += '<div class="ykb-days" style="grid-template-columns:' + cols + '">';
    if (monday) {
      html += '<div class="ykb-corner"><b>' + (addDays(monday, 3).getMonth() + 1) + "</b><i>月</i></div>";
    } else {
      html += '<div class="ykb-corner"><i>节</i></div>';
    }
    var todayCol = 0;
    for (var d = 1; d <= 7; d++) {
      var date = monday ? addDays(monday, d - 1) : null;
      var isTd = !!date && ymd(date) === todayYmd;
      if (isTd) todayCol = d;
      var dd = date ? (isTd ? "今" : pad2(date.getDate())) : "";
      html += '<div class="ykb-day' + (d >= 6 ? " wkend" : "") + (isTd ? " today" : "") + '"><span class="dn">' + DAY_SHORT[d] + "</span>" + (dd ? '<span class="dd">' + dd + "</span>" : "") + "</div>";
    }
    html += "</div></div>";

    if (phase === "unknown" && !busy) {
      html += '<div class="ykb-note"><span>没认出本周，先显示第' + sel + '周</span><button id="ykb-set-cur">设置</button></div>';
    }

    html += '<div class="ykb-pull anim" id="ykb-pull" style="height:' + (state.refreshing ? 40 : 0) + 'px">' + (state.refreshing ? '<i class="ykb-spin go"></i>' : "") + "</div>";

    var maxP = state.maxPeriod;
    html += '<div class="ykb-scroll" id="ykb-grid-scroll">';
    html += '<div class="ykb-grid" style="grid-template-columns:' + cols + ";grid-template-rows:repeat(" + maxP + ", " + ROW_PX + 'px)">';

    // 左边作息表 + 背景格子
    for (var p = 1; p <= maxP; p++) {
      var sec = SECTION_ENDS[p] && p < maxP;
      var t = PERIOD_TIMES[p];
      html += '<div class="ykb-axis' + (sec ? " sec" : "") + '" style="grid-column:1;grid-row:' + p + '"><span class="pn">' + p + "</span>" + (t ? '<span class="pt">' + t[0] + '</span><span class="pt">' + t[1] + "</span>" : "") + "</div>";
      for (var colD = 1; colD <= 7; colD++) {
        html += '<div class="ykb-slot' + (sec ? " sec" : "") + (colD === todayCol ? " today" : "") + '" style="grid-column:' + (colD + 1) + ";grid-row:" + p + '"></div>';
      }
    }

    // 现在的时间线（只在今天那一列）
    if (todayCol) {
      html += '<div class="ykb-now" style="grid-column:' + (todayCol + 1) + ";grid-row:1/" + (maxP + 1) + '"><i id="ykb-now-line" style="display:none"></i></div>';
    }

    // 课程块（同一时间有多门课的叠在一起，右下角写 +N）
    state.slotMap = {};
    for (var dayIdx = 1; dayIdx <= 7; dayIdx++) {
      var dayCourses = [];
      for (var dc = 0; dc < displayList.length; dc++) {
        if (displayList[dc].day === dayIdx) dayCourses.push(displayList[dc]);
      }
      dayCourses.sort(function (a, b) {
        var ia = isInWeek(a, sel) ? 0 : 1;
        var ib = isInWeek(b, sel) ? 0 : 1;
        if (ia !== ib) return ia - ib;
        return a.start - b.start;
      });

      var groups = [];
      for (var ci = 0; ci < dayCourses.length; ci++) {
        var cur = dayCourses[ci];
        var placed = false;
        for (var gi = 0; gi < groups.length; gi++) {
          var g0 = groups[gi][0];
          if (cur.start <= g0.end && cur.end >= g0.start) {
            groups[gi].push(cur);
            placed = true;
            break;
          }
        }
        if (!placed) groups.push([cur]);
      }

      for (var g = 0; g < groups.length; g++) {
        var grp = groups[g];
        var primary = grp[0];
        var rStart = Math.max(1, Math.min(maxP, primary.start));
        var rEnd = Math.max(rStart, Math.min(maxP, primary.end)) + 1;
        var slotKey = dayIdx + "_" + g;
        state.slotMap[slotKey] = grp;
        var span = rEnd - rStart;
        var inner = span * ROW_PX - 2 - 6;
        var roomLines = primary.room ? (span <= 1 ? 1 : 3) : 0;
        var nameLines = Math.max(1, Math.floor((inner - (roomLines ? Math.min(roomLines, 2) * 13 + 1 : 0)) / 14));
        var cls = "ykb-card ykb-c" + colorIndex(primary.name) + (isInWeek(primary, sel) ? "" : " off") + (grp.length > 1 ? " multi" : "");
        html += '<div class="' + cls + '" data-slot="' + slotKey + '" style="grid-column:' + (dayIdx + 1) + ";grid-row:" + rStart + "/" + rEnd + '">';
        html += '<div class="nm" style="-webkit-line-clamp:' + nameLines + '">' + escapeHtml(primary.name) + "</div>";
        if (roomLines) html += '<div class="rm" style="-webkit-line-clamp:' + roomLines + '">' + escapeHtml(primary.room) + "</div>";
        if (grp.length > 1) html += '<span class="more">+' + (grp.length - 1) + "</span>";
        html += "</div>";
      }
    }
    html += "</div>";

    // 没有课可显示时，课表中间写一行字（加载中只转圈）
    if (displayList.length === 0) {
      var waitingFirst = !state.sawXhr && !noSchedule() && Date.now() - state.startedAt < 8000;
      html += '<div class="ykb-center">';
      if (state.courses.length === 0 && (busy || waitingFirst)) {
        html += '<i class="ykb-spin big go"></i>';
      } else if (state.courses.length > 0) {
        var minW = 99;
        var maxW = 0;
        for (var wi = 0; wi < state.courses.length; wi++) {
          var wkKeys = Object.keys(state.courses[wi].weeksSet || {});
          for (var wj = 0; wj < wkKeys.length; wj++) {
            var wn = parseInt(wkKeys[wj], 10);
            if (wn < minW) minW = wn;
            if (wn > maxW) maxW = wn;
          }
        }
        var nextW = firstCourseWeek(sel + 1);
        html += '<div class="t">这周没有课</div>';
        if (maxW > 0) html += '<div class="s">课程在第 ' + minW + "–" + maxW + " 周</div>";
        var btns = "";
        if (nextW) btns += '<button id="ykb-empty-next" data-wk="' + nextW + '">看第' + nextW + "周</button>";
        if (phase === "in" && !isCur) btns += '<button id="ykb-empty-cur">回本周</button>';
        if (btns) html += '<div class="btns">' + btns + "</div>";
      } else if (noSchedule()) {
        html += '<div class="t">这学期没有课表</div>';
        html += '<div class="s">' + escapeHtml(readSemesterInfo()) + "</div>";
        html += '<div class="btns"><button id="ykb-empty-sem">换学期</button><button id="ykb-empty-retry">重新查询</button></div>';
      } else {
        html += '<div class="t">没拿到课表</div>';
        html += '<div class="btns"><button id="ykb-empty-retry">重新查询</button><button id="ykb-empty-diag">调试信息</button></div>';
      }
      html += "</div>";
    }
    html += "</div>";

    // 换周时保持上下滚动位置
    var oldScroll = root.querySelector("#ykb-grid-scroll");
    var keepTop = oldScroll ? oldScroll.scrollTop : 0;
    root.innerHTML = html;
    var newScroll = root.querySelector("#ykb-grid-scroll");
    if (newScroll && keepTop) newScroll.scrollTop = keepTop;
    updateNowLine();
    bindEvents(root);
  }

  function bindEvents(root) {
    bindIn(root, "#ykb-wk-pick", openWeekPicker);
    bindIn(root, "#ykb-more", openMoreMenu);
    bindIn(root, "#ykb-wk-prev", function () { goWeek(state.selectedWeek - 1); });
    bindIn(root, "#ykb-wk-next", function () { goWeek(state.selectedWeek + 1); });
    bindIn(root, "#ykb-back-cur", goCurrentWeek);
    bindIn(root, "#ykb-set-cur", openCalibrate);
    bindIn(root, "#ykb-empty-next", function () { goWeek(parseInt(this.getAttribute("data-wk"), 10) || 1); });
    bindIn(root, "#ykb-empty-cur", goCurrentWeek);
    bindIn(root, "#ykb-empty-sem", openSemesterPicker);
    bindIn(root, "#ykb-empty-retry", clickOriginalQuery);
    bindIn(root, "#ykb-empty-diag", openDiagnostics);

    var cards = root.querySelectorAll("[data-slot]");
    for (var j = 0; j < cards.length; j++) {
      cards[j].onclick = function () {
        var grp = state.slotMap[this.getAttribute("data-slot")];
        if (grp && grp.length) openCourseDetail(grp);
      };
    }
  }

  function setPullVisual(h, ready) {
    var el = qShadow("#ykb-pull");
    if (!el) return;
    el.className = "ykb-pull";
    el.style.height = Math.round(h) + "px";
    el.innerHTML = '<i class="ykb-spin" style="opacity:' + Math.min(1, h / PULL_TRIGGER).toFixed(2) + ";transform:rotate(" + Math.round(h * 6) + "deg)" + (ready ? "" : ";border-top-color:#C7C7CC") + '"></i>';
  }

  // 手势（只绑一次，root 不会重建）：左右滑换周；课表滚到最上面时往下拉，松手刷新
  function bindGestures(root) {
    var g = { active: false, x: 0, y: 0, canPull: false, pulling: false, pull: 0 };
    function reset() {
      g.active = false;
      if (g.pulling) {
        g.pulling = false;
        var el = qShadow("#ykb-pull");
        if (el) {
          el.className = "ykb-pull anim";
          el.style.height = "0px";
        }
      }
    }
    root.addEventListener("touchstart", function (e) {
      if (!e.touches || e.touches.length !== 1) {
        reset();
        return;
      }
      g.active = true;
      g.x = e.touches[0].clientX;
      g.y = e.touches[0].clientY;
      g.pull = 0;
      g.pulling = false;
      var sc = root.querySelector("#ykb-grid-scroll");
      g.canPull = !state.refreshing && (!sc || sc.scrollTop <= 0);
    }, { passive: true });
    root.addEventListener("touchmove", function (e) {
      if (!g.active || !g.canPull || !e.touches || e.touches.length !== 1) return;
      var dx = e.touches[0].clientX - g.x;
      var dy = e.touches[0].clientY - g.y;
      if (!g.pulling) {
        if (dy > 8 && dy > Math.abs(dx) * 1.2) {
          g.pulling = true;
        } else {
          if (Math.abs(dx) > 8 || dy < -4) g.canPull = false;
          return;
        }
      }
      g.pull = Math.max(0, dy) * 0.5;
      if (e.cancelable) e.preventDefault();
      setPullVisual(Math.min(70, g.pull), g.pull >= PULL_TRIGGER);
    }, { passive: false });
    root.addEventListener("touchend", function (e) {
      if (!g.active) return;
      if (g.pulling) {
        var go = g.pull >= PULL_TRIGGER;
        reset();
        if (go) doRefresh();
        return;
      }
      g.active = false;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      var dx = e.changedTouches[0].clientX - g.x;
      var dy = e.changedTouches[0].clientY - g.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        goWeek(state.selectedWeek + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
    root.addEventListener("touchcancel", reset, { passive: true });
  }

  // ---- Refresh & Observe ----
  function refreshFromPage() {
    if (!isSchedulePage()) return;
    autoStep();
    if (!state.loading) state.viewSemKey = selectSemKey();

    var a = state.auto;
    var list = [];
    if (state.xhrCourses && state.xhrCourses.length > 0) {
      list = state.xhrCourses;
    } else if (!a.probe) {
      // 自动找学期时不读页面上的表格：可能是旧学期的，而且表格里的周次可能读错，只认接口返回的
      var tbl = findScheduleTable(document);
      if (tbl) list = parseTableDom(tbl);
      if (list.length > 0 && !state.lastRefresh) markRefreshed();
    }
    // 在等页面自己的第一次查询（脚本注入前发出去的请求钩不到）：页面上出了结果，说明页面查完了，
    // 再自己从接口取一次（不直接用表格里的课）
    if (a.probe && a.mode === "wait" && selectSemKey() === a.probe) {
      var dn = domCourseCount();
      if (dn > 0 || isServerNoSchedule()) {
        autoLog("页面自己查完了（表格里 " + dn + " 门），从接口再取一次");
        a.mode = "send";
        a.since = mono();
        autoPump();
      }
    }
    list = dedupeCourses(list);
    // 正在查询时，新数据回来之前先留着旧课表，不让课表突然变空
    if (state.loading && list.length === 0 && state.courses.length > 0) list = state.courses;
    // 没有 XHR、只能读页面表格的情况：查询 1.5 秒后读到课程就算加载完
    if (state.loading && !state.sawXhr && list.length > 0 && Date.now() - state.loadingSince > 1500) setTimeout(finishLoading, 0);

    var maxP = PERIOD_COUNT;
    var maxW = 18;
    for (var i = 0; i < list.length; i++) {
      if (list[i].end > maxP) maxP = list[i].end;
      var mw = getMaxWeekFromSet(list[i].weeksSet);
      if (mw > maxW) maxW = mw;
    }
    state.maxPeriod = Math.min(16, maxP);
    state.maxWeek = Math.min(25, maxW);

    if (list !== state.courses) buildColorMap(list);
    state.courses = list;
    state.active = true;

    // 兜底：找完了，这学期明明查到有课却没显示出来，自己再查一次（只查一次）
    if (a.done && !a.requeried && !state.userPickedSem && !state.loading && list.length === 0 && state.semCount[selectSemKey()] > 0) {
      a.requeried = true;
      autoLog("有课但没显示出来，再查一次");
      delete state.semCount[selectSemKey()];
      a.done = false;
      a.waited = true;
      a.queue = [selectSemKey()];
      autoStep();
    }

    if (!state.userPickedWeek) state.selectedWeek = autoWeek();
    else state.selectedWeek = Math.max(1, Math.min(state.maxWeek, state.selectedWeek));

    var sig = [list.length, list[0] ? list[0].name + list[0].room : "", readSemesterInfo(), isServerNoSchedule() ? 1 : 0, semKey(), state.selectedWeek, a.probe ? 1 : 0, state.loading ? 1 : 0].join("|");
    if (sig !== state.lastHash || !qShadow("#" + ROOT_ID)) {
      state.lastHash = sig;
      render();
    }
  }

  function scheduleScan() {
    clearTimeout(state.scanTimer);
    state.scanTimer = setTimeout(refreshFromPage, 150);
  }

  // 页面一直开着过了零点，或者从后台切回来：更新"今天"
  function checkDayChange() {
    var d = ymd(new Date());
    if (d === state.lastDay) return;
    state.lastDay = d;
    if (!state.userPickedWeek) state.selectedWeek = autoWeek();
    if (qShadow("#" + ROOT_ID) && !state.showOriginal) render();
  }

  function start() {
    state.startedAt = Date.now();
    loadPrefs();
    installNativeMsgHook();
    installXhrHook();
    state.lastDay = ymd(new Date());
    refreshFromPage();

    setTimeout(refreshFromPage, 400);
    setTimeout(refreshFromPage, 1000);
    setTimeout(refreshFromPage, 2200);
    setTimeout(requestWeekFromApp, 1200);

    if (!state.observer && document.body) {
      state.observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var target = mutations[i].target;
          if (target && target.id === HOST_ID) continue;
          if (target && target.closest && target.closest("#" + HOST_ID)) continue;
          scheduleScan();
          break;
        }
      });
      state.observer.observe(document.body, { childList: true, subtree: true });
    }

    setInterval(checkDayChange, 60000);
    setInterval(updateNowLine, 60000);
    setTimeout(function () {
      if (!state.courses.length && qShadow("#" + ROOT_ID) && !state.showOriginal) render();
    }, 8200);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) checkDayChange();
    });
  }

  window.__YHKJ_KB_RESCAN__ = refreshFromPage;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
