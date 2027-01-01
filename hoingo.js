/* Sự kiện quay thưởng "Hội Ngộ" của VUKHONGLONG.IO.VN.
   Mọi kết quả quay, vé quay, Xu và Vé Free đều do máy chủ (Supabase, hàm hn_*) quyết định.
   File này chỉ vẽ giao diện và gọi hàm. Hình vẽ là SVG tự thiết kế. */
(function () {
  "use strict";
  var root = document.getElementById("vklHn");
  if (!root) return;

  var S = { info: null, admin: null, tab: "moc", busy: false, qty: 1, strip: null, idle: true, voucherOpen: null };
  var KINDS = ["spin", "xu", "empty", "free1", "free2"];
  var CELL = 76, GAP = 8, STEP = CELL + GAP;

  /* ---------- tiện ích ---------- */
  function h(tag, props) {
    var e = document.createElement(tag); props = props || {};
    for (var k in props) {
      if (props[k] == null) continue;
      if (k === "class") e.className = props[k];
      else if (k === "text") e.textContent = props[k];
      else if (k === "html") e.innerHTML = props[k];
      else if (k.slice(0, 2) === "on") e[k] = props[k];
      else e.setAttribute(k, props[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i]; if (c == null || c === false) continue;
      if (Array.isArray(c)) { c.forEach(function (x) { if (x != null && x !== false) e.appendChild(typeof x === "string" ? document.createTextNode(x) : x); }); continue; }
      e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return e;
  }
  function rpc(n, a) { return window.vklDb.rpc(n, a || {}); }
  function num(n) { return Number(n || 0).toLocaleString("vi-VN"); }
  function errText(e) { return (e && e.message) ? e.message : "Có lỗi xảy ra, thử lại sau."; }
  function loggedIn() { return !!(window.auth && window.auth.currentUser); }
  function rid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return "r" + Date.now() + "-" + Math.random().toString(16).slice(2, 10);
  }
  function balanceText() {
    var e = document.getElementById("vkl-coin-balance");
    var t = e ? String(e.textContent || "").replace(/[^0-9.,]/g, "") : "";
    return t ? t + " Xu" : "";
  }
  function monthLabel(k) { var p = String(k || "").split("-"); return p.length === 2 ? "tháng " + p[1] + "/" + p[0] : "tháng này"; }

  /* ---------- hình vẽ ---------- */
  var DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<linearGradient id="hnGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a3"/><stop offset=".55" stop-color="#ffbf3a"/><stop offset="1" stop-color="#e8871a"/></linearGradient>' +
    '<linearGradient id="hnTeal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5de6c4"/><stop offset="1" stop-color="#139a8a"/></linearGradient>' +
    '<linearGradient id="hnViolet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b79bff"/><stop offset="1" stop-color="#6a3fd6"/></linearGradient>' +
    '<linearGradient id="hnRed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a7a"/><stop offset="1" stop-color="#d6284a"/></linearGradient>' +
    '</defs></svg>';
  var ICON = {
    spin: '<svg viewBox="0 0 64 64"><g transform="rotate(-18 32 32)"><path d="M10 18h44v10a4 4 0 0 0 0 8v10H10V36a4 4 0 0 0 0-8z" fill="url(#hnGold)" stroke="#b96a0c" stroke-width="2"/><path d="M32 22l3.2 6.6 7.2 1-5.2 5 1.3 7.2L32 38.4l-6.5 3.4 1.3-7.2-5.2-5 7.2-1z" fill="#c9590c"/></g></svg>',
    xu: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="url(#hnGold)" stroke="#b96a0c" stroke-width="2.5"/><circle cx="32" cy="32" r="16.5" fill="none" stroke="#c9780f" stroke-width="2" stroke-dasharray="3 3"/><text x="32" y="38" text-anchor="middle" font-size="17" font-weight="900" fill="#9a4d06" font-family="Arial,sans-serif">XU</text></svg>',
    empty: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#ffffff55" stroke="#c9b48a" stroke-width="2.5" stroke-dasharray="5 5"/><path d="M24 32h16" stroke="#c9b48a" stroke-width="3" stroke-linecap="round"/></svg>',
    free1: '<svg viewBox="0 0 64 64"><rect x="12" y="28" width="40" height="26" rx="3" fill="url(#hnTeal)" stroke="#0c6f63" stroke-width="2"/><rect x="9" y="21" width="46" height="10" rx="3" fill="url(#hnTeal)" stroke="#0c6f63" stroke-width="2"/><rect x="29" y="21" width="6" height="33" fill="url(#hnRed)"/><path d="M32 21c-8-12-18-4-8 0zM32 21c8-12 18-4 8 0z" fill="none" stroke="#d6284a" stroke-width="3" stroke-linecap="round"/></svg>',
    free2: '<svg viewBox="0 0 64 64"><rect x="12" y="30" width="40" height="24" rx="3" fill="url(#hnViolet)" stroke="#4a2aa8" stroke-width="2"/><rect x="9" y="23" width="46" height="10" rx="3" fill="url(#hnViolet)" stroke="#4a2aa8" stroke-width="2"/><rect x="29" y="23" width="6" height="31" fill="url(#hnGold)"/><path d="M20 19l4-9 8 6 8-6 4 9z" fill="url(#hnGold)" stroke="#b96a0c" stroke-width="1.8" stroke-linejoin="round"/></svg>'
  };
  function icon(kind, size) {
    var s = h("span", { class: "hn-ic", html: ICON[kind] || ICON.empty });
    if (size) { s.style.width = size + "px"; s.style.height = size + "px"; }
    return s;
  }

  /* ---------- giao diện ---------- */
  var CSS = "\
#vklHn{position:fixed;inset:0;z-index:2147482600;display:none;flex-direction:column;color:#eef2ff;font-family:inherit;\
background:radial-gradient(90% 40% at 80% 0,#5b3fd455,transparent 70%),radial-gradient(80% 35% at 0 20%,#139a8a44,transparent 70%),linear-gradient(180deg,#121a3a,#0b1126)}\
#vklHn.on{display:flex}\
#vklHn .hn-top{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 8px}\
#vklHn .hn-back{border:1px solid #ffffff40;border-radius:14px;padding:10px 14px;background:#ffffff1f;color:#fff;font-weight:900;font-size:14px;font-family:inherit}\
#vklHn .hn-title{flex:1;text-align:center;margin:0;font-size:22px;font-weight:950;letter-spacing:1px;background:linear-gradient(180deg,#fff7c2,#ffc83a);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}\
#vklHn .hn-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:6px 14px calc(env(safe-area-inset-bottom,0px) + 40px)}\
#vklHn .hn-ic{display:inline-block;width:40px;height:40px;flex:none}#vklHn .hn-ic svg{width:100%;height:100%;display:block}\
#vklHn .hn-chips{display:flex;gap:10px;margin:4px 0 12px}\
#vklHn .hn-chip{flex:1;display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:16px;border:1px solid #ffffff2e;background:#ffffff12;min-width:0}\
#vklHn .hn-chip b{display:block;font-size:17px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
#vklHn .hn-chip small{display:block;font-size:11px;opacity:.7}\
#vklHn .hn-card{border-radius:24px;border:1px solid #ffd27a55;background:linear-gradient(180deg,#1d2752,#141b3a);padding:14px;box-shadow:0 10px 28px #0006;margin-bottom:14px}\
#vklHn .hn-reel{position:relative;height:116px;overflow:hidden;border-radius:18px;background:linear-gradient(180deg,#f7ecd2,#ead6a8);border:2px solid #c9985a}\
#vklHn .hn-strip{position:absolute;left:0;top:13px;display:flex;gap:8px;will-change:transform}\
#vklHn .hn-cell{width:76px;height:90px;flex:none;border-radius:14px;background:linear-gradient(180deg,#fff8e4,#f3dfae);border:1px solid #d9b775;display:flex;align-items:center;justify-content:center}\
#vklHn .hn-cell .hn-ic{width:56px;height:56px}\
#vklHn .hn-mark{position:absolute;left:50%;top:5px;bottom:5px;width:88px;margin-left:-44px;border:3px solid #ff7a2f;border-radius:16px;box-shadow:0 0 16px #ff7a2fcc,inset 0 0 10px #ff7a2f66;pointer-events:none}\
#vklHn .hn-go{width:100%;margin-top:14px;border:1px solid #ffe08a;border-radius:18px;padding:15px 10px;font-size:18px;font-weight:950;letter-spacing:.5px;color:#5a2a00;font-family:inherit;background:linear-gradient(180deg,#ffe9a3,#ffb52e);box-shadow:0 7px 20px #ff9a2e66}\
#vklHn .hn-go small{display:block;font-size:12px;font-weight:800;opacity:.8;margin-top:2px}\
#vklHn .hn-go:disabled{opacity:.55}\
#vklHn .hn-msg{min-height:20px;margin:10px 2px 0;font-size:13.5px;font-weight:800;line-height:1.4;text-align:center}\
#vklHn .hn-msg.bad{color:#ff9a9d}#vklHn .hn-msg.good{color:#6ff0c6}\
#vklHn .hn-buy{display:flex;align-items:center;gap:10px;flex-wrap:wrap}\
#vklHn .hn-buy h3{margin:0 0 2px;font-size:16px}\
#vklHn .hn-qty{display:flex;gap:8px;margin:10px 0}\
#vklHn .hn-qty button{flex:1;padding:10px 0;border-radius:12px;border:1px solid #ffffff33;background:#ffffff12;color:#fff;font-weight:900;font-size:15px;font-family:inherit}\
#vklHn .hn-qty button.on{border-color:#ffd27a;background:linear-gradient(120deg,#ff8a1e,#e11d63)}\
#vklHn .hn-btn{border:1px solid #b8b5ff66;border-radius:14px;padding:12px 14px;font-weight:900;font-size:14px;color:#fff;font-family:inherit;background:linear-gradient(120deg,#3d59e8,#7651df)}\
#vklHn .hn-btn.full{width:100%}#vklHn .hn-btn.alt{background:#ffffff1c;border-color:#ffffff33}\
#vklHn .hn-btn.ok{background:linear-gradient(120deg,#159d9a,#28c99a);border-color:#6df0d099}\
#vklHn .hn-btn:disabled{opacity:.45}\
#vklHn .hn-tabs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 0 12px;-webkit-overflow-scrolling:touch}#vklHn .hn-tabs::-webkit-scrollbar{display:none}\
#vklHn .hn-tabs button{flex:none;white-space:nowrap;padding:10px 16px;border-radius:999px;border:1px solid #ffffff2e;background:#ffffff10;color:#c5d0f2;font-weight:900;font-size:13.5px;font-family:inherit}\
#vklHn .hn-tabs button.on{border-color:#ffd27a;background:linear-gradient(120deg,#ff8a1e,#e11d63);color:#fff}\
#vklHn .hn-row{display:flex;align-items:center;gap:12px;padding:12px;border-radius:16px;border:1px solid #ffffff22;background:#ffffff0d;margin-bottom:10px}\
#vklHn .hn-row .hn-grow{flex:1;min-width:0}\
#vklHn .hn-row b{display:block;font-size:14.5px;line-height:1.3;word-break:break-word}\
#vklHn .hn-row small{display:block;font-size:12px;opacity:.7;line-height:1.4;margin-top:2px}\
#vklHn .hn-bar{height:8px;border-radius:99px;background:#ffffff1f;margin-top:7px;overflow:hidden}\
#vklHn .hn-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#28c99a,#ffd24a)}\
#vklHn .hn-tag{font-size:12px;font-weight:900;padding:5px 10px;border-radius:99px;background:#2fd3a033;color:#6ff0c6;white-space:nowrap}\
#vklHn .hn-note{font-size:12.5px;opacity:.75;line-height:1.5;margin:4px 2px 12px}\
#vklHn .hn-empty{text-align:center;opacity:.65;padding:22px 8px;font-weight:700}\
#vklHn input.hn-in{width:100%;box-sizing:border-box;padding:11px;margin:6px 0;border-radius:12px;border:1px solid #ffffff33;background:#0b1126;color:#fff;font-size:14px;font-family:inherit}\
#vklHn .hn-adm td,#vklHn .hn-adm th{padding:5px 4px;font-size:12px;text-align:left;vertical-align:middle}\
#vklHn .hn-adm input{width:62px;padding:7px 5px;border-radius:8px;border:1px solid #ffffff33;background:#0b1126;color:#fff;font-size:13px}\
#vklHn .hn-pop{position:fixed;inset:0;z-index:2147482700;background:#000c;display:flex;align-items:center;justify-content:center;padding:20px}\
#vklHn .hn-pop>div{width:100%;max-width:340px;border-radius:26px;padding:22px 18px;text-align:center;background:linear-gradient(180deg,#fff6dc,#f5dca0);color:#5a2a00;border:2px solid #ffd27a;box-shadow:0 14px 40px #000a}\
#vklHn .hn-pop h4{margin:0 0 8px;font-size:20px;font-weight:950;color:#c9461a}\
#vklHn .hn-pop .hn-ic{width:88px;height:88px;margin:6px 0}\
#vklHn .hn-pop p{margin:6px 0 14px;font-weight:800;line-height:1.45;font-size:15px}\
";
  var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  var elTop, elBody;
  root.innerHTML = DEFS;
  elTop = h("div", { class: "hn-top" },
    h("button", { class: "hn-back", type: "button", onclick: function () { api.close(); } }, "← Quay lại"),
    h("h2", { class: "hn-title", text: "HỘI NGỘ" }),
    h("span", { style: "width:92px" }));
  elBody = h("div", { class: "hn-body" });
  root.appendChild(elTop); root.appendChild(elBody);

  /* ---------- dữ liệu ---------- */
  async function load() {
    try { S.info = await rpc("hn_info"); } catch (e) { S.info = null; S.err = errText(e); }
    if (S.admin === null && loggedIn()) {
      try { S.admin = await rpc("hn_admin_get"); } catch (e) { S.admin = false; }
    }
    render();
  }
  function setMsg(t, good) { var m = document.getElementById("hnMsg"); if (m) { m.textContent = t || ""; m.className = "hn-msg " + (good ? "good" : "bad"); } }

  /* ---------- cuộn ô ---------- */
  function randKind() { return KINDS[Math.floor(Math.random() * KINDS.length)]; }
  function kindOfPrize(p) { return p && p.kind ? p.kind : "empty"; }
  function cellEl(k) { return h("div", { class: "hn-cell" }, icon(k)); }
  function offsetFor(idx, vw) { return -(idx * STEP + CELL / 2) + vw / 2; }
  function buildIdle(stripEl, vw, centerKind) {
    stripEl.style.transition = "none"; stripEl.textContent = "";
    var n = 11, mid = 5;
    for (var i = 0; i < n; i++) stripEl.appendChild(cellEl(i === mid ? centerKind : randKind()));
    stripEl.style.transform = "translateX(" + offsetFor(mid, vw) + "px)";
  }
  function animateTo(stripEl, vw, finalKind, done) {
    var L = 30, total = 36;
    stripEl.style.transition = "none"; stripEl.textContent = "";
    for (var i = 0; i < total; i++) stripEl.appendChild(cellEl(i === L ? finalKind : randKind()));
    stripEl.style.transform = "translateX(" + offsetFor(3, vw) + "px)";
    void stripEl.offsetWidth;
    stripEl.style.transition = "transform 4.2s cubic-bezier(.12,.62,.12,1)";
    stripEl.style.transform = "translateX(" + offsetFor(L, vw) + "px)";
    var fin = false;
    function end() { if (fin) return; fin = true; stripEl.removeEventListener("transitionend", end); done(); }
    stripEl.addEventListener("transitionend", end);
    setTimeout(end, 4600);
  }

  function popup(prize, spinsLeft) {
    var k = kindOfPrize(prize), title, text;
    if (k === "empty") { title = "Tiếc quá!"; text = "Ô trống lần này. Chúc bạn may mắn ở lượt sau."; }
    else if (k === "spin") { title = "Chúc mừng nhận được"; text = "Bạn được thêm " + num(prize.amount) + " vé quay."; }
    else if (k === "xu") { title = "Chúc mừng nhận được"; text = num(prize.amount) + " Xu đã được cộng vào ví của bạn."; }
    else { title = "Chúc mừng nhận được"; text = "Vé nằm trong mục Vé Free của bạn, dùng khi bạn đặt đơn Chung Sức."; }
    var pop = h("div", { class: "hn-pop" },
      h("div", {}, h("h4", { text: title }), icon(k), h("b", { text: k === "empty" ? "" : prize.label, style: "display:block;font-size:18px" }),
        h("p", { text: text + (spinsLeft != null ? " Còn " + num(spinsLeft) + " vé quay." : "") }),
        h("button", { class: "hn-btn full", type: "button", text: "Chạm để tiếp tục", onclick: function () { pop.remove(); } })));
    pop.onclick = function (e) { if (e.target === pop) pop.remove(); };
    root.appendChild(pop);
  }

  async function doSpin(btn) {
    if (S.busy) return;
    if (!loggedIn()) { setMsg("Vui lòng đăng nhập để quay thưởng.", false); return; }
    if (!S.info || S.info.spins < 1) { setMsg("Bạn hết vé quay. Hãy nạp theo mốc hoặc mua thêm vé bên dưới.", false); return; }
    S.busy = true; btn.disabled = true; setMsg("", true);
    var res;
    try { res = await rpc("hn_spin", { p_request_id: rid() }); }
    catch (e) { S.busy = false; btn.disabled = false; setMsg(errText(e), false); return; }
    var stripEl = document.getElementById("hnStrip"), vw = document.getElementById("hnReel").clientWidth;
    var k = kindOfPrize(res.prize);
    animateTo(stripEl, vw, k, async function () {
      S.busy = false;
      popup(res.prize, res.spins);
      try { S.info = await rpc("hn_info"); } catch (e) {}
      S.lastKind = k; render();
    });
  }

  async function doBuy(btn) {
    if (S.busy) return;
    if (!loggedIn()) { setMsg("Vui lòng đăng nhập để mua vé.", false); return; }
    var cost = S.info.spinPrice * S.qty;
    if (!confirm("Mua " + S.qty + " vé quay với giá " + num(cost) + " Xu?")) return;
    S.busy = true; btn.disabled = true;
    try {
      var r = await rpc("hn_buy_spins", { p_qty: S.qty });
      S.info = await rpc("hn_info"); S.busy = false; render();
      setMsg("Đã mua " + S.qty + " vé quay. Bạn đang có " + num(r.spins) + " vé.", true);
    } catch (e) { S.busy = false; btn.disabled = false; setMsg(errText(e), false); }
  }

  async function doClaim(th, btn) {
    if (S.busy) return; S.busy = true; btn.disabled = true;
    try {
      var r = await rpc("hn_claim", { p_threshold: th });
      S.info = await rpc("hn_info"); S.busy = false; render();
      setMsg("Đã nhận " + num(r.added) + " vé quay. Bạn đang có " + num(r.spins) + " vé.", true);
    } catch (e) { S.busy = false; btn.disabled = false; setMsg(errText(e), false); }
  }

  /* ---------- các tab ---------- */
  function tabMoc() {
    var w = h("div"), i = S.info;
    w.appendChild(h("div", { class: "hn-note", text: "Tổng nạp " + monthLabel(i.monthKey) + ": " + num(i.monthTopup) + " Xu. Mỗi mốc nhận 1 lần mỗi tháng, chỉ tính tiền nạp từ lúc sự kiện mở." }));
    if (!i.milestones.length) w.appendChild(h("div", { class: "hn-empty", text: "Chưa có mốc nạp." }));
    i.milestones.forEach(function (m) {
      var pct = Math.min(100, Math.floor((i.monthTopup / m.threshold) * 100));
      var right;
      if (m.claimed) right = h("span", { class: "hn-tag", text: "Đã nhận" });
      else right = h("button", { class: "hn-btn ok", type: "button", text: "NHẬN", disabled: m.reached ? null : "disabled", onclick: function () { doClaim(m.threshold, this); } });
      if (!m.reached && !m.claimed) right.setAttribute("disabled", "disabled");
      w.appendChild(h("div", { class: "hn-row" }, icon("spin", 42),
        h("div", { class: "hn-grow" }, h("b", { text: "Nạp " + num(m.threshold) + " Xu: nhận " + num(m.spins) + " vé quay" }),
          h("div", { class: "hn-bar" }, h("i", { style: "width:" + (m.claimed ? 100 : pct) + "%" })),
          h("small", { text: m.claimed ? "Mốc này đã nhận trong tháng." : (m.reached ? "Bạn đã đạt mốc, bấm NHẬN." : "Còn thiếu " + num(m.threshold - i.monthTopup) + " Xu.") })),
        right));
    });
    return w;
  }

  function tabFree() {
    var w = h("div"), v = S.info.vouchers || [];
    w.appendChild(h("div", { class: "hn-note", text: "Vé Free 1: miễn phí 1 mã Rương SS. Vé Free 2: miễn phí 1 mã Full SK. Mỗi vé dùng cho 1 mã sự kiện, sẽ tạo đơn ngay trong mục Đơn hàng." }));
    if (!v.length) { w.appendChild(h("div", { class: "hn-empty", text: "Bạn chưa có Vé Free nào." })); return w; }
    v.forEach(function (x) {
      var isOne = x.kind === "free1", open = S.voucherOpen === x.id;
      var row = h("div", { class: "hn-row", style: open ? "flex-wrap:wrap" : "" }, icon(x.kind, 46),
        h("div", { class: "hn-grow" }, h("b", { text: isOne ? "Vé Free Chung Sức 1" : "Vé Free Chung Sức 2" }), h("small", { text: isOne ? "Miễn phí 1 mã Rương SS" : "Miễn phí 1 mã Full SK" })),
        h("button", { class: "hn-btn ok", type: "button", text: open ? "ĐÓNG" : "DÙNG", onclick: function () { S.voucherOpen = open ? null : x.id; render(); } }));
      if (open) {
        var inp = h("input", { class: "hn-in", placeholder: "Nhập 1 mã sự kiện", maxlength: "200", style: "flex-basis:100%" });
        row.appendChild(inp);
        row.appendChild(h("button", { class: "hn-btn full", type: "button", text: "XÁC NHẬN TẠO ĐƠN MIỄN PHÍ", onclick: async function () {
          var b = this; if (S.busy) return;
          if (!inp.value.trim()) { setMsg("Vui lòng nhập mã sự kiện.", false); return; }
          S.busy = true; b.disabled = true;
          try {
            var r = await rpc("hn_use_voucher", { p_voucher: x.id, p_code: inp.value });
            S.voucherOpen = null; S.info = await rpc("hn_info"); S.busy = false; render();
            setMsg("Đã tạo đơn " + r.orderId + ". Xem trong mục Đơn hàng.", true);
            try { if (window.loadCustomerOrderHistory) window.loadCustomerOrderHistory(); } catch (e) {}
          } catch (e) { S.busy = false; b.disabled = false; setMsg(errText(e), false); }
        } }));
      }
      w.appendChild(row);
    });
    return w;
  }

  function tabPrize() {
    var w = h("div");
    w.appendChild(h("div", { class: "hn-note", text: "Các ô có thể trúng. Kết quả do máy chủ quyết định ngẫu nhiên." }));
    (S.info.prizes || []).forEach(function (p) {
      var sub = p.kind === "free1" ? "Miễn phí 1 mã Rương SS" : p.kind === "free2" ? "Miễn phí 1 mã Full SK" : p.kind === "spin" ? "Cộng vào số vé quay của bạn" : p.kind === "xu" ? "Cộng thẳng vào ví Xu" : "Không có quà";
      w.appendChild(h("div", { class: "hn-row" }, icon(p.kind, 42), h("div", { class: "hn-grow" }, h("b", { text: p.label }), h("small", { text: sub }))));
    });
    return w;
  }

  function tabHist() {
    var w = h("div"), a = S.info.history || [];
    if (!a.length) { w.appendChild(h("div", { class: "hn-empty", text: "Bạn chưa quay lần nào." })); return w; }
    a.forEach(function (x) {
      var d = new Date(x.at);
      w.appendChild(h("div", { class: "hn-row" }, icon(x.kind, 36), h("div", { class: "hn-grow" }, h("b", { text: x.label }), h("small", { text: isNaN(d) ? "" : d.toLocaleString("vi-VN") }))));
    });
    return w;
  }

  function tabAdmin() {
    var w = h("div"), a = S.admin, s = a.settings;
    var sum = a.prizes.reduce(function (t, p) { return t + (p.active ? p.weight : 0); }, 0);
    w.appendChild(h("div", { class: "hn-note", text: "Đã quay " + num(a.totalSpins) + " lần. Vé Free chưa dùng: " + num(a.vouchersOut) + ", đã dùng: " + num(a.vouchersUsed) + ". Đã phát " + num(s.xu_pool_given) + "/" + num(s.xu_pool_total) + " Xu." }));
    var en = h("input", { type: "checkbox" }); en.checked = !!s.enabled;
    var pr = h("input", { class: "hn-in", value: String(s.spin_price), inputmode: "numeric" });
    var pool = h("input", { class: "hn-in", value: String(s.xu_pool_total), inputmode: "numeric" });
    var rs = h("input", { type: "checkbox" });
    w.appendChild(h("div", { class: "hn-card" },
      h("b", { text: "Cài đặt chung" }),
      h("label", { style: "display:block;margin:8px 0" }, en, " Bật sự kiện"),
      h("small", { text: "Giá 1 vé quay (Xu)" }), pr,
      h("small", { text: "Tổng Xu tối đa sự kiện được phát ra" }), pool,
      h("label", { style: "display:block;margin:8px 0;font-size:13px" }, rs, " Tính lại mốc nạp từ bây giờ"),
      h("button", { class: "hn-btn full", type: "button", text: "LƯU CÀI ĐẶT", onclick: async function () {
        try { await rpc("hn_admin_set_settings", { p_enabled: en.checked, p_spin_price: Number(pr.value), p_xu_pool_total: Number(pool.value), p_reset_count_from: rs.checked });
          S.admin = await rpc("hn_admin_get"); S.info = await rpc("hn_info"); render(); setMsg("Đã lưu cài đặt.", true); }
        catch (e) { setMsg(errText(e), false); } } })));
    w.appendChild(h("div", { class: "hn-note", text: "Bảng tỉ lệ: số càng lớn càng dễ trúng. Tỉ lệ thật = số của ô / tổng các ô đang bật (hiện tổng = " + sum + "). Ô Xu có thể đổi số Xu, ô vé quay đổi số vé. Giới hạn = tối đa bao nhiêu lần trúng (để trống = không giới hạn)." }));
    a.prizes.forEach(function (p) {
      var wt = h("input", { class: "hn-in", value: String(p.weight), inputmode: "numeric", style: "width:80px;margin:0" });
      var am = h("input", { class: "hn-in", value: String(p.amount), inputmode: "numeric", style: "width:90px;margin:0" });
      var mx = h("input", { class: "hn-in", value: p.max_total == null ? "" : String(p.max_total), inputmode: "numeric", placeholder: "∞", style: "width:70px;margin:0" });
      var ac = h("input", { type: "checkbox" }); ac.checked = !!p.active;
      var pct = sum > 0 && p.active ? (p.weight / sum * 100).toFixed(1) + "%" : "0%";
      var canAmt = p.kind === "xu" || p.kind === "spin";
      w.appendChild(h("div", { class: "hn-card", style: "padding:12px" },
        h("div", { style: "display:flex;align-items:center;gap:10px" }, icon(p.kind, 34), h("b", { text: p.label + " · " + pct + " · đã trúng " + p.given })),
        h("div", { style: "display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-top:8px" },
          h("div", {}, h("small", { text: "Tỉ lệ" }), wt),
          canAmt ? h("div", {}, h("small", { text: p.kind === "xu" ? "Số Xu" : "Số vé" }), am) : null,
          h("div", {}, h("small", { text: "Giới hạn" }), mx),
          h("label", { style: "font-size:13px" }, ac, " Bật"),
          h("button", { class: "hn-btn", type: "button", text: "LƯU", onclick: async function () {
            try { await rpc("hn_admin_save_prize", { p_id: p.id, p_weight: Number(wt.value), p_active: ac.checked, p_amount: canAmt ? Number(am.value) : null, p_max_total: mx.value.trim() === "" ? null : Number(mx.value) });
              S.admin = await rpc("hn_admin_get"); S.info = await rpc("hn_info"); render(); setMsg("Đã lưu ô " + p.label + ".", true); }
            catch (e) { setMsg(errText(e), false); } } }))));
    });
    return w;
  }

  /* ---------- vẽ màn hình ---------- */
  function render() {
    var keepScroll = elBody.scrollTop;
    elBody.textContent = "";
    if (!S.info) { elBody.appendChild(h("div", { class: "hn-empty", text: S.err || "Đang tải..." })); return; }
    var i = S.info, closed = !i.enabled;
    var bal = balanceText();
    elBody.appendChild(h("div", { class: "hn-chips" },
      h("div", { class: "hn-chip" }, icon("spin", 34), h("div", {}, h("b", { text: num(i.spins) }), h("small", { text: "Vé quay" }))),
      h("div", { class: "hn-chip" }, icon("xu", 34), h("div", {}, h("b", { text: bal || "—" }), h("small", { text: "Ví của bạn" })))));

    var reel = h("div", { class: "hn-reel", id: "hnReel" }, h("div", { class: "hn-strip", id: "hnStrip" }), h("div", { class: "hn-mark" }));
    var go = h("button", { class: "hn-go", type: "button", onclick: function () { doSpin(this); } }, "QUAY THƯỞNG", h("small", { text: closed ? "Sự kiện đang tạm đóng" : "Dùng 1 vé quay" }));
    if (closed || S.busy) go.disabled = true;
    elBody.appendChild(h("div", { class: "hn-card" }, reel, go, h("div", { class: "hn-msg", id: "hnMsg" }, closed ? "" : "")));

    var qtys = [1, 5, 10, 20];
    var buy = h("button", { class: "hn-btn full", type: "button", text: "MUA " + S.qty + " VÉ · " + num(i.spinPrice * S.qty) + " Xu", onclick: function () { doBuy(this); } });
    if (closed) buy.disabled = true;
    elBody.appendChild(h("div", { class: "hn-card" },
      h("div", { class: "hn-buy" }, icon("spin", 40), h("div", {}, h("h3", { text: "Mua thêm vé quay" }), h("small", { text: num(i.spinPrice) + " Xu / vé", style: "opacity:.75" }))),
      h("div", { class: "hn-qty" }, qtys.map(function (q) { return h("button", { type: "button", class: S.qty === q ? "on" : "", text: "x" + q, onclick: function () { S.qty = q; render(); } }); })),
      buy));

    var tabs = [["moc", "Mốc nạp"], ["free", "Vé Free" + ((i.vouchers || []).length ? " (" + i.vouchers.length + ")" : "")], ["giai", "Bảng giải"], ["su", "Lịch sử quay"]];
    if (S.admin) tabs.push(["adm", "Quản lý"]);
    elBody.appendChild(h("div", { class: "hn-tabs" }, tabs.map(function (t) { return h("button", { type: "button", class: S.tab === t[0] ? "on" : "", text: t[1], onclick: function () { S.tab = t[0]; render(); } }); })));
    elBody.appendChild(S.tab === "free" ? tabFree() : S.tab === "giai" ? tabPrize() : S.tab === "su" ? tabHist() : S.tab === "adm" && S.admin ? tabAdmin() : tabMoc());

    var stripEl = document.getElementById("hnStrip");
    buildIdle(stripEl, reel.clientWidth || 320, S.lastKind || "spin");
    elBody.scrollTop = keepScroll;
  }

  /* ---------- mở / đóng ---------- */
  var api = {
    open: function () {
      root.classList.add("on"); document.body.style.overflow = "hidden";
      if (!S.info) elBody.appendChild(h("div", { class: "hn-empty", text: "Đang tải..." }));
      load();
    },
    close: function () {
      root.classList.remove("on"); document.body.style.overflow = "";
    },
    _state: S
  };
  window.vklHn = api;
})();
