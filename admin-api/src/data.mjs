import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const DAY = 86400000;
let app;
const init = () => (app ??= initializeApp({ credential: applicationDefault() }));

const toDate = (v) => {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  if (v instanceof Date) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

async function loadUsers(since) {
  const auth = getAuth(init());
  const db = getFirestore(init());
  const users = [];
  let token;
  do {
    const page = await auth.listUsers(1000, token);
    for (const u of page.users) {
      const createdAt = toDate(u.metadata.creationTime);
      if (createdAt && createdAt >= since) users.push({ uid: u.uid, email: u.email || "", username: u.displayName || "", createdAt });
    }
    token = page.pageToken;
  } while (token);
  // The app writes userName and email to userData at signup; prefer them when present.
  for (let i = 0; i < users.length; i += 300) {
    const chunk = users.slice(i, i + 300);
    const docs = await db.getAll(...chunk.map((u) => db.collection("userData").doc(u.uid)), { fieldMask: ["userName", "email"] });
    docs.forEach((d, j) => {
      const data = d.data();
      if (!data) return;
      if (data.userName) chunk[j].username = data.userName;
      if (data.email && !chunk[j].email) chunk[j].email = data.email;
    });
  }
  return users;
}

async function loadIntentions(since) {
  const snap = await getFirestore(init()).collection("intentions").where("createdAt", ">=", since).select("createdAt").get();
  return snap.docs.map((d) => ({ createdAt: toDate(d.get("createdAt")) }));
}

// Visualizations live in intentions/*/calls/*.visualizationAudios[]. A call can gain a new audio long
// after it started, so the scan covers every call and filters by each audio's own createdAt.
async function loadCalls() {
  const snap = await getFirestore(init()).collectionGroup("calls").select("startTime", "visualizationAudios").get();
  return snap.docs.map((d) => ({
    startTime: toDate(d.get("startTime")),
    visualizations: (d.get("visualizationAudios") || []).map((v) => ({ createdAt: toDate(v.createdAt), duration: typeof v.duration === "number" ? v.duration : null })),
  }));
}

async function loadListens(since) {
  const snap = await getFirestore(init()).collection("listenEvents").where("createdAt", ">=", since).select("kind", "seconds", "createdAt").get();
  return snap.docs.map((d) => ({ kind: d.get("kind"), seconds: Number(d.get("seconds")) || 0, createdAt: toDate(d.get("createdAt")) }));
}

// 90 days shown plus 90 days before it for the comparison column.
export async function loadAll(now = new Date()) {
  const since = new Date(now.getTime() - 181 * DAY);
  const [users, intentions, calls, listens] = await Promise.all([loadUsers(since), loadIntentions(since), loadCalls(), loadListens(since)]);
  return { users, intentions, calls, listens, loadedAt: now };
}
