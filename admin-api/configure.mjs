// Run on the host as root, once: sudo /usr/local/bin/node /srv/imagym-admin/current/configure.mjs --emails a@x.com,b@y.org
// Prompts for the shared admin password (no echo; the allowed emails are hardcoded in src/allowlist.mjs), writes /etc/imagym-admin/env (0640 root:imagym-admin) with a scrypt hash
// and a fresh session secret, and checks the service-account file. Prints only the Firebase project id, never a secret.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, chownSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { hashPassword } from "./src/auth.mjs";

const DIR = process.env.IMAGYM_ADMIN_DIR || "/etc/imagym-admin"; // override is for tests only
const KEY = `${DIR}/firebase-service-account.json`;
const ENV = `${DIR}/env`;
const asRoot = process.getuid?.() === 0;
if (!asRoot && !process.env.IMAGYM_ADMIN_DIR) { console.error("Run with sudo."); process.exit(1); }
if (!existsSync(KEY)) { console.error(`Missing ${KEY}. Copy the service-account JSON there first.`); process.exit(1); }
let project;
try {
  const k = JSON.parse(readFileSync(KEY, "utf8"));
  if (k.type !== "service_account" || !k.project_id || !k.private_key || !k.client_email) throw new Error("not a service-account file");
  project = k.project_id;
} catch (e) { console.error(`${KEY} is not a valid service-account JSON (${e.message}).`); process.exit(1); }
console.log(`Service account is for Firebase project: ${project}`);

// TTY: raw mode, hidden input is never echoed. Not a TTY (tests): one line per answer from stdin.
const piped = process.stdin.isTTY ? null : readFileSync(0, "utf8").split("\n");
function ask(q, hide = false) {
  process.stdout.write(q);
  if (piped) { process.stdout.write("\n"); return Promise.resolve(piped.shift() ?? ""); }
  return new Promise((resolve) => {
    let buf = "";
    const done = () => { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off("data", onData); process.stdout.write("\n"); resolve(buf); };
    const onData = (chunk) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\r" || ch === "\n") return done();
        if (ch === "\u0003") { process.stdin.setRawMode(false); process.stdout.write("\n"); process.exit(130); }
        if (ch === "\u007f" || ch === "\b") { if (buf.length) { buf = buf.slice(0, -1); if (!hide) process.stdout.write("\b \b"); } continue; }
        buf += ch; if (!hide) process.stdout.write(ch);
      }
    };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", onData);
  });
}

const pw = await ask("Admin password (min 14 characters): ", true);
const pw2 = await ask("Repeat password: ", true);
if (pw.length < 14) { console.error("Password too short."); process.exit(1); }
if (pw !== pw2) { console.error("Passwords differ."); process.exit(1); }

const ei = process.argv.indexOf("--emails");
const emails = ei > 0 ? process.argv[ei + 1] : "";
if (!/^[^\s,@]+@[^\s,@]+(,[^\s,@]+@[^\s,@]+)*$/.test(emails || "")) { console.error("Pass the admin emails: --emails a@x.com,b@y.org"); process.exit(1); }
const body = [
  `ADMIN_EMAILS=${emails}`,
  `ADMIN_PASSWORD_HASH=${hashPassword(pw)}`,
  `ADMIN_SESSION_SECRET=${randomBytes(32).toString("hex")}`,
  `GOOGLE_APPLICATION_CREDENTIALS=${KEY}`,
  `PORT=8091`,
  "",
].join("\n");
writeFileSync(ENV, body, { mode: 0o640 });
chmodSync(ENV, 0o640); chmodSync(KEY, 0o640);
if (asRoot) { const gid = Number(execFileSync("id", ["-g", "imagym-admin"]).toString().trim()); chownSync(ENV, 0, gid); chownSync(KEY, 0, gid); }
console.log(`Wrote ${ENV}. Restart with: sudo systemctl restart imagym-admin`);
