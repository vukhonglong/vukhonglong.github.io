import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

initializeApp({ credential: cert(JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
const auth = getAuth();
let page, total = 0, updated = 0, other = 0, failed = 0;
do {
  const res = await auth.listUsers(1000, page);
  for (const u of res.users) {
    total++;
    const claims = u.customClaims ?? {};
    if (claims.role === "authenticated") continue;
    if (claims.role) { other++; continue; } // không ghi đè
    try {
      await auth.setCustomUserClaims(u.uid,
        { ...claims, role: "authenticated" });
      updated++;
    } catch (e) {
      failed++;
      console.error(e.code ?? "unknown error");
    }
  }
  page = res.pageToken;
} while (page);
console.log({ total, updated, other, failed });
if (failed) process.exit(1);
