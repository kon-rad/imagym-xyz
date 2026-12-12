"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import BarChart from "./BarChart";

type Totals = { signups: number; visualizations: number; minutesCreated: number; intentions: number; plays: number; minutesListened: number };
type Day = Totals & { date: string };
type Stats = {
  days: number;
  from: string;
  to: string;
  totals: Totals;
  previous: Totals;
  series: Day[];
  newUsers: { username: string; email: string; createdAt: string }[];
  loadedAt: string;
  listenTracking: boolean;
};

type Row = { at: string; uid: string; username: string; email: string; value: number | null };
type Rows = { rows: Row[]; total: number; truncated: boolean };
type Detail = { key: keyof Totals; date: string | null };

const RANGES = [7, 30, 60, 90] as const;

const METRICS: { key: keyof Totals; label: string; unit?: string; listen?: boolean }[] = [
  { key: "signups", label: "Sign-ups" },
  { key: "intentions", label: "Intentions created" },
  { key: "visualizations", label: "Visualizations created" },
  { key: "minutesCreated", label: "Minutes of visualization created", unit: "min" },
  { key: "plays", label: "Visualization plays", listen: true },
  { key: "minutesListened", label: "Minutes listened", unit: "min", listen: true },
];

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 }));

function delta(now: number, prev: number) {
  if (prev === 0) return now === 0 ? "no change" : "new";
  const p = Math.round(((now - prev) / prev) * 100);
  return `${p > 0 ? "+" : ""}${p}%`;
}

