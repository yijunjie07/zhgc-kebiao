// 课表功能的 webpage_title 代码（feature.json）：apply.py 插进 App 的 packagesWebpage/webPage/webPage.js，
// 紧跟在网页标题事件处理（this.title=i.data）后面。
// 作用：打开教务课表页时，向学校校历要"今天是第几周"，再发给网页里课表的 page.js。
//
// 写法限制（apply.py 会删掉整行的 // 注释，再原样插进压缩代码中间）：
//   - 只能用整行的 // 注释，不要写在代码行末尾
//   - 每条语句自己写分号，不要靠自动补分号
//   - 下面这些是 webPage.js 里压缩后的名字，App 更新后可能会变（见 docs/NOTES.md）：
//       i  标题事件 {name:"title", data:标题}      t  页面组件（t.$refs.webViewRef 是网页组件）
//       re 接口地址表                               Yi/go/mo  请求参数补全 / 随机数 / 签名（App 自带 fe() 里用的）
//   - 不要用 App 自带的 fe() 发请求：它会把日历接口地址拼成 .../undefined，出错还会弹窗、甚至清掉登录
(() => {
  try {
    // 只处理课表页（标题里有"课表"）
    if (!String(i.data || "").includes("\u8BFE\u8868")) return;
    // 补丁开关关着（我的 → 关于 → 补丁功能）：课表页是学校原来的样子，不用要周次
    try {
      var _sw = plus.android.importClass("com.zhgc.kebiao.ZhgcSwitch");
      if (_sw && !_sw.enabled(plus.android.runtimeMainActivity())) return;
    } catch (_e) {}

    // 往网页发消息；多发几次，防止网页脚本还没注入
    var _wv = function (m) {
      [800, 2500, 5000, 9000].forEach(function (d) {
        setTimeout(function () {
          try { t.$refs.webViewRef && t.$refs.webViewRef.receiveMsgFromNative(m); } catch (_e) {}
        }, d);
      });
    };
    // 诊断消息：会显示在课表的"调试信息"里。消息会被拼进 javascript: 地址，所以去掉引号、%、# 之类的字符
    var _dbg = function (m) {
      _wv("__YHKJ_DBG__:" + String(m).replace(/[\x27"\\%<>#\r\n]/g, " ").slice(0, 200));
    };
    var _send = function (w, ts) {
      _wv("__YHKJ_OFFICIAL_WK__:" + w + ":" + (ts || 0));
    };

    // 上次拿到的周次（带时间），先发过去
    var _ow = uni.getStorageSync("__YHKJ_OFFICIAL_WK__");
    _ow && _ow.w && _send(_ow.w, _ow.ts);
    var _found = function (w, src) {
      if (!(w >= 1 && w <= 30)) return;
      var _ts = Date.now();
      uni.setStorageSync("__YHKJ_OFFICIAL_WK__", { w: w, ts: _ts, src: src });
      _send(w, _ts);
    };

    // 自己发请求：地址规则、请求头、签名照 App 的 fe()，但出错不弹窗、不碰登录
    var _bu = uni.getStorageSync("base_url");
    var _fix = function (u) {
      u = String(u || "");
      if (!_bu) return u;
      var ks = ["/business-center-front/", "/business-center-calendar/"];
      for (var j = 0; j < ks.length; j++) {
        var q = u.indexOf(ks[j]);
        if (q >= 0) return _bu + ks[j] + u.slice(q + ks[j].length);
      }
      return u;
    };
    var _a = {};
    try { _a = JSON.parse(uni.getStorageSync("_newOfficeHallApp_auth") || "{}") || {}; } catch (_e) {}
    var _ai = _a.authInfo || {};
    var _req = function (api, params, cb) {
      var u = _fix(api), p = Yi(params), t0 = Date.now(), nc = go(), sec = _ai.appSecret || "";
      uni.request({
        url: u, data: p, method: "GET", timeout: 15000,
        header: {
          business_center_token: _ai.business_center_token || "",
          auth_server_token: _ai.auth_server_token || "",
          timestamp: t0, nonce: nc, sign: sec ? mo(p, t0, nc, sec) : ""
        },
        success: function (r) { var b = r && r.data; cb(r && r.statusCode, b && typeof b === "object" ? b : null, typeof b); },
        fail: function (r) { cb(0, null, "fail " + (r && r.errMsg)); }
      });
    };
    // 40001 是 App 里的"成功"
    var _st = function (h, b, ty) {
      return "http " + h + " code " + (b ? b.code : ty) + (b && String(b.code) !== "40001" ? " " + (b.message || b.msg || "") : "");
    };

    var _d = new Date(), _y = _d.getFullYear(), _m = _d.getMonth() + 1, _ym = _y + "-" + (_m < 10 ? "0" + _m : _m);
    // 门户代码（App 的 pinia 持久化存储）
    var _mp = {};
    try {
      var _raw = uni.getStorageSync("_newOfficeHallApp_myPortal");
      _mp = typeof _raw === "string" ? JSON.parse(_raw || "{}") : (_raw || {});
      _mp = _mp && _mp.myPortal || _mp || {};
    } catch (_e) {}

    // 用"今日日程"卡片的代码问两个接口：todaySchedule 直接给"第N周"；listTeachYearActionMonthly 给本月每一行（周一起）的周名
    var _ask = function (cc, tag) {
      _req(re.todaySchedule, { pageNum: 1, pageSize: 0, componentCode: cc }, function (h, b, ty) {
        var c = b && b.content, wk = c && c.week;
        _dbg("today(" + tag + ") " + _st(h, b, ty) + " week=" + (wk === undefined ? "none" : wk) + " " + (c && c.dayOfWeek || ""));
        var m1 = String(wk || "").match(/(\d+)/);
        m1 && _found(parseInt(m1[1], 10), "today");
      });
      _req(re.listTeachYearActionMonthly, { componentCode: cc, yearMonthFrom: _ym, yearMonthTo: _ym }, function (h, b, ty) {
        var c = b && b.content, ns = c && c.weekNames;
        _dbg("month(" + tag + ") " + _st(h, b, ty) + " weekNames=" + JSON.stringify(ns === undefined ? "none" : ns).slice(0, 80));
        if (!Array.isArray(ns)) return;
        // 第 0 行是包含 1 号的那一周（从周一算）；找离今天最近的一行有周名的，推算今天
        var fd = new Date(_y, _m - 1, 1).getDay() || 7, mon = new Date(_y, _m - 1, 2 - fd), td = new Date(_y, _m - 1, _d.getDate());
        var ix = Math.floor(Math.round((td - mon) / 864e5) / 7), bst = null;
        for (var k = 0; k < ns.length; k++) {
          var s2 = String(ns[k] || ""), m2 = s2.match(/\u7B2C(\d+)\u5468/) || s2.match(/^(\d+)$/);
          if (m2 && (bst === null || Math.abs(k - ix) < bst.d)) bst = { w: parseInt(m2[1], 10) + (ix - k), d: Math.abs(k - ix) };
        }
        bst && _found(bst.w, "month");
      });
    };

    _dbg("title ok, stored=" + (_ow && _ow.w ? _ow.w : "-") + ", portal=" + (_mp.code || "-") + "/" + (_mp.childPortalCode || "-"));
    // 先拿首页卡片列表，找"今日日程"卡片的 componentCode；拿不到就用日程页里写死的默认值
    _req(re.getComponentList, { modeType: "APP", portalInfoChildCode: _mp.childPortalCode || "", portalInfoCode: _mp.code || "" }, function (h, b, ty) {
      var l = b && b.content && b.content.indexCardList, cc = "";
      if (Array.isArray(l)) {
        for (var k = 0; k < l.length; k++) {
          if (l[k] && l[k].categoryCode === "TODAY_SCHEDULE") { cc = l[k].componentCode; break; }
        }
      }
      _dbg("cards " + _st(h, b, ty) + " n=" + (Array.isArray(l) ? l.length : "-") + " schedule=" + (cc || "none"));
      _ask(cc || "Wv2x421", cc ? "card" : "default");
    });
  } catch (_e) {
    try {
      t.$refs.webViewRef.receiveMsgFromNative("__YHKJ_DBG__:err " + String(_e && _e.message || _e).replace(/[\x27"\\%<>#\r\n]/g, " ").slice(0, 200));
    } catch (_e2) {}
  }
})()
