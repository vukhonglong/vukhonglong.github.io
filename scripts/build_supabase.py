#!/usr/bin/env python3
"""Tạo bản web chạy trên Supabase từ bản đang chạy trên Firestore.

Cách dùng (ở thư mục gốc):
  python3 scripts/build_supabase.py              tạo bản thử thu.html, vong-quay-thu.html
  python3 scripts/build_supabase.py --bao-tri    che index.html, wheel.html bằng màn hình bảo trì
  python3 scripts/build_supabase.py --chinh-thuc chuyển index.html, wheel.html sang Supabase
                                                 (gỡ màn hình bảo trì, xoá hai trang thử)
Mỗi chỗ cần sửa phải tìm thấy đúng như mô tả, nếu không script dừng ngay.
Chỉ ghi tệp khi cả hai trang đều sửa thành công.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


class Page:
    def __init__(self, name):
        self.name = name
        self.text = (ROOT / name).read_text(encoding="utf-8")

    def swap(self, old, new, times=1):
        found = self.text.count(old)
        if found != times:
            sys.exit(f"{self.name}: cần {times} chỗ, thấy {found}: {old[:80]!r}")
        self.text = self.text.replace(old, new)

    def cut(self, start, end, new, times=1, keep_end=True):
        """Thay đoạn bắt đầu từ `start` đến `end` (mặc định giữ lại `end`)."""
        found = self.text.count(start)
        if found != times:
            sys.exit(f"{self.name}: cần {times} chỗ bắt đầu, thấy {found}: {start[:80]!r}")
        position = 0
        for _ in range(times):
            first = self.text.index(start, position)
            last = self.text.find(end, first + len(start))
            if last < 0 or last - first > 6000:
                sys.exit(f"{self.name}: không thấy chỗ kết thúc {end[:80]!r} sau {start[:80]!r}")
            if not keep_end:
                last += len(end)
            self.text = self.text[:first] + new + self.text[last:]
            position = first + len(new)

    def save(self, name):
        (ROOT / name).write_text(self.text, encoding="utf-8")


SDK = '<script src="https://www.gstatic.com/firebasejs/10.12.2/{}"></script>\n'
SHIM = '<script src="vkl-supabase.js?v=2"></script>\n'
TEST_HEAD = '<meta name="robots" content="noindex,nofollow">\n</head>'
TEST_BADGE = ('<div style="position:fixed;left:8px;top:4px;z-index:2147483647;'
              'pointer-events:none;padding:5px 10px;border-radius:99px;background:#d9361e;'
              'color:#fff;font:700 11px sans-serif">BẢN THỬ SUPABASE</div>\n</body>')


MAINTENANCE_START = "<!--vkl-bao-tri-->"
MAINTENANCE_END = "<!--/vkl-bao-tri-->"
MAINTENANCE = (MAINTENANCE_START
               + '<div style="position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;'
               'justify-content:center;padding:24px;text-align:center;background:#101418;color:#fff;'
               'font:600 18px/1.6 sans-serif"><div>🛠️ Web đang nâng cấp hệ thống<br>'
               '<span style="font-weight:400;font-size:15px">Vui lòng quay lại sau ít phút.</span></div></div>'
               + MAINTENANCE_END)


def open_live(name):
    """Mở trang đang chạy, gỡ màn hình bảo trì nếu có."""
    page = Page(name)
    page.text = re.sub(re.escape(MAINTENANCE_START) + ".*?" + re.escape(MAINTENANCE_END), "",
                       page.text, flags=re.S)
    if "vkl-supabase.js" in page.text:
        sys.exit(f"{name}: trang này đã chuyển sang Supabase rồi")
    return page


def add_before_body_end(page, block):
    end = page.text.rindex("</body>")
    page.text = page.text[:end] + block + page.text[end:]


def build_index(release):
    page = open_live("index.html")
    page.swap(SDK.format("firebase-firestore-compat.js"), "")
    page.swap(SDK.format("firebase-storage-compat.js"),
              SDK.format("firebase-storage-compat.js") + SHIM)

    # ----- Hộp thư -----
    page.swap('await db.collection("supportMessages").doc(message.id).delete();',
              'await vklDb.rpc("admin_support_action", { p_id: message.id, p_action: "delete" });')
    page.swap('await db.collection("supportMessages").doc(message.id).update({ isRead: true });',
              'await vklDb.rpc("admin_support_action", { p_id: message.id, p_action: "read" });')
    page.swap('await db.collection("mailboxMessages").doc(message.id).delete();',
              'await vklDb.rpc("admin_delete_mail", { p_id: message.id });')
    page.cut('await db.collection("mailboxMessages")\n              .doc(message.id)',
             '.update({isRead:true});',
             'await vklDb.rpc("mark_mail_read", { p_id: message.id });', keep_end=False)
    page.cut('const snapshot = await db.collection("mailboxMessages").where("recipientUid", "==", user.uid).get();',
             'window.vklSupportInboxUnreadCount = 0;',
             'await vklDb.rpc("admin_clear_mailbox");\n    ')
    page.cut('let recipients = [];', 'document.getElementById("vkl-mail-title").value = "";',
             '''if(recipientType === "private" && !userId){
      alert("Vui lòng nhập ID người nhận!");
      return;
    }

    const result = await vklDb.rpc("admin_send_mail", {
      p_target: recipientType === "private" ? "private" : "all",
      p_user_id: userId, p_title: title, p_body: body
    });

    alert("Đã gửi thư thành công đến " + result.sent + " người dùng!");

    ''')

    # ----- Ví và hồ sơ -----
    ensure = '''if (!walletSnap.exists || (isAdmin && walletSnap.data().userId !== "777777")) {
      await vklDb.rpc("ensure_wallet");
      walletSnap = await walletRef.get();
    }
'''
    admin_check = 'if (isAdmin && walletSnap.exists && walletSnap.data().userId !== "777777") {'
    first = page.text.index(admin_check)
    for marker in ("// CẬP NHẬT TÊN HIỂN THỊ VÀ ID TÀI KHOẢN TỪ FIRESTORE",
                   "// Dùng chung dữ liệu ví vừa tải"):
        first = page.text.index(admin_check)
        last = page.text.index(marker, first)
        page.text = page.text[:first] + ensure + page.text[last:]
    if admin_check in page.text:
        sys.exit("index.html: còn chỗ khởi tạo ví chưa sửa")
    page.cut('const walletRef = firebase.firestore().collection("wallets").doc(user.uid);\n    await walletRef.set({',
             '}, { merge: true });',
             'await vklDb.rpc("set_display_name", { p_name: name });', keep_end=False)
    page.cut('const updateData = {\n      [field]: value,', 'await ref.set(updateData, { merge: true });',
             'await vklDb.rpc("update_contact", { p_type: isPhone ? "phone" : "email", p_value: value });',
             keep_end=False)

    # ----- Sự kiện -----
    page.cut('await eventProgress.set({', 'alert("Đã lưu tiến độ thành công!");',
             '''await vklDb.rpc("admin_save_event", {
      p_name: name, p_percent: startPercent,
      p_start: startDate.toISOString(), p_end: endDate.toISOString()
    });

    ''')
    page.swap('alert("Không lưu được. Hãy kiểm tra quyền Firebase!");',
              'alert("Không lưu được: " + error.message);')
    page.cut('const percent = getCurrentEventPercent();\n\n  try{\n    await eventProgress.update({',
             'alert("Đã tạm dừng tiến độ!");',
             '''try{
    await vklDb.rpc("admin_event_action", { p_action: "pause" });

    ''')
    page.cut('const now = new Date();\n    const pausedAt = progressData.pausedAt',
             'alert("Đã tiếp tục tiến độ!");',
             'await vklDb.rpc("admin_event_action", { p_action: "resume" });\n\n    ')
    page.cut('await eventProgress.update({\n      startPercent: percent,', 'input.value = "";',
             'await vklDb.rpc("admin_event_action", { p_action: "percent", p_percent: percent });\n\n    ')

    # ----- Đặt đơn và tra cứu -----
    page.cut('const walletRef = db.collection("wallets").doc(uid);\n  const orderRef = db.collection("orders").doc(order.id);',
             'const amount = Number(order.total);', '')
    page.cut('await db.runTransaction(async transaction => {\n    const walletSnap = await transaction.get(walletRef);\n\n    if (!walletSnap.exists) {\n      throw new Error("Không tìm thấy ví Xu của bạn.");',
             'return true;',
             '''await vklDb.rpc("place_order", {
    p_order_id: order.id, p_service: order.service,
    p_codes: order.codes, p_date: order.date
  });

  ''')
    page.swap('const doc = await db.collection("orderTracking").doc(code).get();\n\n    if (!doc.exists) {',
              'const tracking = await vklDb.rpc("track_order", { p_code: code });\n\n    if (!tracking) {')
    page.swap('const data = doc.data();\n\n    result.innerHTML = `',
              '// Bỏ ô trống để giống dữ liệu cũ (ô không có thì không tồn tại).\n    const data = Object.fromEntries(Object.entries(tracking).filter(([, value]) => value !== null));\n\n    result.innerHTML = `')

    # ----- Admin: ví, đơn hàng -----
    page.cut('const walletRef = db.collection("wallets").doc(uid);\n    const historyRef = db.collection("coinTransactions").doc();',
             'alert(type === "add"',
             '''await vklDb.rpc("admin_adjust_wallet", {
      p_request_id: vklDb.randomId("ADM-"), p_uid: uid,
      p_type: type, p_amount: amount, p_note: note
    });

    ''')
    page.cut('await db.collection("wallets").doc(uid).update({\n      userId: id,',
             'alert("Đổi ID thành công!");',
             'await vklDb.rpc("admin_set_wallet_id", { p_uid: uid, p_new_id: id });\n\n    ')
    page.cut('const chunksRef=orderRef.collection("deliveredAccounts");', 'await batch.commit();',
             'await vklDb.rpc("admin_deliver_accounts",{p_order_id:orderId,p_accounts:accounts});',
             keep_end=False)
    page.cut('if(/quota|resource.?exhausted/i.test(message)){',
             '}else alert("Không gửi được tài khoản: "+message);',
             'alert("Không gửi được tài khoản: "+message);', keep_end=False)
    page.cut('await db.collection("orderTracking").doc(code).update({',
             'document.getElementById("vkl-progress-schedule").remove();',
             '''await vklDb.rpc("admin_set_tracking", {
      p_order_id: code, p_status: status,
      p_start: startAt, p_end: endAt, p_note: note
    });

    ''')

    # ----- Đánh giá -----
    page.cut('const walletSnap = await firebase.firestore().collection("wallets").doc(user.uid).get();\nconst currentDisplayName',
             'status.textContent = "Gửi đánh giá thành công!',
             'await vklDb.rpc("submit_review", { p_rating: selectedRating, p_comment: comment });\n\n        ')

    # ----- Mã giới thiệu -----
    page.cut('const profileRef = db.collection("referralProfiles").doc(user.uid);',
             'if (user.email &&\n          user.email.toLowerCase()',
             '''const mine = await vklDb.rpc("my_referral_code");
      display.textContent = mine.code;
      const usedLine = document.getElementById("referral-used-line");
      if (usedLine) usedLine.classList.toggle("active", !!mine.used);

      const status = document.getElementById("referral-status");
      if (status && mine.requestStatus) {
        status.textContent = mine.requestStatus === "pending"
          ? "Mã đang chờ quản lý duyệt."
          : mine.requestStatus === "approved"
          ? "Mã đã được duyệt."
          : "Yêu cầu trước đó đã bị từ chối.";
      }

      ''')
    page.cut('// Máy chủ (Cloudflare Worker) kiểm tra mã và cộng Xu ngay cho người giới thiệu.',
             'input.value = "";',
             'await vklDb.rpc("redeem_referral", { p_code: code });\n\n    ')
    page.cut('window.reviewReferralRequest = async function (referredUid, action) {',
             'const originalShowTab = window.showAccountTab;',
             '''window.reviewReferralRequest = async function () {
    alert("Mã giới thiệu đã được duyệt tự động, không cần duyệt thủ công.");
  };

  ''')

    # ----- Hỗ trợ và nạp tiền -----
    page.cut('let accountId = "";\n    try {\n      const walletSnap = await firebase.firestore()',
             '} catch (error) {\n    console.error("Không gửi được yêu cầu hỗ trợ:", error);',
             '''await vklDb.rpc("send_support", {
      p_topic: String(activeSession.topic || "Hỗ trợ khác"),
      p_message: value
    });
  ''')
    page.cut('const walletSnap = await db.collection("wallets").doc(user.uid).get();\n      const accountId = walletSnap.exists',
             'status.textContent = "✅ Đã gửi yêu cầu nạp tiền thành công!',
             '''await vklDb.rpc("create_topup_request", {
        p_request_id: vklDb.randomId("TOP-"), p_amount: amount, p_note: note
      });

      ''')
    page.swap(' + ". Kiểm tra quyền Firestore.";', ';')
    page.cut('await db.collection("topupRequests").doc(id).update({',
             'await window.renderTopupAdminList();',
             'await vklDb.rpc("review_topup", { p_request_id: id, p_status: status });\n      ')

    # ----- Trạng thái dịch vụ -----
    page.swap('await statusRef.set({statuses:{[key]:next},updatedAt:firebase.firestore.FieldValue.serverTimestamp(),updatedBy:user.uid},{merge:true});',
              'await vklDb.rpc("admin_set_service_status", { p_key: key, p_status: next });')

    # ----- Kho tài khoản -----
    page.cut('window.vklCountDocs = async function(collectionId, field, value){', 'function showCounts(){',
             'window.vklCountDocs = (collectionId, field, value) => vklDb.count(collectionId, field, value);\n  ')
    page.swap('      await statsRef.set({ lv0, lv12, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge:true });\n', '')
    page.cut('const refs = await Promise.all(chunk.map(async row =>', 'written += chunk.length;',
             'await vklDb.rpc("admin_import_accounts",{p_level:level,p_accounts:chunk});\n        ')
    page.swap('await db.collection("accInventory").doc(row.id).delete();',
              'await vklDb.rpc("admin_delete_account", { p_id: row.id });')

    # ----- Nạp X2 -----
    page.cut('// Máy chủ (Cloudflare Worker) kiểm tra điều kiện và cộng Xu.',
             'const newBalance = Number(result.balance);',
             'const result = await vklDb.rpc("claim_topup", { p_amount: milestone });\n    ')

    # ----- Mua acc clone -----
    page.cut('const idToken = await buyer.getIdToken();\n     const response = await fetch(',
             '} else {\n     await window.saveOrderToFirebase(order);',
             '''await vklDb.rpc("buy_clone", {
       p_order_id: order.id, p_service: order.service,
       p_count: Number(order.count), p_date: order.date
     });
   ''')

    # ----- Sửa lỗi có sẵn: hai hàm hỗ trợ gọi nhau không dừng -----
    page.swap("window.vklUpdateSupportGreeting = function(user) {\n  window.vklApplySupportLock?.(window.vklGetActiveSupport?.());\n",
              "window.vklUpdateSupportGreeting = function(user) {\n")

    if release:
        return page

    # ----- Chỉ dành cho bản thử -----
    page.swap('await emailjs.send(\n    "service_zta7ls2",\n    "template_m9uu0an",\n    {\n     order_id: order.id,',
              'await Promise.resolve(\n    "service_zta7ls2",\n    "template_m9uu0an",\n    {\n     order_id: order.id,')
    page.swap("Đơn đã được lưu và email thông báo đã gửi!",
              "Bản thử: đơn đã lưu, không gửi email.")
    page.swap('href="wheel.html"', 'href="vong-quay-thu.html"')
    page.swap("</head>", TEST_HEAD)
    end = page.text.rindex("</body>")
    page.text = page.text[:end] + TEST_BADGE + page.text[end + len("</body>"):]
    return page


def build_wheel(release):
    page = open_live("wheel.html")
    page.swap(SDK.format("firebase-firestore-compat.js"), "")
    page.swap(SDK.format("firebase-auth-compat.js"),
              SDK.format("firebase-auth-compat.js") + SHIM)
    page.cut("if(currencyChanged){await settingsRef.set(", "const hasMystery=", "")
    page.cut('if(user&&(user.email||"").toLowerCase()===ADMIN){await settingsRef.set(',
             "}else{prizes=saved.map(parsePrize);}", "")
    page.swap('await workerRequest("status")', 'await vklDb.rpc("wheel_status")')
    page.swap('await workerRequest("spin",{requestId})', 'await vklDb.rpc("spin_wheel",{p_request_id:requestId})')
    page.swap('await workerRequest("savePrizes",{prizes:next.map(p=>p.label+" | "+p.weight)})',
              'await vklDb.rpc("save_prizes",{p_prizes:next.map(p=>p.label+" | "+p.weight)})')
    page.cut(" async function workerRequest(action,data={}){", ' const ADMIN="haphamngu123@gmail.com"', "")
    page.cut(' const WORKER_URL="https://', ' const ADMIN="haphamngu123@gmail.com"', "")
    if release:
        return page
    page.swap('<a class="back" href="./">', '<a class="back" href="thu.html">')
    page.swap("</head>", TEST_HEAD)
    page.swap("</body>", TEST_BADGE)
    return page


def main(args):
    if args == ["--bao-tri"]:
        pages = [open_live(name) for name in ("index.html", "wheel.html")]
        for page in pages:
            add_before_body_end(page, MAINTENANCE)
            page.save(page.name)
        print("Đã bật màn hình bảo trì")
        return
    if args not in ([], ["--chinh-thuc"]):
        sys.exit(__doc__)
    release = bool(args)
    pages = [build_index(release), build_wheel(release)]
    for page in pages:
        left = re.findall(r"serverTimestamp|runTransaction|\.batch\(\)|batch\.commit|firebase-firestore",
                          page.text)
        if left:
            sys.exit(f"{page.name}: còn thao tác Firestore: {left}")
    names = ["index.html", "wheel.html"] if release else ["thu.html", "vong-quay-thu.html"]
    for page, name in zip(pages, names):
        page.save(name)
    if release:
        for name in ("thu.html", "vong-quay-thu.html"):
            (ROOT / name).unlink(missing_ok=True)
    print("Đã tạo " + " và ".join(names))


if __name__ == "__main__":
    main(sys.argv[1:])
