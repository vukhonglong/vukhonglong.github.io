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
    bells: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g fill="#ffc43d" stroke="#8f4b0b" stroke-width="3" stroke-linejoin="round"><path d="M5 43c5-5 6-11 6-20C11 11 18 5 27 5s16 6 16 18c0 9 1 15 6 20H5Z"/><path d="M24 43c5-5 6-11 6-20 0-12 7-18 16-18s16 6 16 18c0 9 1 15 6 20H24Z"/></g><path d="M18 48c2 8 15 8 17 0M37 48c2 8 15 8 17 0" fill="none" stroke="#ffd978" stroke-width="4" stroke-linecap="round"/><circle cx="27" cy="44" r="4" fill="#b96a0c"/><circle cx="46" cy="44" r="4" fill="#b96a0c"/></svg>',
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

  /* ---------- giao diện: cảnh đêm, khung máy quay gỗ ---------- */
  var CSS = "\
#vklHn{position:fixed;inset:0;z-index:2147482600;display:none;color:#fff3dc;font-family:inherit;background:#141c4a;overflow:hidden}\
#vklHn.on{display:block}\
#vklHn .hn-scene{position:absolute;inset:0;pointer-events:none}\
#vklHn .hn-scene svg{width:100%;height:100%;display:block}\
#vklHn .hn-st{animation:hnTw 3s ease-in-out infinite}\
@keyframes hnTw{0%,100%{opacity:.25}50%{opacity:1}}\
#vklHn .hn-scene2{display:none}\
@media (orientation:landscape){#vklHn .hn-scene{display:none}#vklHn .hn-scene2{display:block}#vklHn .hn-ln{display:none}}\
#vklHn .hn-ln{position:absolute;width:30px;height:40px;border-radius:42% 42% 46% 46%;background:linear-gradient(180deg,#ffd590,#ec6f2c);box-shadow:0 0 18px #ff9f4aaa;animation:hnFl 7s ease-in-out infinite alternate;opacity:.9}\
#vklHn .hn-ln:before{content:'';position:absolute;left:8px;right:8px;top:-5px;height:6px;border-radius:3px;background:#7a3b12}\
#vklHn .hn-ln:after{content:'';position:absolute;left:14px;width:2px;top:40px;height:14px;background:linear-gradient(#ffb84d,transparent)}\
@keyframes hnFl{from{transform:translateY(0) rotate(-3deg)}to{transform:translateY(-26px) rotate(3deg)}}\
#vklHn .hn-wrap{position:absolute;inset:0;display:flex;flex-direction:column}\
#vklHn .hn-top{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 6px}\
#vklHn .hn-logo{margin:0;font-size:27px;font-style:italic;font-weight:950;letter-spacing:.5px;color:#ffe9a8;text-shadow:0 2px 0 #9a4a10,0 0 16px #ffb84d99,2px 2px 0 #7a3b12,-1px -1px 0 #7a3b12}\
#vklHn .hn-help{width:30px;height:30px;border-radius:50%;border:2px solid #ffd27a;background:#3a2a6b;color:#ffe9a8;font-weight:950;font-size:16px;line-height:1;font-family:inherit;padding:0}\
#vklHn .hn-sp{flex:1}\
#vklHn .hn-x{width:44px;height:38px;border-radius:14px;border:1px solid #ffd27a99;background:linear-gradient(180deg,#8a4b2c,#5a2c18);color:#ffe9a8;font-size:20px;font-weight:950;font-family:inherit;padding:0}\
#vklHn .hn-res{display:flex;gap:8px;padding:2px 12px 8px}\
#vklHn .hn-rc{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:5px 6px 5px 8px;border-radius:12px;border:1px solid #ffffff2a;background:linear-gradient(180deg,#0e1330cc,#1b2150cc)}\
#vklHn .hn-rc b{flex:1;min-width:0;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
#vklHn .hn-plus{width:26px;height:26px;border-radius:7px;border:1px solid #ffd27a;background:linear-gradient(180deg,#d7924a,#9a5420);color:#fff;font-weight:950;font-size:18px;line-height:1;font-family:inherit;padding:0}\
#vklHn .hn-ic{display:inline-block;width:40px;height:40px;flex:none}#vklHn .hn-ic svg{width:100%;height:100%;display:block}\
#vklHn .hn-main{flex:1;position:relative;min-height:0}\
#vklHn .hn-rail{position:absolute;left:4px;top:6px;width:76px;display:flex;flex-direction:column;align-items:center;gap:6px;z-index:3}\
#vklHn .hn-dm{border:0;background:none;padding:0;display:flex;flex-direction:column;align-items:center;font-family:inherit;color:#fff}\
#vklHn .hn-dmq{position:relative;width:44px;height:44px;margin:9px 0 4px;transform:rotate(45deg);border-radius:9px;border:2px solid #e9b56a;background:linear-gradient(135deg,#27336f,#141c4a);box-shadow:0 3px 10px #0008,inset 0 0 10px #5b6bd0aa;display:flex;align-items:center;justify-content:center}\
#vklHn .hn-dm.on .hn-dmq{background:linear-gradient(135deg,#ff9a3c,#c9431c);box-shadow:0 0 16px #ff8a2eaa,inset 0 0 10px #ffd08a}\
#vklHn .hn-dmq .hn-ic{width:28px;height:28px;transform:rotate(-45deg)}\
#vklHn .hn-dml{padding:3px 6px;border-radius:9px;border:1px solid #6b78d4;background:#1a2368;font-size:10px;font-weight:900;white-space:nowrap}\
#vklHn .hn-dm.on .hn-dml{background:#27336f;border-color:#ffd27a}\
#vklHn .hn-bd{position:absolute;right:-6px;top:3px;min-width:18px;height:18px;border-radius:9px;background:#e11d48;color:#fff;font-size:11px;font-weight:950;display:flex;align-items:center;justify-content:center;transform:rotate(-45deg)}\
#vklHn .hn-stage{position:absolute;inset:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:0 12px calc(env(safe-area-inset-bottom,0px) + 40px) 84px}\
#vklHn .hn-prizes{position:relative;display:flex;justify-content:center;align-items:flex-start;gap:8px;margin:6px 0 2px}\
#vklHn .hn-arch{position:relative;width:88px;padding:14px 6px 22px;border:0;background:transparent;box-shadow:none;border-radius:0;text-align:center;color:#fff3dc}\
#vklHn .hn-arch.big{width:98px;margin-top:22px;padding-top:18px}\
#vklHn .hn-arch .hn-ic{width:46px;height:46px}#vklHn .hn-arch.big .hn-ic{width:54px;height:54px}\
#vklHn .hn-arch small{display:block;font-size:11px;font-weight:950;line-height:1.2;margin-top:2px;min-height:26px}\
#vklHn .hn-rb{position:absolute;left:-4px;right:-4px;bottom:-12px;padding:3px 0;border-radius:10px;background:linear-gradient(180deg,#ff6a3a,#c9261c);border:1px solid #ffd08a;color:#fff;font-size:13px;font-weight:950;font-style:italic;text-shadow:0 1px 2px #6a0d0d}\
#vklHn .hn-meds{display:flex;justify-content:center;gap:16px;margin:22px 0 10px}\
#vklHn .hn-med{width:50px;height:50px;border-radius:50%;border:2px solid #f0c27a;background:radial-gradient(circle at 35% 30%,#fff7df,#f0cf96);box-shadow:0 4px 10px #0007;display:flex;align-items:center;justify-content:center}\
#vklHn .hn-med .hn-ic{width:32px;height:32px}\
#vklHn .hn-cab{position:relative;margin:14px auto 0;max-width:340px;padding-top:14px}\
#vklHn .hn-roof{position:absolute;left:-8px;right:-8px;top:0;height:30px;border-radius:14px 14px 4px 4px;background:linear-gradient(180deg,#b87a56,#7a4330);border:2px solid #e3b074;box-shadow:0 5px 12px #0008;z-index:2}\
#vklHn .hn-roof:before,#vklHn .hn-roof:after{content:'';position:absolute;top:-8px;width:34px;height:18px;border-top:4px solid #e3b074;border-radius:50%}\
#vklHn .hn-roof:before{left:-4px;transform:rotate(-12deg)}#vklHn .hn-roof:after{right:-4px;transform:rotate(12deg)}\
#vklHn .hn-frame{position:relative;padding:28px 10px 0;border-radius:6px 6px 18px 18px;border:3px solid #9a5a3a;background:linear-gradient(180deg,#6b3b2a,#4b2619);box-shadow:0 10px 26px #000a}\
#vklHn .hn-win{display:flex;gap:6px;padding:8px;border-radius:26px;background:linear-gradient(180deg,#fffaf0,#f1e3c0);border:3px solid #d8b070;box-shadow:inset 0 0 14px #b8864a66}\
#vklHn .hn-col{position:relative;flex:1;height:112px;overflow:hidden;border-radius:16px;background:repeating-linear-gradient(115deg,#f8ecd0 0 10px,#f1e0b8 10px 20px);border:1px solid #d9b775}\
#vklHn .hn-cs{position:absolute;left:0;right:0;top:0;will-change:transform}\
#vklHn .hn-cell{height:96px;display:flex;align-items:center;justify-content:center}\
#vklHn .hn-cell .hn-ic{width:50px;height:50px}\
#vklHn .hn-base{padding:14px 6px 14px;text-align:center}\
#vklHn .hn-pills{display:flex;justify-content:center;gap:12px;margin-bottom:12px}\
#vklHn .hn-pill{padding:7px 16px;border-radius:20px;border:2px solid #f0a46a;background:linear-gradient(180deg,#d4693a,#a33a1c);color:#fff3dc;font-weight:950;font-size:13px;font-family:inherit;text-shadow:0 1px 2px #5a1a0a}\
#vklHn .hn-go{width:100%;border:2px solid #ffe08a;border-radius:30px;padding:10px 10px 12px;font-size:21px;font-weight:950;font-family:inherit;color:#7a2d05;background:linear-gradient(180deg,#fff0b0,#ffb52e);box-shadow:0 0 0 3px #b8601a,0 8px 20px #ff9a2e66;line-height:1.1}\
#vklHn .hn-go small{display:inline-flex;align-items:center;gap:5px;margin-bottom:3px;padding:2px 12px;border-radius:14px;background:#3a2a1dcc;color:#fff3dc;font-size:13px}\
#vklHn .hn-go small .hn-ic{width:18px;height:18px}\
#vklHn .hn-go:disabled{opacity:.55}\
#vklHn .hn-msg{min-height:20px;margin:10px 2px 0;font-size:13.5px;font-weight:800;line-height:1.4;text-align:center}\
#vklHn .hn-msg.bad{color:#ffaeb0}#vklHn .hn-msg.good{color:#7af3cf}\
#vklHn .hn-sheet{position:absolute;inset:0;z-index:6;background:#000b;display:flex;align-items:flex-end;justify-content:center}\
#vklHn .hn-panel{width:100%;max-width:520px;max-height:84%;display:flex;flex-direction:column;border-radius:26px 26px 0 0;border:2px solid #e3b074;border-bottom:0;background:linear-gradient(180deg,#1f2866,#121840);box-shadow:0 -10px 30px #000a}\
#vklHn .hn-ph{display:flex;align-items:center;gap:10px;padding:14px 16px 10px}\
#vklHn .hn-ph h3{flex:1;margin:0;font-size:19px;font-weight:950;color:#ffe9a8}\
#vklHn .hn-pb{overflow:auto;-webkit-overflow-scrolling:touch;padding:4px 14px calc(env(safe-area-inset-bottom,0px) + 22px)}\
#vklHn .hn-card{border-radius:20px;border:1px solid #ffd27a55;background:#ffffff10;padding:14px;margin-bottom:12px}\
#vklHn .hn-buy{display:flex;align-items:center;gap:10px;flex-wrap:wrap}\
 #vklHn .hn-buy>.hn-ic{display:block!important;visibility:visible!important;opacity:1!important;width:54px!important;height:54px!important;flex:0 0 54px!important}\
 #vklHn .hn-buy>.hn-ic svg{display:block!important;width:100%!important;height:100%!important}\
 #vklHn .hn-dmq>.hn-ic{display:block!important;visibility:visible!important;opacity:1!important}\
