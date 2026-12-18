import { createServer } from "node:http";
import { createInferenceHandler } from "./inference.mjs";
import { createLimiter, parseCookies, signSession, verifyPassword, verifySession } from "./auth.mjs";
import { isAllowedEmail, parseEmails } from "./allowlist.mjs";
import { aggregate, buildEvents, eventRows, newUsers, RANGES } from "./stats.mjs";

const env = (k) => {
  const v = process.env[k];
  if (!v) { console.error(`missing env ${k}`); process.exit(1); }
  return v;
};
const PASSWORD_HASH = env("ADMIN_PASSWORD_HASH");
const SECRET = env("ADMIN_SESSION_SECRET");
env("GOOGLE_APPLICATION_CREDENTIALS");
const EMAILS = parseEmails(env("ADMIN_EMAILS"));
if (EMAILS.length === 0) { console.error("ADMIN_EMAILS has no valid address"); process.exit(1); }
if (SECRET.length < 32) { console.error("ADMIN_SESSION_SECRET too short"); process.exit(1); }
const PORT = Number(process.env.PORT || 8091);
const ORIGIN = process.env.ADMIN_ORIGIN || "https://imagym.xyz";
const COOKIE = "imagym_admin";
const TTL = 8 * 3600;
const CACHE_MS = 10 * 60 * 1000;
const REFRESH_MIN_MS = 60 * 1000;

const { loadAll, verifyInferenceToken } = await import("./data.mjs");
const inference = createInferenceHandler({ verifyToken: verifyInferenceToken, apiKey: process.env.TOGETHER_API_KEY });
const ipLimiter = createLimiter(5);
const globalLimiter = createLimiter(30);
let cache = null;
let inflight = null;

async function data(force) {
  const now = Date.now();
  if (cache && (now - cache.at < CACHE_MS) && !(force && now - cache.at > REFRESH_MIN_MS)) return cache.value;
  inflight ??= loadAll().then((value) => { cache = { at: Date.now(), value }; return value; }).finally(() => { inflight = null; });
  return inflight;
}

const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers });
  res.end(JSON.stringify(body));
};

const readBody = (req) => new Promise((resolve, reject) => {
  let size = 0; const chunks = [];
  req.on("data", (c) => { size += c.length; if (size > 4096) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
  req.on("end", () => resolve(Buffer.concat(chunks).toString()));
  req.on("error", reject);
});

const authed = (req) => verifySession(SECRET, parseCookies(req.headers.cookie)[COOKIE]);
const cookie = (value, maxAge) => `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}`;

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const ip = String(req.headers["x-real-ip"] || req.socket.remoteAddress || "unknown");
  try {
    if (req.method === "POST") {
      const origin = req.headers.origin;
      if (origin && origin !== ORIGIN) return send(res, 403, { error: "forbidden" });
      if (!String(req.headers["content-type"] || "").startsWith("application/json")) return send(res, 415, { error: "json only" });
    }

    if (url.pathname.startsWith("/api/inference/")) return await inference(req, res, url.pathname);

    if (url.pathname === "/api/admin/login" && req.method === "POST") {
      if (ipLimiter.blocked(ip) || globalLimiter.blocked("all")) return send(res, 429, { error: "Too many attempts. Try again later." });
      let body; try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "bad request" }); }
      const email = String(body.username ?? "").trim().toLowerCase();
      const userOk = isAllowedEmail(email, EMAILS);
      const passOk = verifyPassword(String(body.password ?? ""), PASSWORD_HASH); // always run, so timing does not reveal the username
      if (!(userOk && passOk)) {
        ipLimiter.fail(ip); globalLimiter.fail("all");
        console.log(`login failed ip=${ip}`);
        return send(res, 401, { error: "Wrong username or password." });
      }
      ipLimiter.reset(ip);
      console.log(`login ok ip=${ip} user=${email}`);
      return send(res, 200, { ok: true }, { "Set-Cookie": cookie(signSession(SECRET, email, TTL), TTL) });
    }
    if (url.pathname === "/api/admin/logout" && req.method === "POST") return send(res, 200, { ok: true }, { "Set-Cookie": cookie("", 0) });
    if (url.pathname === "/api/admin/session" && req.method === "GET") return authed(req) ? send(res, 200, { ok: true }) : send(res, 401, { error: "unauthorized" });

    if (url.pathname === "/api/admin/stats" && req.method === "GET") {
      if (!authed(req)) return send(res, 401, { error: "unauthorized" });
      const days = Number(url.searchParams.get("days") || 30);
      if (!RANGES.includes(days)) return send(res, 400, { error: `days must be one of ${RANGES.join(", ")}` });
      const d = await data(url.searchParams.get("refresh") === "1");
      const now = new Date();
      return send(res, 200, {
        ...aggregate(buildEvents(d), days, now),
        newUsers: newUsers(d.users, days, now),
        loadedAt: d.loadedAt.toISOString(),
        listenTracking: d.listens.length > 0,
      });
    }
    if (url.pathname === "/api/admin/events" && req.method === "GET") {
      if (!authed(req)) return send(res, 401, { error: "unauthorized" });
      const days = Number(url.searchParams.get("days") || 30);
      if (!RANGES.includes(days)) return send(res, 400, { error: `days must be one of ${RANGES.join(", ")}` });
      const d = await data(false);
      const out = eventRows(buildEvents(d), d.directory, String(url.searchParams.get("type") || ""), days, new Date());
      return out ? send(res, 200, out) : send(res, 400, { error: "unknown type" });
    }
    return send(res, 404, { error: "not found" });
  } catch (err) {
    console.error("request failed", err?.code || "", err?.message || err);
    return send(res, 500, { error: "server error" });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`imagym-admin-api listening on 127.0.0.1:${PORT} (${EMAILS.length} admin email(s))`));
