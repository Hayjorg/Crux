// Crux account sync (Cloudflare Worker + D1, free plan). Optional: the app works fully without it.
// The server only ever holds scrambled data. The app derives two keys from name + passphrase on the device:
// an "auth" key, which is sent here to prove who is asking, and an encryption key, which never leaves the device.
// Stored per account: a hash of the name, a hash of the auth key, the scrambled save, its revision and a
// wrong-try counter. No names, emails, IP addresses or logs.

export const MAX_ACCOUNTS = 100;          // friends and family; keeps the free plan from being filled by strangers
export const MAX_BLOB = 1900000;          // characters; a D1 row holds 2 MB
export const MAX_TRIES = 10, LOCK_MS = 15 * 60 * 1000;
const ORIGINS = /^(https:\/\/hayjorg\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;

async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function reply(status, body, origin) {
  const h = { "Content-Type": "application/json", "Cache-Control": "no-store", "Vary": "Origin" };
  if (origin && ORIGINS.test(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
    h["Access-Control-Max-Age"] = "86400";
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: h });
}

// The few things the handler asks of storage (tests pass an in-memory one).
export function d1Store(db) {
  return {
    get: id => db.prepare("SELECT * FROM accounts WHERE id=?").bind(id).first(),
    count: async () => (await db.prepare("SELECT COUNT(*) AS n FROM accounts").first()).n,
    create: async (id, verifier) => (await db.prepare("INSERT OR IGNORE INTO accounts (id, verifier) VALUES (?,?)").bind(id, verifier).run()).meta.changes === 1,
    // writes only if nobody saved since `base`
    save: async (id, base, blob, now) => (await db.prepare("UPDATE accounts SET blob=?, rev=rev+1, saved_at=? WHERE id=? AND rev=?").bind(blob, now, id, base).run()).meta.changes === 1,
    // Charges one try BEFORE the key is checked, in one atomic statement, so parallel guesses cannot all see the same counter.
    // false = the name is locked (or gone). The MAX_TRIES-th charge starts the lock and zeroes the counter.
    charge: async (id, now) => (await db.prepare("UPDATE accounts SET fails = CASE WHEN fails+1>=?1 THEN 0 ELSE fails+1 END, locked_until = CASE WHEN fails+1>=?1 THEN ?2 ELSE locked_until END WHERE id=?3 AND locked_until<=?4").bind(MAX_TRIES, now + LOCK_MS, id, now).run()).meta.changes === 1,
    clear: id => db.prepare("UPDATE accounts SET fails=0, locked_until=0 WHERE id=?").bind(id).run(),
    remove: id => db.prepare("DELETE FROM accounts WHERE id=?").bind(id).run()
  };
}

export async function handle(request, store, now = Date.now()) {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return reply(204, null, origin);
  const out = (status, body) => reply(status, body, origin);
  if (request.method !== "POST") return out(405, { error: "method" });
  const path = new URL(request.url).pathname;
  if (!["/v1/create", "/v1/load", "/v1/save", "/v1/delete"].includes(path)) return out(404, { error: "path" });

  if (Number(request.headers.get("Content-Length")) > MAX_BLOB + 1000) return out(413, { error: "too_big" });
  const text = await request.text();
  if (text.length > MAX_BLOB + 1000) return out(413, { error: "too_big" });
  let body;
  try { body = JSON.parse(text); } catch (e) { return out(400, { error: "bad_request" }); }
  const name = body && body.name, auth = body && body.auth;
  if (typeof name !== "string" || name.length < 3 || name.length > 40 || typeof auth !== "string" || !/^[0-9a-f]{64}$/.test(auth))
    return out(400, { error: "bad_request" });
  const id = await sha256("crux-id:" + name), verifier = await sha256(auth);

  if (path === "/v1/create") {
    if (await store.get(id)) return out(409, { error: "taken" });
    if (await store.count() >= MAX_ACCOUNTS) return out(503, { error: "full" });
    if (!await store.create(id, verifier)) return out(409, { error: "taken" });
    return out(201, { rev: 0 });
  }

  const row = await store.get(id);
  if (!row) return out(401, { error: "wrong" });
  if (row.locked_until > now) return out(429, { error: "locked" });
  if (!await store.charge(id, now)) return out(429, { error: "locked" });
  if (row.verifier !== verifier) return out(401, { error: "wrong" });
  await store.clear(id);

  if (path === "/v1/load") return out(200, { rev: row.rev, savedAt: row.saved_at || null, blob: row.blob || null });
  if (path === "/v1/delete") { await store.remove(id); return out(200, {}); }
  if (typeof body.blob !== "string" || !body.blob || body.blob.length > MAX_BLOB || !Number.isInteger(body.rev)) return out(400, { error: "bad_request" });
  if (!await store.save(id, body.rev, body.blob, now)) return out(409, { error: "newer", rev: row.rev });
  return out(200, { rev: body.rev + 1, savedAt: now });
}

export default {
  async fetch(request, env) {
    try { return await handle(request, d1Store(env.DB)); }
    catch (e) { return reply(500, { error: "server" }, request.headers.get("Origin")); }
  }
};
