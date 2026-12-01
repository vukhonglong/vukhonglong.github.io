// VKL: lớp kết nối Supabase, dùng thay cho Firestore.
// - Đọc: giữ nguyên cách gọi db.collection(...).get() / onSnapshot() như cũ.
// - Ghi: chỉ qua hàm máy chủ vklDb.rpc(...). Không có cách nào ghi thẳng vào bảng.
// Đăng nhập vẫn dùng Firebase Auth. Khoá publishable bên dưới được phép công khai.
(function () {
  "use strict";
  const SUPABASE_URL = "https://sbvldyaalgrplqbdijps.supabase.co";
  const SUPABASE_KEY = "sb_publishable_goWz-w2FxSHGBTNUnCubyA_KhxqA044";
  const ROLE_URL = "https://vkl-lucky-wheel.haphamngu123.workers.dev";
  const PAGE = 1000;

  const TABLES = {
    wallets: "wallets",
    mailboxMessages: "mailbox_messages",
    supportMessages: "support_messages",
    coinTransactions: "coin_transactions",
    orders: "orders",
    orderTracking: "order_tracking",
    topupRequests: "topup_requests",
    reviews: "reviews",
    eventProgress: "event_progress",
    siteSettings: "site_settings",
    siteStats: "site_stats",
    accInventory: "acc_inventory",
    referralProfiles: "referral_profiles",
    referralCodes: "referral_codes",
    referralRequests: "referral_requests",
    luckyWheelSpins: "lucky_wheel_spins"
  };
  // Cột thời gian được đổi về dạng Timestamp (có toDate, toMillis) như Firestore.
  const TIME_COLUMNS = new Set(["createdAt", "updatedAt", "deliveredAt", "usedAt",
    "reviewedAt", "startAt", "endAt", "pausedAt", "contactUpdatedAt",
    "contactPhoneUpdatedAt", "contactEmailUpdatedAt", "displayNameUpdatedAt"]);
  // Chu kỳ tải lại của các màn hình theo dõi liên tục (mili giây).
  const REFRESH_MS = {
    event_progress: 30000,
    site_settings: 30000,
    support_messages: 60000,
    topup_requests: 60000,
    reviews: 300000
  };
  const READ_ONLY_RPC = new Set(["track_order", "wheel_status"]);

  // ---------- Đăng nhập ----------
  let authReady = null;
  function waitForAuth() {
    if (!authReady) {
      authReady = new Promise(resolve => {
        setTimeout(resolve, 8000);
        const stop = firebase.auth().onAuthStateChanged(() => {
          resolve();
          setTimeout(() => stop(), 0);
        });
      });
    }
    return authReady;
  }

  let roleRequest = null;
  let roleUid = "";
  function withTimeout(promise, label, ms) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + " quá thời gian chờ " + Math.round(ms / 1000) + " giây.")), ms);
      })
    ]).finally(() => clearTimeout(timer));
  }

  async function fetchWithTimeout(url, options, label) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
    } catch (error) {
      if (error && error.name === "AbortError") {
        throw new Error(label + " quá thời gian chờ 12 giây. Vui lòng tải lại trang.");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function accessToken() {
    await withTimeout(waitForAuth(), "Chờ Firebase xác nhận đăng nhập", 10000);
    const user = firebase.auth().currentUser;
    if (!user) return null;
    const result = await withTimeout(user.getIdTokenResult(), "Lấy mã đăng nhập Firebase", 12000);
    if (result.claims.role) return result.token;
    // Tài khoản mới chưa có quyền "authenticated": xin một lần rồi lấy token mới.
    if (!roleRequest || roleUid !== user.uid) {
      roleUid = user.uid;
      roleRequest = (async () => {
        const response = await fetchWithTimeout(ROLE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + result.token },
          body: JSON.stringify({ action: "setRole" })
        }, "Cấp quyền đăng nhập");
        if (!response.ok) throw new Error("Không cấp được quyền cho tài khoản. Vui lòng thử lại.");
        await withTimeout(user.getIdToken(true), "Làm mới mã đăng nhập Firebase", 12000);
      })().catch(error => {
        roleRequest = null;
        throw error;
      });
    }
    await withTimeout(roleRequest, "Cấp quyền truy cập dữ liệu", 15000);
    return withTimeout(user.getIdToken(), "Lấy mã truy cập dữ liệu", 12000);
  }

  // ---------- Gọi máy chủ ----------
  async function request(path, options) {
    const headers = Object.assign({ apikey: SUPABASE_KEY }, options.headers || {});
    const token = await accessToken();
    if (token) headers.Authorization = "Bearer " + token;
    let response;
    try {
      response = await fetchWithTimeout(SUPABASE_URL + "/rest/v1/" + path, {
        method: options.method || "GET",
        headers,
        body: options.body
      }, "Kết nối dữ liệu Supabase");
    } catch (error) {
      throw error;
    }
    if (!response.ok) {
      let info = {};
      try { info = await response.json(); } catch (_) {}
      const failure = new Error(info.message || ("Máy chủ báo lỗi " + response.status + "."));
      failure.code = info.code || String(response.status);
      throw failure;
    }
    return response;
  }

  async function rpc(name, args) {
    const response = await request("rpc/" + name, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Profile": "vkl" },
      body: JSON.stringify(args || {})
    });
    const text = await response.text();
    if (!READ_ONLY_RPC.has(name)) refreshAll();
    return text ? JSON.parse(text) : null;
  }

  async function count(collectionName, field, value) {
    const params = new URLSearchParams({ select: "id" });
    if (field) params.append(field, "eq." + value);
    const response = await request(tableOf(collectionName) + "?" + params, {
      method: "HEAD",
      headers: { "Accept-Profile": "vkl", Prefer: "count=exact" }
    });
    const total = Number(String(response.headers.get("content-range") || "").split("/")[1]);
    if (!Number.isFinite(total)) throw new Error("Không đếm được dữ liệu.");
    return total;
  }

  function randomId(prefix) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return prefix + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  // ---------- Chuyển dữ liệu về dạng giống Firestore ----------
  function tableOf(name) {
    if (!TABLES[name]) throw new Error("Chưa hỗ trợ dữ liệu: " + name);
    return TABLES[name];
  }

  function timestamp(text) {
    // Safari cũ không đọc được phần lẻ quá 3 chữ số.
    const millis = new Date(String(text).replace(/(\.\d{3})\d+/, "$1")).getTime();
    return {
      seconds: Math.floor(millis / 1000),
      nanoseconds: (millis % 1000) * 1e6,
      toMillis: () => millis,
      toDate: () => new Date(millis)
    };
  }

  function documentData(row) {
    const data = {};
    Object.keys(row).forEach(key => {
      const value = row[key];
      if (value === null || key === "id" || key === "order_id") return;
      data[key] = TIME_COLUMNS.has(key) && typeof value === "string" ? timestamp(value) : value;
    });
    return data;
  }

  function documentSnapshot(id, row, ref) {
    const data = row ? documentData(row) : undefined;
    return { id, ref, exists: !!row, data: () => data };
  }

  function querySnapshot(rows) {
    const docs = rows.map(row => documentSnapshot(row.id, row));
    return {
      docs,
      size: docs.length,
      empty: docs.length === 0,
      forEach: callback => docs.forEach(callback)
    };
  }

  // ---------- Theo dõi liên tục (thay onSnapshot) ----------
  const listeners = new Set();
  function listen(table, fetchRows, toSnapshot, next, onError) {
    const listener = { every: REFRESH_MS[table] || 60000, last: null, lastError: "", ranAt: 0, running: false, again: false };
    listener.run = async () => {
      if (!listeners.has(listener)) return;
      if (listener.running) { listener.again = true; return; }
      listener.running = true;
      listener.ranAt = Date.now();
      try {
        const rows = await fetchRows();
        const key = JSON.stringify(rows);
        if (listeners.has(listener) && key !== listener.last) {
          listener.last = key;
          next(toSnapshot(rows));
        }
        listener.lastError = "";
      } catch (error) {
        if (listeners.has(listener) && error.message !== listener.lastError) {
          listener.lastError = error.message;
          if (onError) onError(error); else console.error(error);
        }
      } finally {
        listener.running = false;
        if (listener.again) { listener.again = false; listener.run(); }
      }
    };
    listeners.add(listener);
    listener.run();
    return () => listeners.delete(listener);
  }

  let refreshTimer = null;
  function refreshAll() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => listeners.forEach(listener => listener.run()), 100);
  }
  function refreshDue() {
    if (document.hidden) return;
    const now = Date.now();
    listeners.forEach(listener => { if (now - listener.ranAt >= listener.every) listener.run(); });
  }
  setInterval(refreshDue, 5000);
  document.addEventListener("visibilitychange", refreshDue);

  // ---------- Quản trị: máy chủ chỉ cấp quyền admin khi email đã xác minh ----------
  const ADMIN_EMAIL = "haphamngu123@gmail.com";

  async function emailVerified(user) {
    return (await user.getIdTokenResult()).claims.email_verified === true;
  }

  async function refreshAccount(user) {
    await user.reload();
    await user.getIdToken(true);
  }

  async function checkAdminEmail(user) {
    const old = document.getElementById("vkl-verify-box");
    if (old) old.remove();
    if (!user || String(user.email || "").toLowerCase() !== ADMIN_EMAIL) return;
    if (await emailVerified(user)) return;
    // Token cũ có thể chưa cập nhật: lấy lại rồi kiểm tra lần nữa.
    await refreshAccount(user);
    if (await emailVerified(user)) { location.reload(); return; }

    const box = document.createElement("div");
    box.id = "vkl-verify-box";
    box.style.cssText = "position:fixed;left:12px;right:12px;top:40px;z-index:2147483647;padding:16px;" +
      "border-radius:14px;background:#fff3cd;color:#3d2b00;border:2px solid #e0a800;" +
      "font:600 15px/1.5 sans-serif;box-shadow:0 10px 30px #0008";
    const text = document.createElement("p");
    text.style.margin = "0 0 10px";
    text.textContent = "Email admin CHƯA xác minh nên máy chủ chưa cấp quyền quản lý.";
    const button = (label, action) => {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = label;
      element.style.cssText = "display:block;width:100%;margin-top:8px;padding:12px;border:0;" +
        "border-radius:10px;background:#2540c9;color:#fff;font:700 15px sans-serif";
      element.onclick = async () => {
        element.disabled = true;
        try { await action(); }
        catch (error) { text.textContent = "Chưa làm được: " + (error.message || error); }
        finally { element.disabled = false; }
      };
      return element;
    };
    box.append(text,
      button("1. Gửi email xác minh", async () => {
        await user.sendEmailVerification();
        text.textContent = "Đã gửi tới " + user.email + ". Mở Gmail (xem cả mục Thư rác), bấm đường link, rồi quay lại bấm nút 2.";
      }),
      button("2. Tôi đã bấm link trong email", async () => {
        await refreshAccount(user);
        if (await emailVerified(user)) location.reload();
        else text.textContent = "Máy chủ vẫn chưa thấy xác minh. Hãy bấm đường link trong email trước.";
      }),
      button("Đóng", async () => box.remove()));
    document.body.appendChild(box);
  }

  window.addEventListener("load", () => {
    firebase.auth().onAuthStateChanged(user => {
      checkAdminEmail(user).catch(error => console.warn("Không kiểm tra được email admin:", error));
    });
  });

  // ---------- Truy vấn đọc ----------
  const DOCUMENT_ID = "__id__";

  async function selectRows(table, params) {
    const response = await request(table + "?" + params, { headers: { "Accept-Profile": "vkl" } });
    return response.json();
  }

  function readOnly() {
    throw new Error("Chức năng này chưa chuyển sang Supabase.");
  }

  function query(table, state) {
    const copy = change => query(table, Object.assign({}, state, change));

    async function rows() {
      const params = new URLSearchParams({ select: "*" });
      state.filters.forEach(([field, filter]) => params.append(field, filter));
      const order = [];
      state.orders.forEach(([field, direction]) => {
        if (field !== "id") params.append(field, "not.is.null");
        order.push(field + "." + direction);
      });
      if (!state.orders.some(([field]) => field === "id")) order.push("id.asc");
      params.set("order", order.join(","));
      if (state.after !== undefined) params.append("id", "gt." + state.after);
      if (state.start !== undefined || state.end !== undefined) {
        const field = state.orders.length ? state.orders[0][0] : "id";
        if (state.start !== undefined && state.end === state.start + "") {
          // Tìm theo phần đầu chữ.
          params.append(field, "like." + String(state.start).replace(/[\\%_]/g, "\\$&") + "*");
        } else {
          if (state.start !== undefined) params.append(field, "gte." + state.start);
          if (state.end !== undefined) params.append(field, "lte." + state.end);
        }
      }
      if (state.limit) {
        params.set("limit", state.limit);
        return selectRows(table, params);
      }
      const all = [];
      for (let offset = 0; ; offset += PAGE) {
        params.set("limit", PAGE);
        params.set("offset", offset);
        const page = await selectRows(table, params);
        all.push(...page);
        if (page.length < PAGE) return all;
      }
    }

    return {
      where(field, operator, value) {
        if (operator !== "==") throw new Error("Chưa hỗ trợ phép lọc " + operator);
        return copy({ filters: state.filters.concat([[field, "eq." + value]]) });
      },
      orderBy(field, direction) {
        const column = field === DOCUMENT_ID ? "id" : field;
        return copy({ orders: state.orders.concat([[column, direction === "desc" ? "desc" : "asc"]]) });
      },
      limit: amount => copy({ limit: amount }),
      startAfter: snapshot => copy({ after: snapshot.id }),
      startAt: value => copy({ start: value }),
      endAt: value => copy({ end: value }),
      get: async () => querySnapshot(await rows()),
      onSnapshot: (next, onError) => listen(table, rows, querySnapshot, next, onError)
    };
  }

  function emptyState(filters) {
    return { filters: filters || [], orders: [] };
  }

  function documentRef(table, id, filters) {
    const rows = async () => {
      const params = new URLSearchParams({ select: "*", limit: 1 });
      params.append("id", "eq." + id);
      (filters || []).forEach(([field, filter]) => params.append(field, filter));
      return selectRows(table, params);
    };
    const ref = {
      id,
      get: async () => documentSnapshot(id, (await rows())[0], ref),
      onSnapshot: (next, onError) =>
        listen(table, rows, found => documentSnapshot(id, found[0], ref), next, onError),
      collection(name) {
        if (table !== "orders" || name !== "deliveredAccounts") readOnly();
        return collection("delivered_accounts", [["order_id", "eq." + id]]);
      },
      set: readOnly, update: readOnly, delete: readOnly
    };
    return ref;
  }

  function collection(table, filters) {
    return Object.assign(query(table, emptyState(filters)), {
      doc: id => documentRef(table, id, filters),
      add: readOnly
    });
  }

  const database = {
    collection: name => collection(tableOf(name)),
    batch: readOnly,
    runTransaction: readOnly
  };

  firebase.firestore = () => database;
  firebase.firestore.FieldPath = { documentId: () => DOCUMENT_ID };
  firebase.firestore.FieldValue = { serverTimestamp: readOnly, delete: readOnly };

  window.vklDb = { rpc, count, randomId, refresh: refreshAll };
})();