export default function AdminApp() {
  const [state, setState] = useState<"checking" | "out" | "in">("checking");
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  function openDetail(key: keyof Totals, date: string | null) {
    setDetail({ key, date });
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const load = useCallback(async (d: number, refresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/stats?days=${d}${refresh ? "&refresh=1" : ""}`, { credentials: "same-origin" });
      if (res.status === 401) { setState("out"); return; }
      if (!res.ok) throw new Error("The server could not load the data.");
      setStats(await res.json());
      setState("in");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/admin/session", { credentials: "same-origin" })
      .then((r) => (r.ok ? (setState("in"), load(30)) : setState("out")))
      .catch(() => setState("out"));
  }, [load]);

  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    setStats(null);
    setState("out");
  }

  if (state === "checking") return <main className="adm"><p className="adm-muted">Loading…</p></main>;
  if (state === "out") return <Login onDone={() => load(days)} />;

  return (
    <main className="adm">
      <header className="adm-head">
        <div>
          <h1>Imagym admin</h1>
          {stats && <p className="adm-muted">{stats.from} to {stats.to} (UTC) · data loaded {new Date(stats.loadedAt).toLocaleTimeString()}</p>}
        </div>
        <div className="adm-actions">
          <div role="tablist" aria-label="Date range" className="adm-tabs">
            {RANGES.map((r) => (
              <button key={r} role="tab" aria-selected={days === r} className={days === r ? "on" : ""} onClick={() => { setDays(r); setDetail(null); load(r); }}>
                {r} days
              </button>
            ))}
          </div>
          <button className="adm-ghost" onClick={() => load(days, true)} disabled={loading}>Refresh</button>
          <button className="adm-ghost" onClick={signOut}>Sign out</button>
        </div>
      </header>

      {error && <p className="adm-error" role="alert">{error}</p>}
      {!stats && !error && <p className="adm-muted">Loading data…</p>}

      {stats && (
        <>
          {!stats.listenTracking && (
            <p className="adm-note">No listen events have arrived yet, so plays and minutes listened show 0. They fill in once users run an app build that records them.</p>
          )}
          <section className="adm-grid" aria-label="Key metrics" aria-busy={loading}>
            {METRICS.map((m) => (
              <article key={m.key} className="adm-card">
                <h2>{m.label}</h2>
                <p className="adm-big">{fmt(stats.totals[m.key])}{m.unit ? <span> {m.unit}</span> : null}</p>
                <p className="adm-muted">{delta(stats.totals[m.key], stats.previous[m.key])} vs previous {stats.days} days ({fmt(stats.previous[m.key])})</p>
                <BarChart data={stats.series.map((d) => ({ date: d.date, value: d[m.key] }))} label={m.label} unit={m.unit} selected={detail?.key === m.key ? detail.date : null} onSelect={(date) => openDetail(m.key, date)} />
                <button className="adm-link" onClick={() => openDetail(m.key, null)}>Show details</button>
              </article>
            ))}
          </section>

          {detail && (
            <section ref={detailRef} className="adm-card adm-users" aria-label="Details">
              <DetailTable key={`${detail.key}-${days}`} days={days} detail={detail} label={METRICS.find((m) => m.key === detail.key)!.label} unit={METRICS.find((m) => m.key === detail.key)?.unit} onDate={(date) => setDetail({ key: detail.key, date })} onClose={() => setDetail(null)} onExpired={() => setState("out")} />
            </section>
          )}

          <section className="adm-card adm-users">
            <h2>New accounts ({stats.newUsers.length}{stats.newUsers.length === 200 ? "+" : ""})</h2>
            {stats.newUsers.length === 0 ? (
              <p className="adm-muted">No new accounts in this range.</p>
            ) : (
              <div className="adm-scroll">
                <table>
                  <thead><tr><th>Username</th><th>Email</th><th>Signed up (UTC)</th></tr></thead>
                  <tbody>
                    {stats.newUsers.map((u, i) => (
                      <tr key={i}>
                        <td>{u.username || <span className="adm-muted">none</span>}</td>
                        <td>{u.email || <span className="adm-muted">none</span>}</td>
                        <td>{u.createdAt.slice(0, 16).replace("T", " ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

const when = (iso: string) => iso.slice(0, 16).replace("T", " ");

function DetailTable({ days, detail, label, unit, onDate, onClose, onExpired }: { days: number; detail: Detail; label: string; unit?: string; onDate: (d: string | null) => void; onClose: () => void; onExpired: () => void }) {
  const [data, setData] = useState<Rows | null>(null);
  const [error, setError] = useState("");
  const expired = useRef(onExpired);
  expired.current = onExpired;

  useEffect(() => {
    let live = true;
    fetch(`/api/admin/events?days=${days}&type=${detail.key}`, { credentials: "same-origin" })
      .then(async (r) => {
        if (r.status === 401) { expired.current(); return; }
        if (!r.ok) throw new Error("The server could not load the details.");
        const body = (await r.json()) as Rows;
        if (live) setData(body);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Request failed."));
    return () => { live = false; };
  }, [days, detail.key]);

  const rows = data ? (detail.date ? data.rows.filter((r) => r.at.slice(0, 10) === detail.date) : data.rows) : [];
  const showValue = !!unit;

  return (
    <>
      <div className="adm-detail-head">
        <h2>{label}: {detail.date ? detail.date : `last ${days} days`} ({data ? rows.length : "…"})</h2>
        <div className="adm-actions">
          {detail.date && <button className="adm-ghost" onClick={() => onDate(null)}>Show all {days} days</button>}
          <button className="adm-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      {!data && !error && <p className="adm-muted">Loading details…</p>}
      {data && rows.length === 0 && <p className="adm-muted">Nothing happened {detail.date ? "on this day" : "in this range"}.</p>}
      {data && rows.length > 0 && (
        <div className="adm-scroll">
          <table>
            <thead><tr><th>Time (UTC)</th><th>Username</th><th>Email</th>{showValue && <th>{unit === "min" ? "Minutes" : unit}</th>}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{when(r.at)}</td>
                  <td>{r.username || <span className="adm-muted">{r.uid ? "unknown" : "none"}</span>}</td>
                  <td>{r.email || <span className="adm-muted">none</span>}</td>
                  {showValue && <td>{r.value ?? ""}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.truncated && <p className="adm-muted">Showing the newest {data.rows.length} of {data.total}.</p>}
    </>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      if (res.ok) { setPassword(""); onDone(); return; }
      const body = await res.json().catch(() => ({}));
      setError(body.error || "Sign in failed.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="adm adm-login">
      <form onSubmit={submit} className="adm-card">
        <h1>Imagym admin</h1>
        <label>Email<input type="email" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
        {error && <p className="adm-error" role="alert">{error}</p>}
        <button className="adm-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
