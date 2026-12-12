import test from "node:test";
import assert from "node:assert/strict";
import { createLimiter, hashPassword, parseCookies, signSession, verifyPassword, verifySession } from "../src/auth.mjs";
import { aggregate, buildEvents, newUsers } from "../src/stats.mjs";

test("password hash round trip and rejection", () => {
  const h = hashPassword("correct horse battery");
  assert.ok(verifyPassword("correct horse battery", h));
  assert.ok(!verifyPassword("wrong", h));
  assert.ok(!verifyPassword("x", "garbage"));
  assert.ok(!verifyPassword("x", "scrypt$1$zz$zz"));
});

test("session sign, tamper, expiry", () => {
  const s = "s".repeat(32);
  const t = signSession(s, "konrad", 60, 1_000_000);
  assert.equal(verifySession(s, t, 1_000_000 + 30_000).u, "konrad");
  assert.equal(verifySession(s, t, 1_000_000 + 61_000), null);
  assert.equal(verifySession("o".repeat(32), t, 1_000_000), null);
  assert.equal(verifySession(s, t.replace(/.$/, "x"), 1_000_000), null);
  assert.equal(verifySession(s, "", 1), null);
});

test("limiter blocks after limit and expires", () => {
  const l = createLimiter(3, 1000);
  for (let i = 0; i < 3; i++) l.fail("a", 0);
  assert.ok(l.blocked("a", 500));
  assert.ok(!l.blocked("a", 1500));
  assert.ok(!l.blocked("b", 0));
  l.fail("a", 2000); l.reset("a");
  assert.ok(!l.blocked("a", 2000));
});

test("cookie parse", () => assert.deepEqual(parseCookies("a=1; imagym_admin=x%20y"), { a: "1", imagym_admin: "x y" }));

const now = new Date("2026-12-12T10:00:00Z");
const d = (s) => new Date(s);

test("aggregate windows, previous window, totals and zero-filled series", () => {
  const events = [
    { type: "signups", at: d("2026-12-12T01:00:00Z") },
    { type: "signups", at: d("2026-12-06T00:00:00Z") },   // first day of a 7-day window ending 12-12
    { type: "signups", at: d("2026-12-05T23:59:00Z") },   // previous window
    { type: "signups", at: d("2026-11-29T00:00:00Z") },   // previous window start
    { type: "signups", at: d("2026-11-28T23:59:00Z") },   // outside both
    { type: "minutesCreated", at: d("2026-12-10T00:00:00Z"), value: 2.55 },
  ];
  const a = aggregate(events, 7, now);
  assert.equal(a.series.length, 7);
  assert.equal(a.from, "2026-12-06");
  assert.equal(a.to, "2026-12-12");
  assert.equal(a.totals.signups, 2);
  assert.equal(a.previous.signups, 2);
  assert.equal(a.totals.minutesCreated, 2.6);
  assert.equal(a.series.at(-1).signups, 1);
  assert.equal(a.series[1].signups, 0);
});

test("buildEvents maps calls, visualizations and listens", () => {
  const ev = buildEvents({
    users: [{ createdAt: d("2026-12-11T00:00:00Z") }],
    intentions: [{ createdAt: d("2026-12-11T00:00:00Z") }, { createdAt: null }],
    calls: [{ startTime: d("2026-12-01T00:00:00Z"), visualizations: [{ createdAt: null, duration: 120 }, { createdAt: d("2026-12-11T00:00:00Z"), duration: null }] }],
    listens: [{ kind: "play", createdAt: d("2026-12-11T00:00:00Z") }, { kind: "listen", seconds: 90, createdAt: d("2026-12-11T00:00:00Z") }, { kind: "listen", seconds: 0, createdAt: d("2026-12-11T00:00:00Z") }],
  });
  const count = (t) => ev.filter((e) => e.type === t).length;
  assert.equal(count("signups"), 1);
  assert.equal(count("intentions"), 1);
  assert.equal(count("visualizations"), 2);
  assert.equal(count("minutesCreated"), 1);
  assert.equal(count("plays"), 1);
  assert.equal(ev.find((e) => e.type === "minutesListened").value, 1.5);
  assert.equal(count("minutesListened"), 1);
});

test("newUsers filters by window, sorts newest first", () => {
  const u = newUsers([
    { username: "a", email: "a@x", createdAt: d("2026-12-01T00:00:00Z") },
    { username: "b", email: "b@x", createdAt: d("2026-12-11T00:00:00Z") },
    { username: "c", email: "c@x", createdAt: d("2026-12-09T00:00:00Z") },
  ], 7, now);
  assert.deepEqual(u.map((x) => x.username), ["b", "c"]);
});

import { isAllowedEmail, parseEmails } from "../src/allowlist.mjs";
test("allowlist parses the comma list and matches exactly", () => {
  const list = parseEmails(" A@x.com, b@y.org ,,notanemail, ");
  assert.deepEqual(list, ["a@x.com", "b@y.org"]);
  assert.ok(isAllowedEmail(" A@X.com ", list));
  assert.ok(isAllowedEmail("b@y.org", list));
  assert.ok(!isAllowedEmail("a@x.com.evil.io", list));
  assert.ok(!isAllowedEmail("", list));
  assert.ok(!isAllowedEmail(undefined, list));
  assert.ok(!isAllowedEmail("a@x.com", parseEmails("")));
  assert.deepEqual(parseEmails(undefined), []);
});

test("eventRows lists who did what, newest first, and rejects unknown types", async () => {
  const { eventRows } = await import("../src/stats.mjs");
  const now = d("2026-12-12T12:00:00Z");
  const dir = new Map([["u1", { username: "ann", email: "ann@x.io" }]]);
  const ev = [
    { type: "intentions", at: d("2026-12-10T08:00:00Z"), uid: "u1" },
    { type: "intentions", at: d("2026-12-11T09:30:00Z"), uid: "ghost" },
    { type: "intentions", at: d("2026-10-01T00:00:00Z"), uid: "u1" },
    { type: "visualizations", at: d("2026-12-11T09:30:00Z"), uid: "u1", value: 2.55 },
  ];
  const out = eventRows(ev, dir, "intentions", 7, now);
  assert.equal(out.total, 2);
  assert.equal(out.rows[0].uid, "ghost");
  assert.equal(out.rows[0].username, "");
  assert.equal(out.rows[1].email, "ann@x.io");
  assert.equal(out.rows[1].value, null);
  assert.equal(eventRows(ev, dir, "visualizations", 7, now).rows[0].value, 2.6);
  assert.equal(eventRows(ev, dir, "nope", 7, now), null);
  assert.equal(eventRows(ev, dir, "intentions", 7, now, 1).truncated, true);
});
