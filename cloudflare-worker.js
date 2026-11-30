const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Vary": "Origin"
};

const FIREBASE_API_KEY = "AIzaSyCSdvkb2q8TIDty0fCqOqkJ15KpmFy98sY";

function b64url(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemToArrayBuffer(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

let cachedGoogleToken = "";
let cachedGoogleTokenExpiresAt = 0;

async function googleAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedGoogleToken && cachedGoogleTokenExpiresAt > now + 120) return cachedGoogleToken;
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: env.FIREBASE_CLIENT_EMAIL,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );
  const assertion = unsigned + "." + b64url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error("Không xác thực được tài khoản dịch vụ Firebase: " + (data.error_description || data.error || response.status));
  }
  cachedGoogleToken = data.access_token;
  cachedGoogleTokenExpiresAt = now + Number(data.expires_in || 3600);
  return cachedGoogleToken;
}

async function verifyFirebaseUser(idToken) {
  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  const data = await response.json();
  if (!response.ok || !data.users || !data.users[0]) {
    throw new Error("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
  }
  const user = data.users[0];
  if (user.disabled) throw new Error("Tài khoản đã bị khóa.");
  return {
    uid: user.localId,
    email: String(user.email || "").toLowerCase(),
    emailVerified: user.emailVerified === true
  };
}

async function googleRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  if (!response.ok) {
    const message = data.error && data.error.message ? data.error.message : response.statusText;
    throw new Error("Google HTTP " + response.status + ": " + message);
  }
  return data;
}

// Dữ liệu đã chuyển sang Supabase. Worker chỉ còn gắn role cho tài khoản đăng nhập Firebase.
export default {
  async fetch(request, env) {
    const reply = (data, status = 200) => Response.json(data, { status, headers: cors });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method === "GET") return reply({ service: "vkl-lucky-wheel", version: "2026-11-30-supabase-1" });
    if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);

    try {
      const match = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
      if (!match) return reply({ error: "Vui lòng đăng nhập lại." }, 401);
      const body = await request.json();
      if (body.action !== "setRole") {
        return reply({ error: "Web đã được nâng cấp. Vui lòng tải lại trang." }, 410);
      }

      const user = await verifyFirebaseUser(match[1]);
      const token = await googleAccessToken(env);
      const api = "https://identitytoolkit.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/accounts:";
      const found = await googleRequest(api + "lookup", token, {
        method: "POST",
        body: JSON.stringify({ localId: [user.uid] })
      });
      const claims = JSON.parse(found.users[0].customAttributes || "{}");
      if (!claims.role) {
        claims.role = "authenticated";
        await googleRequest(api + "update", token, {
          method: "POST",
          body: JSON.stringify({ localId: user.uid, customAttributes: JSON.stringify(claims) })
        });
      }
      return reply({ success: true, role: claims.role });
    } catch (error) {
      return reply({ error: error.message || "Lỗi máy chủ." }, 400);
    }
  }
};