#vklHn .hn-buy h3{margin:0 0 2px;font-size:16px}\
#vklHn .hn-qty{display:flex;gap:8px;margin:10px 0}\
#vklHn .hn-qty button{flex:1;padding:10px 0;border-radius:12px;border:1px solid #ffffff33;background:#ffffff12;color:#fff;font-weight:900;font-size:15px;font-family:inherit}\
#vklHn .hn-qty button.on{border-color:#ffd27a;background:linear-gradient(120deg,#ff8a1e,#e11d63)}\
#vklHn .hn-btn{border:1px solid #ffd27a88;border-radius:14px;padding:12px 14px;font-weight:900;font-size:14px;color:#fff;font-family:inherit;background:linear-gradient(120deg,#3d59e8,#7651df)}\
#vklHn .hn-btn.full{width:100%}#vklHn .hn-btn.ok{background:linear-gradient(120deg,#159d9a,#28c99a);border-color:#6df0d099}\
#vklHn .hn-btn:disabled{opacity:.45}\
#vklHn .hn-row{display:flex;align-items:center;gap:12px;padding:12px;border-radius:16px;border:1px solid #ffffff22;background:#ffffff0d;margin-bottom:10px}\
#vklHn .hn-row .hn-grow{flex:1;min-width:0}\
#vklHn .hn-row b{display:block;font-size:14.5px;line-height:1.3;word-break:break-word}\
#vklHn .hn-row small{display:block;font-size:12px;opacity:.7;line-height:1.4;margin-top:2px}\
#vklHn .hn-bar{height:8px;border-radius:99px;background:#ffffff1f;margin-top:7px;overflow:hidden}\
#vklHn .hn-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#28c99a,#ffd24a)}\
#vklHn .hn-tag{font-size:12px;font-weight:900;padding:5px 10px;border-radius:99px;background:#2fd3a033;color:#6ff0c6;white-space:nowrap}\
#vklHn .hn-note{font-size:12.5px;opacity:.8;line-height:1.5;margin:4px 2px 12px}\
#vklHn .hn-empty{text-align:center;opacity:.65;padding:22px 8px;font-weight:700}\
#vklHn input.hn-in{width:100%;box-sizing:border-box;padding:11px;margin:6px 0;border-radius:12px;border:1px solid #ffffff33;background:#0b1126;color:#fff;font-size:14px;font-family:inherit}\
#vklHn .hn-rules li{margin:0 0 8px;font-size:13.5px;line-height:1.5}\
#vklHn .hn-turn{display:none;position:absolute;inset:0;z-index:60;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center;background:linear-gradient(180deg,#1b1f55,#0d0f30);color:#ffe9a8}\
#vklHn .hn-turn b{font-size:20px;font-weight:950}#vklHn .hn-turn span{font-size:14px;font-weight:700;opacity:.85;line-height:1.5}\
#vklHn .hn-phone{width:64px;height:108px;border:5px solid #ffd27a;border-radius:14px;position:relative;animation:hnTurn 2.4s ease-in-out infinite}\
#vklHn .hn-phone:after{content:'';position:absolute;left:50%;bottom:6px;width:18px;height:4px;margin-left:-9px;border-radius:3px;background:#ffd27a}\
@keyframes hnTurn{0%,25%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}\
#vklHn .hn-turn button{margin-top:6px;padding:9px 22px;border-radius:14px;border:2px solid #ffd27a;background:#5a3420;color:#ffe9a8;font-weight:900;font-size:14px}\
@media (orientation:portrait){#vklHn .hn-turn{display:flex}}\
#vklHn .hn-rot{display:none;margin:4px 0 8px;padding:7px 10px;border-radius:12px;border:1px dashed #ffd27a99;background:#ffffff14;color:#ffe9a8;font-size:12.5px;font-weight:800;text-align:center}\
@media (orientation:portrait){#vklHn .hn-rot{display:block}}\
@media (orientation:landscape){\
#vklHn .hn-top{padding:calc(env(safe-area-inset-top,0px) + 6px) 14px 2px 64px}\
#vklHn .hn-logo{font-size:24px}\
#vklHn .hn-res{position:absolute;top:calc(env(safe-area-inset-top,0px) + 8px);right:68px;padding:0;width:330px;z-index:4}\
#vklHn .hn-rc{padding:3px 5px 3px 8px}\
#vklHn .hn-rail{gap:0;bottom:4px;overflow:auto;width:78px;scrollbar-width:none}\
#vklHn .hn-dmq{width:34px;height:34px;margin:8px 0 3px}\
#vklHn .hn-dmq .hn-ic{width:22px;height:22px}\
#vklHn .hn-stage>.hn-rot{display:none}\
#vklHn .hn-arch{width:104px}#vklHn .hn-arch.big{width:116px}\
#vklHn .hn-base{padding:8px 6px 8px}#vklHn .hn-pills{margin-bottom:8px}\
#vklHn .hn-go{padding:5px 10px 8px;font-size:19px}\
#vklHn .hn-msg{margin:6px 2px 0;min-height:16px}\
}\
#vklHn .hn-pop{position:absolute;inset:0;z-index:9;background:#000c;display:flex;align-items:center;justify-content:center;padding:20px}\
#vklHn .hn-pop>div{width:100%;max-width:340px;border-radius:26px;padding:22px 18px;text-align:center;background:linear-gradient(180deg,#fff6dc,#f5dca0);color:#5a2a00;border:2px solid #ffd27a;box-shadow:0 14px 40px #000a}\
#vklHn .hn-pop h4{margin:0 0 8px;font-size:20px;font-weight:950;color:#c9461a}\
#vklHn .hn-pop .hn-ic{width:88px;height:88px;margin:6px 0}\
#vklHn .hn-pop .hn-btn{background:linear-gradient(180deg,#e63a52,#a8132a);border:2px solid #f3c14f;color:#ffe9a8;text-shadow:0 1px 2px #5a0a16;box-shadow:0 4px 12px #a8132a88,inset 0 0 0 2px #ffffff22}\
#vklHn .hn-pop p{margin:6px 0 14px;font-weight:800;line-height:1.45;font-size:15px}\
@media (orientation:landscape){\
#vklHn .hn-wrap{background:linear-gradient(90deg,#07132a22,#07132a08)}\
#vklHn .hn-top{padding:calc(env(safe-area-inset-top,0px) + 5px) 2vw 0 2vw}\
#vklHn .hn-logo{font-size:clamp(18px,2vw,30px)}\
#vklHn .hn-res{top:calc(env(safe-area-inset-top,0px) + 8px);right:5vw;width:min(300px,28vw)}\
#vklHn .hn-rail{left:1vw;bottom:2vh;width:64px;gap:2px}\
#vklHn .hn-stage{grid-template-columns:minmax(0,1fr) minmax(290px,36%);column-gap:3vw;align-items:center;padding:2vh 5vw 3vh 7vw}\
#vklHn .hn-stage>.hn-prizes{gap:clamp(8px,1.5vw,24px);align-items:center;margin:0}\
#vklHn .hn-arch{width:clamp(82px,11vw,170px);padding:clamp(12px,2vh,24px) 8px 28px;border-radius:48px 48px 18px 18px}\
#vklHn .hn-arch.big{width:clamp(92px,12vw,185px);margin-top:3vh;padding-top:clamp(16px,2.5vh,30px)}\
#vklHn .hn-arch .hn-ic{width:clamp(42px,5vw,76px);height:clamp(42px,5vw,76px)}\
#vklHn .hn-arch.big .hn-ic{width:clamp(48px,5.5vw,84px);height:clamp(48px,5.5vw,84px)}\
#vklHn .hn-arch small{font-size:clamp(11px,1.15vw,17px)}\
#vklHn .hn-rb{font-size:clamp(12px,1.3vw,18px);padding:5px 2px}\
#vklHn .hn-stage>.hn-meds{gap:clamp(12px,3vw,42px);margin:5vh 0 0}\
#vklHn .hn-med{width:clamp(48px,7vw,104px);height:clamp(48px,7vw,104px)}\
#vklHn .hn-med .hn-ic{width:65%;height:65%}\
#vklHn .hn-stage>.hn-cab{max-width:none;width:100%;margin:0;padding-top:18px}\
#vklHn .hn-roof{height:clamp(24px,4vh,48px)}\
#vklHn .hn-frame{padding:clamp(20px,4vh,44px) 10px 0}\
#vklHn .hn-win{gap:clamp(5px,.8vw,12px);padding:clamp(7px,1vw,14px)}\
#vklHn .hn-col{height:clamp(110px,27vh,260px);border-radius:18px}\
#vklHn .hn-cell{height:clamp(92px,22vh,210px)}\
#vklHn .hn-cell .hn-ic{width:clamp(42px,5vw,72px);height:clamp(42px,5vw,72px)}\
#vklHn .hn-base{padding:clamp(10px,2vh,22px) 8px}\
#vklHn .hn-pills{gap:clamp(8px,1vw,16px);margin-bottom:clamp(8px,1.5vh,16px)}\
#vklHn .hn-pill{font-size:clamp(11px,1.1vw,16px);padding:clamp(6px,1vh,10px) clamp(10px,1.3vw,20px)}\
#vklHn .hn-go{font-size:clamp(17px,1.8vw,25px);padding:clamp(8px,1.5vh,16px)}\
}\
";

/* Giao dien Hoi Ngo mobile: hien thi doc, khong bat xoay ngang */
CSS += "\
#vklHn{background:#10183f}\
#vklHn .hn-wrap{overflow:hidden;background:linear-gradient(180deg,#10183f22,#11183c55)}\
#vklHn .hn-scene,#vklHn .hn-scene2{opacity:1}\
@media (orientation:portrait){\
#vklHn .hn-top{padding:calc(env(safe-area-inset-top,0px) + 9px) 14px 7px}\
#vklHn .hn-logo{font-size:26px;letter-spacing:1px}\
#vklHn .hn-res{padding:3px 12px 9px;gap:9px}\
#vklHn .hn-main{display:flex;flex-direction:column;min-height:0;overflow:auto;padding-bottom:calc(env(safe-area-inset-bottom,0px) + 12px)}\
#vklHn .hn-rail{position:relative;inset:auto;width:auto;display:flex;flex-direction:row;justify-content:space-evenly;align-items:center;gap:3px;padding:3px 7px 8px;z-index:3}\
#vklHn .hn-dm{min-width:0;flex:1}\
#vklHn .hn-dmq{width:38px;height:38px;margin:3px auto 4px;border-radius:11px}\
#vklHn .hn-dmq .hn-ic{width:23px;height:23px}\
#vklHn .hn-dml{font-size:9px;padding:3px 5px;white-space:normal;text-align:center;line-height:1.15;min-height:22px;display:flex;align-items:center;justify-content:center}\
#vklHn .hn-stage{position:relative;inset:auto;overflow:visible;display:flex;flex-direction:column;gap:8px;padding:2px 12px 18px}\
#vklHn .hn-stage>.hn-rot{display:none!important}\
#vklHn .hn-prizes{gap:7px;margin:5px 0 0;align-items:flex-end}\
#vklHn .hn-arch{flex:1;min-width:0;width:auto;padding:12px 4px 20px;border-radius:40px 40px 13px 13px}\
#vklHn .hn-arch.big{width:auto;margin-top:0;padding-top:15px}\
#vklHn .hn-arch .hn-ic{width:38px;height:38px}\
#vklHn .hn-arch.big .hn-ic{width:44px;height:44px}\
#vklHn .hn-arch small{font-size:10px;min-height:27px}\
#vklHn .hn-rb{font-size:11px;bottom:-10px}\
#vklHn .hn-meds{gap:15px;margin:9px 0 0}\
#vklHn .hn-med{width:42px;height:42px}\
#vklHn .hn-cab{width:100%;max-width:360px;margin:4px auto 0;padding-top:12px}\
#vklHn .hn-roof{height:25px}\
#vklHn .hn-frame{padding:24px 8px 0}\
#vklHn .hn-col{height:104px}\
#vklHn .hn-cell{height:88px}\
#vklHn .hn-cell .hn-ic{width:44px;height:44px}\
#vklHn .hn-base{padding:10px 5px 9px}\
#vklHn .hn-pills{gap:8px;margin-bottom:9px}\
#vklHn .hn-pill{flex:1;padding:8px 7px;font-size:12px}\
#vklHn .hn-go{font-size:19px;padding:10px}\
#vklHn .hn-msg{margin-top:7px}\
}\
@media (max-width:370px) and (orientation:portrait){\
#vklHn .hn-dmq{width:33px;height:33px}\
#vklHn .hn-dml{font-size:8px}\
#vklHn .hn-arch small{font-size:9px}\
#vklHn .hn-pill{font-size:11px}\
}\
#vklHn{background-color:#10183f;background-image:linear-gradient(180deg,rgba(8,13,40,.08),rgba(8,13,40,.16)),url('https://raw.githubusercontent.com/vukhonglong/vukhonglong.github.io/main/banners/CD12974F-25AA-4F1D-8E47-EC402EBDB94F.png');background-size:cover;background-position:center center;background-repeat:no-repeat}\
#vklHn .hn-scene{display:none!important}\
#vklHn .hn-wrap{background:transparent!important}\
#vklHn .hn-main{position:relative;display:flex;flex-direction:column;min-height:0;overflow:hidden;padding-bottom:0}\
#vklHn .hn-rail{position:relative;inset:auto;width:auto;display:flex;flex-direction:row;justify-content:space-evenly;align-items:center;gap:3px;padding:2px 7px 7px;z-index:3}\
#vklHn .hn-dm{min-width:0;flex:1}\
#vklHn .hn-dmq{width:34px;height:34px;margin:2px auto 3px}\
#vklHn .hn-dmq .hn-ic{width:21px;height:21px}\
#vklHn .hn-dml{font-size:9px;padding:3px 4px;white-space:normal;text-align:center;line-height:1.1;min-height:20px}\
#vklHn .hn-stage{position:absolute;isolation:isolate;inset:46px 0 0 0;flex:none;width:100%;height:auto;max-height:none;min-height:0;overflow:visible;padding:0;margin:0;background:none!important;user-select:none;-webkit-user-select:none;-webkit-user-drag:none;touch-action:pan-y}\
#vklHn .hn-stage:before{content:'';position:absolute;inset:0;z-index:-1;background:url('https://raw.githubusercontent.com/vukhonglong/vukhonglong.github.io/main/banners/FF66B227-B5A8-4434-BFB7-B7BD60DFD940.png') calc(50% + 3%) center/70% 70% no-repeat;pointer-events:none;-webkit-user-drag:none;user-select:none;filter:contrast(1.08) saturate(1.12)}\
#vklHn .hn-stage>.hn-rot{display:none!important}\
#vklHn .hn-prizes{position:absolute;left:16.5%;top:16%;width:37%;height:40%;display:block;margin:0;pointer-events:none}\
#vklHn .hn-arch{position:absolute;display:block;width:30%;height:84%;min-width:0;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;color:#713516}\
#vklHn .hn-arch:nth-child(1){left:0;top:24%}\
#vklHn .hn-arch:nth-child(2){left:31%;top:29%}\
#vklHn .hn-arch:nth-child(3){left:64%;top:-8%}\
#vklHn .hn-arch .hn-ic,#vklHn .hn-arch .hn-rb{display:none!important}\
#vklHn .hn-arch small{position:absolute;left:5%;right:5%;top:30%;min-height:0;margin:0;font-size:clamp(6px,1.65vw,10px);line-height:1.1;font-weight:900;text-align:center;color:#8b4b25;text-shadow:0 1px 1px #fff8}\
#vklHn .hn-meds{display:none!important}\
#vklHn .hn-stage>.hn-cab{position:absolute;left:58%;top:15%;width:32%;height:66%;max-width:none;margin:0;padding:0}\
#vklHn .hn-roof{display:none!important}\
#vklHn .hn-frame{position:absolute;inset:0;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none}\
#vklHn .hn-win{position:absolute;left:11%;top:4%;width:78%;height:47%;box-sizing:border-box;display:flex;gap:3%;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none}\
#vklHn .hn-col{height:100%;min-width:0;border:0;border-radius:10px;background:transparent;overflow:hidden}\
#vklHn .hn-cell{height:100%}\
#vklHn .hn-cell .hn-ic{width:78%;height:78%}\
#vklHn .hn-base{position:absolute;inset:0;padding:0;text-align:center}\
#vklHn .hn-pills{position:absolute;left:12%;top:63%;width:76%;height:12%;display:flex;gap:4%;margin:0}\
#vklHn .hn-pill{flex:1;min-width:0;height:100%;padding:0;border:0;border-radius:20px;background:transparent;color:transparent;font-size:0;text-shadow:none;box-shadow:none}\
#vklHn .hn-go{position:absolute;left:19%;top:80%;width:62%;height:16%;padding:0;border:0;border-radius:28px;background:transparent;color:transparent;font-size:0;box-shadow:none;text-shadow:none}\
#vklHn .hn-go small,#vklHn .hn-go div{opacity:0;font-size:0}\
#vklHn .hn-msg{position:absolute;left:0;right:0;top:100%;margin:2px 0 0;min-height:16px;font-size:11px;color:#ffe9a8}\
#vklHn .hn-arch small,#vklHn .hn-arch .hn-ic,#vklHn .hn-idle{display:none!important}\
#vklHn .hn-roll{position:absolute;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 45%,rgba(90,12,26,.86),rgba(22,4,12,.93) 75%);opacity:0;transition:opacity .25s}\
#vklHn .hn-roll.on{opacity:1}\
#vklHn .hn-band{position:relative;width:min(86%,920px);height:var(--bh);overflow:hidden;border-top:4px solid #f3c14f;border-bottom:4px solid #f3c14f;background:linear-gradient(180deg,#7d1022,#b01c32 50%,#7d1022);box-shadow:inset 0 0 0 2px #6a0c1c,inset 0 0 40px #4a0814,0 0 46px #ffb83a66}\
#vklHn .hn-trk{position:absolute;left:50%;top:0;bottom:0;display:flex;align-items:center;will-change:transform}\
#vklHn .hn-rcard{box-sizing:border-box;flex:none;width:var(--cw);height:var(--ch);margin-right:var(--cg);border-radius:14px;border:3px solid #f3c14f;background:linear-gradient(180deg,#fff3cf,#ffdc95 60%,#ffe9b8);box-shadow:inset 0 0 0 3px #b01c32,inset 0 0 0 5px #ffe9a8,0 4px 12px #0007;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;color:#8a0f22;font-weight:950}\
#vklHn .hn-rcard .hn-ic{width:56%;height:auto;aspect-ratio:1}\
#vklHn .hn-rcard.hn-image-card{padding:7px;gap:5px}\
#vklHn .hn-rcard.hn-image-card img{display:block;width:100%;height:calc(100% - 24px);min-height:0;object-fit:contain;border-radius:8px}\
#vklHn .hn-rcard.hn-image-card small{font-size:clamp(10px,1.3vw,15px);line-height:1.15}\
#vklHn .hn-rcard small{font-size:clamp(10px,1.6vw,14px);line-height:1.15;padding:0 4px}\
#vklHn .hn-rcard.win{animation:hnWin .5s ease-out 2}\
@keyframes hnWin{50%{transform:scale(1.08);box-shadow:0 0 26px #fff0b0}}\
#vklHn .hn-sel{position:absolute;left:50%;top:50%;width:calc(var(--cw) + 16px);height:calc(var(--ch) + 16px);margin:calc((var(--ch) + 16px)/-2) 0 0 calc((var(--cw) + 16px)/-2);pointer-events:none;filter:drop-shadow(0 0 10px #ff8a4c)}\
#vklHn .hn-sel svg{width:100%;height:100%;overflow:visible}\
#vklHn .hn-sf{position:absolute;top:0;bottom:0;width:13%;z-index:3;background:repeating-linear-gradient(90deg,#b01c32 0 6px,#8a1024 6px 9px);box-shadow:0 0 14px #000a}\
#vklHn .hn-sf.l{left:0;border-radius:0 999px 999px 0/0 50% 50% 0;border-right:5px solid #f3c14f}\
#vklHn .hn-sf.r{right:0;border-radius:999px 0 0 999px/50% 0 0 50%;border-left:5px solid #f3c14f}\
#vklHn .hn-tet{position:absolute;left:50%;transform:translateX(-50%);top:calc(50% - var(--bh)/2 - 46px);padding:5px 22px;border-radius:999px;border:2px solid #f3c14f;background:linear-gradient(180deg,#c8233c,#8a0f22);color:#ffe9a8;font-weight:950;font-size:clamp(13px,2.2vw,18px);letter-spacing:.5px;box-shadow:0 3px 10px #0008;white-space:nowrap}\
#vklHn .hn-ln2{position:absolute;top:calc(50% - var(--bh)/2 - 6px);width:46px;z-index:4;transform-origin:50% 0;animation:hnSw 3.2s ease-in-out infinite}\
#vklHn .hn-ln2.a{left:calc(50% - min(86%,920px)/2 + 16px)}\
#vklHn .hn-ln2.b{left:calc(50% + min(86%,920px)/2 - 62px);animation-delay:-1.6s}\
@keyframes hnSw{50%{transform:rotate(7deg)}0%,100%{transform:rotate(-7deg)}}\
#vklHn .hn-pet{position:absolute;top:-20px;width:11px;height:11px;border-radius:50% 0 50% 0;pointer-events:none;opacity:.9;animation:hnFall linear infinite}\
@keyframes hnFall{to{transform:translate(40px,110vh) rotate(540deg)}}\
@media (prefers-reduced-motion:reduce){#vklHn .hn-pet,#vklHn .hn-ln2{animation:none}}\
@media (orientation:landscape){#vklHn .hn-top{padding-left:calc(env(safe-area-inset-left,0px) + 14px);padding-right:calc(env(safe-area-inset-right,0px) + 14px)}#vklHn .hn-res{position:absolute;top:auto;right:auto;left:calc(env(safe-area-inset-left,0px) + 10px);bottom:calc(env(safe-area-inset-bottom,0px) + 8px);width:auto;padding:0;gap:8px;z-index:7}#vklHn .hn-res .hn-rc{flex:none;min-width:118px;width:max-content}#vklHn .hn-res .hn-rc b{flex:1 0 auto;min-width:3ch;overflow:visible;text-overflow:clip}#vklHn .hn-res .hn-rc:nth-child(2){min-width:150px}}\
#vklHn .hn-col .hn-cs{opacity:0}\
#vklHn.hn-spinning .hn-col .hn-cs{opacity:1}\
#vklHn .hn-idle{position:absolute;inset:0;overflow:hidden;pointer-events:none;transition:opacity .2s}\
#vklHn.hn-spinning .hn-idle{opacity:0}\
#vklHn .hn-idle-row{display:flex;align-items:center;height:100%;width:max-content;animation:hnMq 22s linear infinite}\
#vklHn .hn-idle-row .hn-ic{flex:none;width:var(--ic,44px);height:var(--ic,44px);margin:0 calc(var(--ic,44px)*.55);opacity:.95}\
@keyframes hnMq{from{transform:translateX(0)}to{transform:translateX(-50%)}}\
@media (prefers-reduced-motion:reduce){#vklHn .hn-idle-row{animation:none}}\
@media (min-width:700px) and (orientation:landscape){\
#vklHn{background-size:100% 100%,min(112%,calc(100vh*2.165*1.12)) auto;background-size:100% 100%,min(112%,calc(100dvh*2.165*1.12)) auto;background-position:center center,center calc(100% + var(--dy,40px))}\
#vklHn .hn-rail{position:absolute;left:calc(env(safe-area-inset-left,0px) + 6px);top:6px;bottom:48px;width:72px;max-width:none;margin:0;display:flex;flex-direction:column;justify-content:flex-start;align-items:center;gap:2px;padding:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;z-index:5}\
#vklHn .hn-rail::-webkit-scrollbar{display:none}\
#vklHn .hn-dm{flex:none;min-width:0;width:100%}\
#vklHn .hn-dmq{width:30px;height:30px;margin:7px auto 3px;border-radius:8px}\
#vklHn .hn-dmq .hn-ic{width:19px;height:19px}\
#vklHn .hn-dml{font-size:9px;padding:2px 4px;min-height:0;line-height:1.1}\
}\
@media (min-width:700px){#vklHn .hn-stage{left:50%;right:auto;top:auto;bottom:0;width:min(112%,calc(100vh*2.165*1.12));width:min(112%,calc(100dvh*2.165*1.12));height:auto;aspect-ratio:1455/672;max-height:none;transform:translate(-50%,var(--dy,40px))}#vklHn .hn-rail{max-width:700px;margin:0 auto}#vklHn .hn-arch small{font-size:clamp(9px,1vw,14px)}}\
";
  var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  /* cảnh nền tự vẽ: bầu trời đêm, trăng, núi, sóng, đèn lồng */
var SCENE2 = '<svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>'+
'<linearGradient id="hlS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121848"/><stop offset=".55" stop-color="#2d3278"/><stop offset="1" stop-color="#8a5a98"/></linearGradient>'+
'<radialGradient id="hlM" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6de"/><stop offset=".75" stop-color="#ffe3ac"/><stop offset="1" stop-color="#ffc57a" stop-opacity="0"/></radialGradient>'+
'<linearGradient id="hlL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd590"/><stop offset="1" stop-color="#ec6f2c"/></linearGradient>'+
'<linearGradient id="hlW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#46a0c8"/><stop offset="1" stop-color="#17508a"/></linearGradient>'+
'<linearGradient id="hlW2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a6fa6"/><stop offset="1" stop-color="#0d2f66"/></linearGradient>'+
'</defs><rect width="800" height="400" fill="url(#hlS)"/>'+
'<circle cx="40" cy="30" r="1.2" fill="#fff" opacity=".7"/><circle cx="120" cy="80" r="1" fill="#fff" opacity=".7"/><circle cx="210" cy="20" r="1.4" fill="#fff" opacity=".7"/><circle cx="380" cy="60" r="1" fill="#fff" opacity=".7"/><circle cx="560" cy="25" r="1.2" fill="#fff" opacity=".7"/><circle cx="610" cy="70" r="1" fill="#fff" opacity=".7"/><circle cx="760" cy="30" r="1.3" fill="#fff" opacity=".7"/><circle cx="700" cy="160" r="1" fill="#fff" opacity=".7"/><circle cx="90" cy="150" r="1" fill="#fff" opacity=".7"/><circle cx="330" cy="130" r="1" fill="#fff" opacity=".7"/>'+
'<circle cx="430" cy="215" r="120" fill="url(#hlM)" opacity=".6"/><circle cx="430" cy="215" r="82" fill="#fff0cc"/>'+
'<path d="M250 250 Q330 195 430 235 Q540 190 640 250 L640 300 L250 300Z" fill="#e9a25a" opacity=".55"/>'+
'<g fill="#3a2a5e" opacity=".7"><rect x="352" y="232" width="12" height="26"/><path d="M344 234 L358 222 L372 234Z"/><path d="M347 246 L358 237 L369 246Z"/></g>'+
'<path d="M0 0 H70 Q40 60 90 120 Q150 190 120 260 Q95 320 150 400 H0Z" fill="url(#hlW)" opacity=".95"/>'+
'<path d="M20 90 Q70 110 60 160 Q50 200 100 230" stroke="#eaf6ff" stroke-width="5" fill="none" opacity=".8" stroke-linecap="round"/>'+
'<path d="M0 300 Q120 240 230 300 T470 310 T800 290 V400 H0Z" fill="url(#hlW)"/>'+
'<path d="M0 340 Q140 290 280 345 T560 345 T800 330 V400 H0Z" fill="url(#hlW2)"/>'+
'<path d="M620 400 Q640 330 720 320 Q790 312 800 270 V400Z" fill="#f2e3c9" opacity=".85"/>'+
'<path d="M0 60 Q60 40 110 70 Q150 50 190 75 Q130 95 60 85Z" fill="#f0a755" opacity=".85"/>'+
'<path d="M620 60 Q690 35 760 70 Q800 55 800 85 Q720 100 640 88Z" fill="#f0a755" opacity=".8"/>'+
'<g transform="translate(300 60) scale(1)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g><g transform="translate(470 90) scale(1.5)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g><g transform="translate(650 40) scale(0.9)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g><g transform="translate(720 110) scale(0.8)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g><g transform="translate(60 300) scale(1.7)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g><g transform="translate(420 30) scale(0.7)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g><g transform="translate(150 50) scale(0.8)"><line x1="0" y1="-30" x2="0" y2="-6" stroke="#c9a15a" stroke-width="1.5"/><rect x="-11" y="-8" width="22" height="5" rx="2" fill="#8a4a1e"/><ellipse cx="0" cy="8" rx="13" ry="16" fill="url(#hlL)"/><rect x="-11" y="22" width="22" height="4" rx="2" fill="#8a4a1e"/><line x1="0" y1="26" x2="0" y2="44" stroke="#ffc46b" stroke-width="2"/><ellipse cx="0" cy="8" rx="20" ry="24" fill="#ff9f4a" opacity=".18"/></g></svg>';
  var SCENE = '<svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
    '<linearGradient id="hnSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a48"/><stop offset=".45" stop-color="#2a2f76"/><stop offset=".78" stop-color="#5d4091"/><stop offset="1" stop-color="#8b5094"/></linearGradient>' +
    '<radialGradient id="hnMoon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6de"/><stop offset=".7" stop-color="#ffe0a6"/><stop offset="1" stop-color="#ffc57a" stop-opacity=".0"/></radialGradient>' +
    '<linearGradient id="hnW1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a8fbd"/><stop offset="1" stop-color="#17507f"/></linearGradient>' +
    '<linearGradient id="hnW2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a74a8"/><stop offset="1" stop-color="#123d6c"/></linearGradient>' +
    '<linearGradient id="hnW3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c5189"/><stop offset="1" stop-color="#0b2250"/></linearGradient>' +
    '</defs><rect width="400" height="800" fill="url(#hnSky)"/>' +
    '<circle cx="290" cy="520" r="150" fill="url(#hnMoon)" opacity=".55"/><circle cx="290" cy="520" r="92" fill="#fff0cc"/>' +
    '<path d="M0 560 L60 520 L110 548 L170 500 L230 545 L300 510 L360 540 L400 520 L400 800 L0 800Z" fill="#3b3585" opacity=".75"/>' +
    '<path d="M0 610 C60 580 120 628 200 598 S340 580 400 610 L400 800 L0 800Z" fill="url(#hnW1)"/>' +
    '<path d="M0 665 C50 625 110 675 190 645 S330 625 400 665 L400 800 L0 800Z" fill="url(#hnW2)"/>' +
    '<path d="M0 725 C70 685 130 735 210 705 S340 685 400 725 L400 800 L0 800Z" fill="url(#hnW3)"/>' +
    '<g fill="none" stroke="#d8f3fb" stroke-width="2.2" stroke-linecap="round" opacity=".7"><path d="M24 612q22-26 52-6"/><path d="M200 600q24-24 54-4"/><path d="M290 650q20-22 46-4"/><path d="M60 668q24-24 54-4"/><path d="M230 720q22-22 50-4"/><path d="M-4 730q22-22 50-4"/></g>' +
    '<g fill="#fff">' + (function () { var a = "", i; for (i = 0; i < 26; i++) a += '<circle class="hn-st" cx="' + ((i * 97 + 31) % 400) + '" cy="' + ((i * 53 + 17) % 420) + '" r="' + (1 + (i % 3) * 0.6) + '" style="animation-delay:' + ((i % 7) * 0.4) + 's"/>'; return a; })() + '</g></svg>';

  root.innerHTML = DEFS;
  var scene = h("div", { class: "hn-scene", html: SCENE });
  var scene2 = h("div", { class: "hn-scene hn-scene2", html: SCENE2 });
  [[8, 90, 7], [78, 190, 9], [14, 330, 8], [88, 420, 10], [50, 520, 6]].forEach(function (l, i) {
    var d = h("div", { class: "hn-ln", style: "left:" + l[0] + "%;top:" + l[1] + "px;animation-duration:" + l[2] + "s;animation-delay:-" + i + "s;transform:scale(" + (0.7 + (i % 3) * 0.25) + ")" });
    scene.appendChild(d);
  });
  root.appendChild(scene); root.appendChild(scene2);
  var wrapEl = h("div", { class: "hn-wrap" });
  root.appendChild(wrapEl);
  root.appendChild(h("div", { class: "hn-turn" },
    h("div", { class: "hn-phone" }),
    h("b", { text: "Hãy xoay ngang điện thoại" }),
    h("span", { text: "Sự kiện Hội Ngộ cần xoay ngang màn hình. Nhớ tắt khóa xoay màn hình của iPhone (Trung tâm điều khiển)." }),
    h("button", { type: "button", text: "Đóng", onclick: function () { if (window.vklHn) window.vklHn.close(); } })));

/* ---------- dữ liệu ---------- */
  async function load() {
    try { S.info = await rpc("hn_info"); } catch (e) { S.info = null; S.err = errText(e); }
    if (S.admin === null && loggedIn()) {
      try { S.admin = await rpc("hn_admin_get"); } catch (e) { S.admin = false; }
    }
    if (S.admin) await loadStats();
    if (loggedIn()) { try { S.wins = await rpc("hn_recent_wins"); } catch (e) { S.wins = []; } }
    render();
  }
  async function loadStats() { try { S.stats = await rpc("hn_admin_stats"); } catch (e) { S.stats = null; } }
  function setMsg(t, good) { ["hnMsg", "hnMsg2"].forEach(function (id) { var m = document.getElementById(id); if (m) { m.textContent = t || ""; m.className = "hn-msg " + (good ? "good" : "bad"); } }); }

  /* ---------- cuộn ô ---------- */

  /* ---------- 4 cột quay dọc ---------- */
  var CH = 96, VH = 112;
  function randKind() { return KINDS[Math.floor(Math.random() * KINDS.length)]; }
  function kindOfPrize(p) { return p && p.kind ? p.kind : "empty"; }
  function cellEl(k) { return h("div", { class: "hn-cell", style: "height:" + CH + "px" }, icon(k)); }
  function idleRow() {
    var kinds = ["spin", "xu", "free1", "empty", "free2", "xu", "spin", "free1"], row = h("div", { class: "hn-idle-row" });
    for (var r = 0; r < 2; r++) kinds.forEach(function (k) { row.appendChild(icon(k)); });
    return h("div", { class: "hn-idle" }, row);
  }
  function sizeIdle() {
    var col = document.querySelector("#vklHn .hn-col"), idle = document.querySelector("#vklHn .hn-idle");
    if (col && idle && col.clientHeight > 20) idle.style.setProperty("--ic", Math.round(col.clientHeight * 0.5) + "px");
  }
  function measure(strips) { var p = strips[0] && strips[0].parentElement, hh = p ? p.clientHeight : 0; if (hh > 20) { CH = hh; VH = hh; } }
  function offY(idx) { return -(idx * CH) + (VH - CH) / 2; }
  function finalKinds(k) {
    if (k !== "empty") return [k, k, k, k];
    var a, ok = false;
    while (!ok) { a = [randKind(), randKind(), randKind(), randKind()]; ok = !(a[0] === a[1] && a[1] === a[2] && a[2] === a[3]); }
    return a;
  }
  function buildIdle(strips) {
    measure(strips);
    strips.forEach(function (el, c) {
      el.style.transition = "none"; el.textContent = "";
      for (var i = 0; i < 5; i++) el.appendChild(cellEl(i === 2 ? ((S.last && S.last[c]) || randKind()) : randKind()));
      el.style.transform = "translateY(" + offY(2) + "px)";
    });
  }
  function spinCols(strips, finals, done) {
    var L = 22, total = 26, longest = 0;
    measure(strips);
    strips.forEach(function (el, c) {
      el.style.transition = "none"; el.textContent = "";
      for (var i = 0; i < total; i++) el.appendChild(cellEl(i === L ? finals[c] : randKind()));
      el.style.transform = "translateY(" + offY(2) + "px)";
    });
    void strips[0].offsetWidth;
    strips.forEach(function (el, c) {
      var dur = 2.4 + c * 0.6; longest = Math.max(longest, dur);
      el.style.transition = "transform " + dur + "s cubic-bezier(.16,.6,.16,1)";
      el.style.transform = "translateY(" + offY(L) + "px)";
    });
    setTimeout(done, longest * 1000 + 250);
  }
  function popup(prize, spinsLeft) {
    var k = kindOfPrize(prize), title, text;
    if (k === "empty") { title = "Tiếc quá!"; text = "Ô trống lần này. Chúc bạn may mắn ở lượt sau."; }
    else if (k === "spin") { title = "Chúc mừng nhận được"; text = "Bạn được thêm " + num(prize.amount) + " vé quay."; }
    else if (k === "xu") { title = "Chúc mừng nhận được"; text = num(prize.amount) + " Xu đã được cộng vào ví của bạn."; }
    else { title = "Chúc mừng nhận được"; text = "Vé nằm trong mục Vé Free của bạn, dùng khi bạn đặt đơn Chung Sức."; }
    var pop = h("div", { class: "hn-pop" },
      h("div", {}, h("h4", { text: title }), h("b", { text: k === "empty" ? "" : prize.label, style: "display:block;font-size:18px" }),
        h("p", { text: text + (spinsLeft != null ? " Còn " + num(spinsLeft) + " vé quay." : "") }),
        h("button", { class: "hn-btn full", type: "button", text: "Chạm để tiếp tục", onclick: function () { pop.remove(); } })));
    pop.onclick = function (e) { if (e.target === pop) pop.remove(); };
    root.appendChild(pop);
  }


  var mvOld = null;
  function fullBleed(on) {
    try {
      var mv = document.querySelector('meta[name="viewport"]');
      if (!mv) return;
      if (on) { if (mvOld === null) mvOld = mv.getAttribute("content") || ""; if (!/viewport-fit/.test(mvOld)) mv.setAttribute("content", mvOld + ", viewport-fit=cover"); }
      else if (mvOld !== null) { mv.setAttribute("content", mvOld); mvOld = null; }
    } catch (e) {}
  }
  var KLAB = { spin: "Vé quay", xu: "Xu", empty: "Chúc may mắn", free1: "Free Rương SS", free2: "Free Full SK" };
  function selFrame() {
    var ns = "http://www.w3.org/2000/svg", d = document.createElement("div");
    d.className = "hn-sel";
    d.innerHTML = '<svg viewBox="0 0 100 140" preserveAspectRatio="none"><defs><linearGradient id="hnSg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ff0d0"/><stop offset=".5" stop-color="#ffb066"/><stop offset="1" stop-color="#ff6a3c"/></linearGradient></defs>' +
      '<rect x="2" y="4" width="96" height="132" rx="10" fill="none" stroke="#ff9a5c" stroke-width="2.6"/>' +
      '<path d="M14 4 C30 -8 46 6 58 2 C72 -4 86 4 96 22 C90 10 78 8 68 12 C54 18 40 4 28 8Z" fill="url(#hnSg)" opacity=".95"/>' +
      '<path d="M86 136 C70 148 54 134 42 138 C28 144 14 136 4 118 C10 130 22 132 32 128 C46 122 60 136 72 132Z" fill="url(#hnSg)" opacity=".95"/>' +
      '<path d="M50 -4 l3 6 6 3 -6 3 -3 6 -3 -6 -6 -3 6 -3z M50 134 l3 6 6 3 -6 3 -3 6 -3 -6 -6 -3 6 -3z" fill="#fff6e0"/></svg>';
    return d;
  }
  function rollerSpin(prize, done) {
    var H = root.clientHeight || 390, bh = Math.round(H * 0.56), ch = Math.round(bh * 0.74), cw = Math.round(ch * 0.74), cg = Math.round(cw * 0.16);
    var winKind = kindOfPrize(prize), pool = ["empty", "spin", "xu", "free1", "free2", "xu", "spin", "empty"];
    var N = 34, target = 28, trk = h("div", { class: "hn-trk" }), cards = [];
    var greenCardBanner = "CE2B3EEB-78F6-4829-B1DD-EA90C5C6BFB5.png";
    var goldBanner = "7B98D543-A2DA-4389-96EC-39B43665362A.png";
    var coinPouchBanner = "17551079-4479-4C6F-AB9C-06337D598AF0.png";
    var spinBanner = "5CAD0918-4181-40F4-A0BD-BC04D149A949.png";
    var emptyBanner = "FEB227AC-A294-4AF8-8BCC-7221422A9306.png";
    var showBannerCards = window.matchMedia && window.matchMedia("(orientation: landscape)").matches;
    for (var i = 0; i < N; i++) {
      var k = i === target ? winKind : pool[Math.floor(Math.random() * pool.length)];
      var lab = i === target ? String((prize && prize.label) || KLAB[k]) : KLAB[k];
      var banner = k === "free1" ? greenCardBanner : (k === "free2" ? goldBanner : (k === "xu" ? coinPouchBanner : (k === "spin" ? spinBanner : (k === "empty" ? emptyBanner : ""))));
      var c = showBannerCards && banner
        ? h("div", { class: "hn-rcard hn-image-card" },
            h("img", { src: "https://raw.githubusercontent.com/vukhonglong/vukhonglong.github.io/main/banners/" + banner, alt: lab }),
            h("small", { text: lab }))
        : h("div", { class: "hn-rcard" }, icon(k), h("small", { text: lab }));
      cards.push(c); trk.appendChild(c);
    }
    var band = h("div", { class: "hn-band" }, trk, h("div", { class: "hn-sf l" }), h("div", { class: "hn-sf r" }), selFrame());
    var lant = '<svg viewBox="0 0 46 96" width="46"><line x1="23" y1="0" x2="23" y2="14" stroke="#f3c14f" stroke-width="2"/><rect x="15" y="12" width="16" height="6" rx="2" fill="#f3c14f"/><ellipse cx="23" cy="36" rx="20" ry="20" fill="#d62a42"/><path d="M23 16 C10 24 10 48 23 56 C36 48 36 24 23 16Z" fill="#ff5a6e" opacity=".55"/><rect x="15" y="54" width="16" height="6" rx="2" fill="#f3c14f"/><line x1="23" y1="60" x2="23" y2="92" stroke="#f3c14f" stroke-width="2.5"/><circle cx="23" cy="93" r="3.5" fill="#f3c14f"/><text x="23" y="42" text-anchor="middle" font-size="16" font-weight="900" fill="#ffe27a" font-family="serif">✦</text></svg>';
    var ov = h("div", { class: "hn-roll" }, band,
      h("div", { class: "hn-ln2 a", html: lant }), h("div", { class: "hn-ln2 b", html: lant }));
    for (var pi = 0; pi < 16; pi++) {
      var pet = h("span", { class: "hn-pet" });
      pet.style.left = Math.round(Math.random() * 100) + "%";
      pet.style.background = pi % 3 === 0 ? "#ff9ec0" : "#ffd23f";
      pet.style.animationDuration = (5 + Math.random() * 5).toFixed(1) + "s";
      pet.style.animationDelay = "-" + (Math.random() * 8).toFixed(1) + "s";
      ov.appendChild(pet);
    }
    ov.style.setProperty("--bh", bh + "px"); ov.style.setProperty("--ch", ch + "px"); ov.style.setProperty("--cw", cw + "px"); ov.style.setProperty("--cg", cg + "px");
    root.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add("on"); });
    var step = cw + cg, x0 = -(2 * step + cw / 2), xf = -(target * step + cw / 2), fin = false;
    function end() {
      if (fin) return; fin = true;
      cards[target].classList.add("win");
      setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); done(); }, 1300);
    }
    trk.style.transform = "translateX(" + x0 + "px)";
    try {
      var a = trk.animate([
        { transform: "translateX(" + x0 + "px)", filter: "blur(5px)" },
        { transform: "translateX(" + (x0 + (xf - x0) * 0.72) + "px)", filter: "blur(2px)", offset: 0.5 },
        { transform: "translateX(" + xf + "px)", filter: "blur(0px)" }
      ], { duration: 4600, delay: 1500, easing: "cubic-bezier(.16,.7,.12,1)", fill: "forwards" });
      a.onfinish = end;
      setTimeout(end, 8200);
    } catch (e) { trk.style.transform = "translateX(" + xf + "px)"; setTimeout(end, 800); }
  }
  async function doSpin(btn) {
    if (S.busy) return;
    if (!loggedIn()) { setMsg("Vui lòng đăng nhập để quay thưởng.", false); return; }
    if (!S.info || S.info.spins < 1) { setMsg("Bạn hết vé quay. Hãy nạp theo mốc hoặc mua thêm vé.", false); return; }
    S.busy = true; btn.disabled = true; setMsg("", true);
    var res;
    var reqId = rid();
    try {
      try { res = await rpc("hn_spin2", { p_request_id: reqId }); }
      catch (e0) {
        if (/hn_spin2|schema cache|does not exist|Could not find/i.test(errText(e0))) res = await rpc("hn_spin", { p_request_id: reqId });
        else throw e0;
      }
    }
    catch (e) { S.busy = false; btn.disabled = false; setMsg(errText(e), false); return; }
    var strips = [].slice.call(document.querySelectorAll("#vklHn .hn-cs"));
    root.classList.add("hn-spinning");
    var finals = finalKinds(kindOfPrize(res.prize));
    rollerSpin(res.prize, async function () {
      S.busy = false; S.last = finals; root.classList.remove("hn-spinning");
      popup(res.prize, res.spins);
      try { S.info = await rpc("hn_info"); } catch (e) {}
      try { S.wins = await rpc("hn_recent_wins"); } catch (e) {}
      render();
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
    var wins = S.wins || [];
    w.appendChild(h("div", { class: "hn-note", style: "margin-top:14px", text: "Người trúng giải lớn gần đây" }));
    if (!wins.length) w.appendChild(h("div", { class: "hn-empty", text: "Chưa có ai trúng giải lớn." }));
    wins.forEach(function (x) {
      w.appendChild(h("div", { class: "hn-row" }, icon(x.kind, 34), h("div", { class: "hn-grow" }, h("b", { text: x.name + " trúng " + x.label }), h("small", { text: new Date(x.at).toLocaleString("vi-VN") }))));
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

  function adminExtras(w) {
    var st = S.stats;
    if (st) {
      var k = st.byKind || {};
      w.appendChild(h("div", { class: "hn-card" },
        h("b", { text: "Thống kê" }),
        h("div", { class: "hn-note", text: "Hôm nay: " + num(st.spinsToday) + " lượt quay, " + num(st.playersToday) + " người chơi, đã phát " + num(st.xuPaidToday) + " Xu. Tổng: " + num(st.spinsTotal) + " lượt, " + num(st.playersTotal) + " người. Quỹ Xu: " + num(st.poolGiven) + "/" + num(st.poolTotal) + "." }),
        h("div", { class: "hn-note", text: "Đã trúng: ô trống " + num(k.empty || 0) + ", vé " + num(k.spin || 0) + ", Xu " + num(k.xu || 0) + ", Free Rương SS " + num(k.free1 || 0) + ", Free Full SK " + num(k.free2 || 0) + "." }),
        (st.bigWins || []).length ? h("div", {}, h("small", { text: "Giải lớn gần đây" }), (st.bigWins || []).slice(0, 8).map(function (x) {
          return h("div", { class: "hn-note", text: (x.name || "?") + " · " + x.label + " · " + new Date(x.at).toLocaleString("vi-VN") });
        })) : null));
      var dl = h("input", { class: "hn-in", value: String(st.dailyLimit), inputmode: "numeric" });
      var gp = h("input", { class: "hn-in", value: String(st.gapSeconds), inputmode: "numeric" });
      w.appendChild(h("div", { class: "hn-card" },
        h("b", { text: "Giới hạn chống spam" }),
        h("small", { text: "Tối đa lượt quay mỗi người mỗi ngày (0 = không giới hạn)" }), dl,
        h("small", { text: "Giây tối thiểu giữa 2 lượt quay" }), gp,
        h("button", { class: "hn-btn full", type: "button", text: "LƯU GIỚI HẠN", onclick: async function () {
          try { await rpc("hn_admin_set_limits", { p_daily_limit: Number(dl.value), p_gap_seconds: Number(gp.value) }); await loadStats(); render(); setMsg("Đã lưu giới hạn.", true); }
          catch (e) { setMsg(errText(e), false); } } })));
      var gl = (st.grants || []);
      if (gl.length) w.appendChild(h("div", { class: "hn-note", text: "Cộng vé gần đây: " + gl.map(function (g) { return g.target + " " + (g.qty > 0 ? "+" : "") + g.qty; }).join(" · ") }));
    }
    var tg = h("input", { class: "hn-in", placeholder: "ID số hoặc mã tài khoản người chơi" });
    var qt = h("input", { class: "hn-in", value: "5", inputmode: "numeric" });
    var nt = h("input", { class: "hn-in", placeholder: "Ghi chú (không bắt buộc)" });
    w.appendChild(h("div", { class: "hn-card" },
      h("b", { text: "Cộng / trừ vé quay cho người chơi" }),
      h("small", { text: "Người chơi" }), tg,
      h("small", { text: "Số vé (số âm để trừ)" }), qt, nt,
      h("button", { class: "hn-btn full", type: "button", text: "XÁC NHẬN", onclick: async function () {
        var q = Number(qt.value);
        if (!tg.value.trim() || !q) { setMsg("Nhập người chơi và số vé.", false); return; }
        if (!confirm("Cộng " + q + " vé cho " + tg.value.trim() + "?")) return;
        try { var r = await rpc("hn_admin_grant_spins", { p_target: tg.value.trim(), p_qty: q, p_note: nt.value.trim() });
          await loadStats(); render(); setMsg("Xong. Người chơi hiện có " + r.spins + " vé.", true); }
        catch (e) { setMsg(errText(e), false); } } })));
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
    adminExtras(w);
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

  /* ---------- vẽ màn hình ---------- */
  function topPrizes() {
    var ps = (S.info && S.info.prizes) || [], f2 = null, f1 = null, xu = null;
    ps.forEach(function (p) {
      if (p.kind === "free2") f2 = p; else if (p.kind === "free1") f1 = p;
      else if (p.kind === "xu" && (!xu || p.amount > xu.amount)) xu = p;
    });
    return { f2: f2, f1: f1, xu: xu };
  }
  function arch(kind, sub, rank, big) {
    return h("div", { class: "hn-arch" + (big ? " big" : "") }, icon(kind), h("small", { text: sub }), h("div", { class: "hn-rb", text: rank }));
  }
  var SHEETS = { moc: "Mốc nạp nhận vé", free: "Vé Free của bạn", buy: "Mua vé quay", giai: "Bảng giải", su: "Lịch sử quay", adm: "Quản lý", help: "Thể lệ" };
  function tabBuy() {
    var i = S.info, w = h("div"), qtys = [1, 5, 10, 20];
    var buy = h("button", { class: "hn-btn full", type: "button", text: "MUA " + S.qty + " VÉ · " + num(i.spinPrice * S.qty) + " Xu", onclick: function () { doBuy(this); } });
    if (!i.enabled) buy.disabled = true;
    w.appendChild(h("div", { class: "hn-card" },
      h("div", { class: "hn-buy" }, h("img", { class: "hn-ticket-img", src: "https://raw.githubusercontent.com/vukhonglong/vukhonglong.github.io/main/banners/5CAD0918-4181-40F4-A0BD-BC04D149A949.png", alt: "Vé hình chuông", style: "width:54px;height:54px;object-fit:contain;display:block;flex:none" }), h("div", {}, h("h3", { text: "Mua thêm vé quay" }), h("small", { text: num(i.spinPrice) + " Xu / vé", style: "opacity:.75" }))),
      h("div", { class: "hn-qty" }, qtys.map(function (q) { return h("button", { type: "button", class: S.qty === q ? "on" : "", text: "x" + q, onclick: function () { S.qty = q; render(); } }); })),
      buy));
    w.appendChild(h("div", { class: "hn-msg", id: "hnMsg2" }));
    return w;
  }
  function tabHelp() {
    var ul = h("ul", { class: "hn-rules", style: "padding-left:18px;margin:6px 0" });
    ["Mỗi lượt quay dùng 1 vé quay. Kết quả do máy chủ quyết định ngẫu nhiên.",
     "Vé quay có từ mốc nạp trong tháng (mỗi mốc nhận 1 lần mỗi tháng, chỉ tính tiền nạp từ lúc sự kiện mở) hoặc mua thêm với giá " + num(S.info.spinPrice) + " Xu mỗi vé.",
     "Ô Xu được cộng thẳng vào ví. Ô vé quay được cộng vào số vé quay của bạn. Ô trống là không có quà.",
     "Vé Free Chung Sức 1: miễn phí 1 mã Rương SS. Vé Free Chung Sức 2: miễn phí 1 mã Full SK. Mỗi vé dùng cho 1 mã sự kiện, đơn hiện trong mục Đơn hàng.",
     "Sự kiện có thể tạm đóng hoặc thay đổi tỉ lệ mà không báo trước."].forEach(function (t) { ul.appendChild(h("li", { text: t })); });
    return h("div", {}, ul);
  }
  function openSheet(k) { S.sheet = k; render(); }

  function render() {
    var keepStage = 0, keepPb = 0, st0 = wrapEl.querySelector(".hn-stage"), pb0 = wrapEl.querySelector(".hn-pb");
    if (st0) keepStage = st0.scrollTop; if (pb0) keepPb = pb0.scrollTop;
    wrapEl.textContent = "";
    if (!S.info) { wrapEl.appendChild(h("div", { class: "hn-empty", style: "margin-top:40vh", text: S.err || "Đang tải..." })); return; }
    var i = S.info, closed = !i.enabled, bal = balanceText(), tp = topPrizes();

    wrapEl.appendChild(h("div", { class: "hn-top" },
      h("h2", { class: "hn-logo", text: "Hội Ngộ" }),
      h("button", { class: "hn-help", type: "button", text: "?", "aria-label": "Thể lệ", onclick: function () { openSheet("help"); } }),
      h("span", { class: "hn-sp" }),
      h("button", { class: "hn-x", type: "button", text: "✕", "aria-label": "Đóng", onclick: function () { api.close(); } })));
    wrapEl.appendChild(h("div", { class: "hn-res" },
      h("div", { class: "hn-rc" }, h("img", { class: "hn-ticket-img", src: "https://raw.githubusercontent.com/vukhonglong/vukhonglong.github.io/main/banners/5CAD0918-4181-40F4-A0BD-BC04D149A949.png", alt: "Vé quay", style: "width:26px;height:26px;object-fit:contain;display:block;flex:none" }), h("b", { text: num(i.spins) }), h("button", { class: "hn-plus", type: "button", text: "+", "aria-label": "Mua vé", onclick: function () { openSheet("buy"); } })),
      h("div", { class: "hn-rc" }, icon("xu", 26), h("b", { text: bal || "—" }))));

    var vcount = (i.vouchers || []).length;
    function dm(key, label, kind, badge, on) {
      var b = h("button", { class: "hn-dm" + (on ? " on" : ""), type: "button", onclick: function () { if (key) openSheet(key); } },
        h("span", { class: "hn-dmq" }, kind === "bells" ? h("img", { class: "hn-ticket-img", src: "https://raw.githubusercontent.com/vukhonglong/vukhonglong.github.io/main/banners/5CAD0918-4181-40F4-A0BD-BC04D149A949.png", alt: "Vé hình chuông", style: "width:34px;height:34px;object-fit:contain;display:block" }) : icon(kind), badge ? h("span", { class: "hn-bd", text: String(badge) }) : null), h("span", { class: "hn-dml", text: label }));
      return b;
    }
    var rail = h("div", { class: "hn-rail" }, dm("moc", "Mốc nạp", "spin"), dm("free", "Vé Free", "free1", vcount), dm("buy", "Mua vé", "bells"), dm(null, "Quay thưởng", "free2", 0, true));
    if (S.admin) rail.appendChild(dm("adm", "Quản lý", "empty"));

    var stage = h("div", { class: "hn-stage" });
    stage.appendChild(h("div", { class: "hn-rot", text: "Xoay ngang điện thoại để xem giao diện đầy đủ như trong game." }));
    stage.appendChild(h("div", { class: "hn-prizes" },
      arch("free1", "Miễn phí 1 mã Rương SS", "Giải nhì"),
      arch("free2", "Miễn phí 1 mã Full SK", "Giải nhất", true),
      arch("xu", tp.xu ? num(tp.xu.amount) + " Xu" : "Xu thưởng", "Giải ba")));
    stage.appendChild(h("div", { class: "hn-meds" },
      h("div", { class: "hn-med" }, icon("spin")), h("div", { class: "hn-med" }, icon("xu")), h("div", { class: "hn-med" }, icon("empty"))));

    var cols = [0, 1, 2, 3].map(function () { return h("div", { class: "hn-col" }, h("div", { class: "hn-cs" })); });
    var go = h("button", { class: "hn-go", type: "button", onclick: function () { doSpin(this); } },
      h("small", {}, icon("spin"), "x1"), h("div", { text: "Quay thưởng" }));
    if (closed || S.busy) go.disabled = true;
    stage.appendChild(h("div", { class: "hn-cab" }, h("div", { class: "hn-roof" }),
      h("div", { class: "hn-frame" },
        h("div", { class: "hn-win" }, cols, idleRow()),
        h("div", { class: "hn-base" },
          h("div", { class: "hn-pills" },
            h("button", { class: "hn-pill", type: "button", text: "Bảng giải", onclick: function () { openSheet("giai"); } }),
            h("button", { class: "hn-pill", type: "button", text: "Lịch sử quay", onclick: function () { openSheet("su"); } })),
          go,
          h("div", { class: "hn-msg", id: "hnMsg", text: closed ? "Sự kiện đang tạm đóng." : "" })))));

    var main = h("div", { class: "hn-main" }, rail, stage);
    wrapEl.appendChild(main);

    if (S.sheet) {
      var body = S.sheet === "free" ? tabFree() : S.sheet === "giai" ? tabPrize() : S.sheet === "su" ? tabHist() : S.sheet === "buy" ? tabBuy() :
                 S.sheet === "help" ? tabHelp() : S.sheet === "adm" && S.admin ? tabAdmin() : tabMoc();
      if (S.sheet !== "buy") body.appendChild(h("div", { class: "hn-msg", id: "hnMsg2" }));
      var sh = h("div", { class: "hn-sheet", onclick: function (e) { if (e.target === sh) { S.sheet = null; render(); } } },
        h("div", { class: "hn-panel" },
          h("div", { class: "hn-ph" }, h("h3", { text: SHEETS[S.sheet] || "" }),
            h("button", { class: "hn-x", type: "button", text: "✕", onclick: function () { S.sheet = null; render(); } })),
          h("div", { class: "hn-pb" }, body)));
      wrapEl.appendChild(sh);
      sh.querySelector(".hn-pb").scrollTop = keepPb;
    }
    buildIdle([].slice.call(stage.querySelectorAll(".hn-cs")));
    sizeIdle();
    stage.scrollTop = keepStage;
  }

  /* ---------- mở / đóng ---------- */
  var api = {
    open: function () {
      root.classList.add("on"); document.body.style.overflow = "hidden"; fullBleed(true);
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) {}
      S.sheet = null;
      if (!S.info) wrapEl.appendChild(h("div", { class: "hn-empty", style: "margin-top:40vh", text: "Đang tải..." }));
      load();
    },
    close: function () {
      root.classList.remove("on"); document.body.style.overflow = ""; fullBleed(false);
    },
    _state: S
  };
  window.vklHn = api;
})();
