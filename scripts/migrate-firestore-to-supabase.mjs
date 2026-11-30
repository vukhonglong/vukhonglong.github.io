// Chep Firestore (chi doc) sang bang tam public.vkl_firestore_documents.
// Moi dong cua mot lan chep co imported_at = started_at cua lan do, de buoc chuyen
// du lieu bo qua nhung ban ghi cu da bi xoa ben Firebase.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldPath } from "firebase-admin/firestore";
import { createClient } from "@supabase/supabase-js";

const required = ["FIREBASE_SERVICE_ACCOUNT_JSON", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
for (const key of required) if (!process.env[key]) throw new Error(`Missing GitHub secret: ${key}`);

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// Firestore quota protection: keep requests sequential and retry transient quota/rate-limit errors.
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function firestoreCall(label, operation) {
  const maxAttempts = 10;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await operation();
      await sleep(250);
      return result;
    } catch (error) {
      const message = String(error?.message ?? error);
      const retryable = /RESOURCE_EXHAUSTED|Quota exceeded|UNAVAILABLE|DEADLINE_EXCEEDED|429/i.test(message)
        || [4, 8, 14].includes(Number(error?.code));
      if (!retryable || attempt === maxAttempts) {
        throw new Error(`Firestore ${label} failed after ${attempt} attempt(s): ${message}`, { cause: error });
      }
      const delay = Math.min(30000, 2000 * (2 ** (attempt - 1)));
      console.warn(`Firestore quota/rate limit during ${label}; retry ${attempt}/${maxAttempts} in ${Math.round(delay / 1000)}s`);
      await sleep(delay);
    }
  }
}

function clean(value) {
  if (value === null || value === undefined) return value ?? null;
  const type = value?.constructor?.name;
  if (type === "Timestamp") return value.toDate().toISOString();
  if (type === "DocumentReference") return { __type: "firestore_document_reference", path: value.path };
  if (type === "GeoPoint") return { __type: "firestore_geopoint", latitude: value.latitude, longitude: value.longitude };
  if (type === "Bytes" || type === "Blob") return { __type: "firestore_bytes_base64", value: value.toBase64() };
  if (Array.isArray(value)) return value.map(clean);
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = clean(v);
    return out;
  }
  return value;
}

const PAGE_SIZE = 200;
// Chi don hang co bang con (orders/{id}/deliveredAccounts). Khong hoi bang con
// cho tung tai khoan trong kho nen chep nhanh hon rat nhieu.
const COLLECTIONS_WITH_CHILDREN = new Set(["orders"]);
const counts = {};
let runStartedAt = null;
let total = 0;
async function saveBatch(rows) {
  if (!rows.length) return;
  const { error } = await supabase.from("vkl_firestore_documents").upsert(rows, {
    onConflict: "collection_name,document_id"
  });
  if (error) throw new Error(`Supabase upsert failed: ${error.message}`);
  total += rows.length;
  console.log(`Imported ${total} documents`);
}

async function walkCollection(collectionRef) {
  let last = null;
  while (true) {
    let query = collectionRef.orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
    if (last) query = query.startAfter(last);
    const snap = await firestoreCall(`read page ${collectionRef.path}`, () => query.get());
    if (snap.empty) break;

    const rows = snap.docs.map(doc => {
      const data = clean(doc.data());
      const rawUpdated = doc.get("updatedAt") ?? doc.get("updated_at") ?? doc.get("createdAt") ?? null;
      let sourceUpdatedAt = null;
      if (rawUpdated?.constructor?.name === "Timestamp") sourceUpdatedAt = rawUpdated.toDate().toISOString();
      else if (typeof rawUpdated === "string" && !Number.isNaN(Date.parse(rawUpdated))) sourceUpdatedAt = new Date(rawUpdated).toISOString();
      else if (rawUpdated instanceof Date) sourceUpdatedAt = rawUpdated.toISOString();
      return {
        collection_name: collectionRef.path,
        document_id: doc.id,
        document_data: data && typeof data === "object" ? data : { value: data },
        source_updated_at: sourceUpdatedAt,
        imported_at: runStartedAt
      };
    });
    await saveBatch(rows);
    const group = collectionRef.path.replace(/\/[^/]+\//, "/*/");
    counts[group] = (counts[group] ?? 0) + rows.length;

    for (const doc of COLLECTIONS_WITH_CHILDREN.has(collectionRef.path) ? snap.docs : []) {
      const children = await firestoreCall(`list subcollections ${doc.ref.path}`, () => doc.ref.listCollections());
      for (const child of children) await walkCollection(child);
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < PAGE_SIZE) break;
  }
}

const { data: run, error: runError } = await supabase
  .from("vkl_migration_runs").insert({ status: "started", notes: "GitHub Actions Firestore staging import" })
  .select("id, started_at").single();
if (runError) throw runError;
runStartedAt = run.started_at;

try {
  const topCollections = await firestoreCall("list top-level collections", () => db.listCollections());
  for (const collection of topCollections) {
    console.log(`Reading collection: ${collection.path}`);
    await walkCollection(collection);
  }
  const { error } = await supabase.from("vkl_migration_runs")
    .update({ status: "completed", finished_at: new Date().toISOString(), notes: `Imported/upserted ${total} documents. Re-run is safe; it upserts by collection and document ID.` })
    .eq("id", run.id);
  if (error) throw error;
  for (const [name, count] of Object.entries(counts).sort()) console.log(`  ${name}: ${count}`);
  console.log(`SUCCESS: ${total} Firestore documents staged. Firebase was read only.`);
} catch (err) {
  await supabase.from("vkl_migration_runs")
    .update({ status: "failed", finished_at: new Date().toISOString(), notes: String(err?.stack ?? err).slice(0, 4000) })
    .eq("id", run.id);
  throw err;
}
