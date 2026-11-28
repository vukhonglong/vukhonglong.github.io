import admin from "firebase-admin";
import { createClient } from "@supabase/supabase-js";

const required = ["FIREBASE_SERVICE_ACCOUNT_JSON", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
for (const key of required) if (!process.env[key]) throw new Error(`Missing GitHub secret: ${key}`);

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function clean(value) {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof admin.firestore.Timestamp) return value.toDate().toISOString();
  if (value instanceof admin.firestore.DocumentReference) return { __type: "firestore_document_reference", path: value.path };
  if (value instanceof admin.firestore.GeoPoint) return { __type: "firestore_geopoint", latitude: value.latitude, longitude: value.longitude };
  if (value instanceof admin.firestore.Bytes) return { __type: "firestore_bytes_base64", value: value.toBase64() };
  if (Array.isArray(value)) return value.map(clean);
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = clean(v);
    return out;
  }
  return value;
}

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
    let query = collectionRef.orderBy(admin.firestore.FieldPath.documentId()).limit(200);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    if (snap.empty) break;

    const rows = snap.docs.map(doc => {
      const data = clean(doc.data());
      const rawUpdated = doc.get("updatedAt") ?? doc.get("updated_at") ?? doc.get("createdAt") ?? null;
      let sourceUpdatedAt = null;
      if (rawUpdated instanceof admin.firestore.Timestamp) sourceUpdatedAt = rawUpdated.toDate().toISOString();
      else if (typeof rawUpdated === "string" && !Number.isNaN(Date.parse(rawUpdated))) sourceUpdatedAt = new Date(rawUpdated).toISOString();
      else if (rawUpdated instanceof Date) sourceUpdatedAt = rawUpdated.toISOString();
      return {
        collection_name: collectionRef.path,
        document_id: doc.id,
        document_data: data && typeof data === "object" ? data : { value: data },
        source_updated_at: sourceUpdatedAt
      };
    });
    await saveBatch(rows);

    for (const doc of snap.docs) {
      const children = await doc.ref.listCollections();
      for (const child of children) await walkCollection(child);
    }
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < 200) break;
  }
}

const { data: run, error: runError } = await supabase
  .from("vkl_migration_runs").insert({ status: "started", notes: "GitHub Actions Firestore staging import" })
  .select("id").single();
if (runError) throw runError;

try {
  const topCollections = await db.listCollections();
  for (const collection of topCollections) {
    console.log(`Reading collection: ${collection.path}`);
    await walkCollection(collection);
  }
  const { error } = await supabase.from("vkl_migration_runs")
    .update({ status: "completed", finished_at: new Date().toISOString(), notes: `Imported/upserted ${total} documents. Re-run is safe; it upserts by collection and document ID.` })
    .eq("id", run.id);
  if (error) throw error;
  console.log(`SUCCESS: ${total} Firestore documents staged. Firebase was read only.`);
} catch (err) {
  await supabase.from("vkl_migration_runs")
    .update({ status: "failed", finished_at: new Date().toISOString(), notes: String(err?.stack ?? err).slice(0, 4000) })
    .eq("id", run.id);
  throw err;
}
