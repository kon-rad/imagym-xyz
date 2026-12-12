// Pure aggregation. Input rows are plain objects with Date fields; no Firestore types.
export const RANGES = [7, 30, 60, 90];
const DAY = 86400000;
export const METRIC_TYPES = ["signups", "visualizations", "minutesCreated", "intentions", "plays", "minutesListened"];

export const dayKey = (d) => d.toISOString().slice(0, 10);
const startOfUtcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

function emptyDay() {
  return { signups: 0, visualizations: 0, minutesCreated: 0, intentions: 0, plays: 0, minutesListened: 0 };
}

function windowBounds(days, now) {
  const end = new Date(startOfUtcDay(now).getTime() + DAY); // exclusive, includes today
  const start = new Date(end.getTime() - days * DAY);
  return { start, end };
}

// events: [{ type, at: Date, value }]. type is one of the emptyDay keys; value defaults to 1.
export function aggregate(events, days, now = new Date()) {
  const { start, end } = windowBounds(days, now);
  const prevStart = new Date(start.getTime() - days * DAY);
  const series = new Map();
  for (let t = start.getTime(); t < end.getTime(); t += DAY) series.set(dayKey(new Date(t)), emptyDay());
  const totals = emptyDay();
  const previous = emptyDay();
  for (const e of events) {
    if (!(e.at instanceof Date) || Number.isNaN(e.at.getTime())) continue;
    const v = e.value ?? 1;
    if (e.at >= start && e.at < end) {
      series.get(dayKey(e.at))[e.type] += v;
      totals[e.type] += v;
    } else if (e.at >= prevStart && e.at < start) {
      previous[e.type] += v;
    }
  }
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10) / 10]));
  return {
    days,
    from: dayKey(start),
    to: dayKey(new Date(end.getTime() - 1)),
    totals: round(totals),
    previous: round(previous),
    series: [...series.entries()].map(([date, v]) => ({ date, ...round(v) })),
  };
}

export function newUsers(users, days, now = new Date(), limit = 200) {
  const { start } = windowBounds(days, now);
  return users
    .filter((u) => u.createdAt instanceof Date && u.createdAt >= start)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit)
    .map((u) => ({ username: u.username || "", email: u.email || "", createdAt: u.createdAt.toISOString() }));
}

// Turn raw rows into events. Each event carries the uid of the user who did it.
export function buildEvents({ users, intentions, calls, listens }) {
  const events = [];
  for (const u of users) if (u.createdAt) events.push({ type: "signups", at: u.createdAt, uid: u.uid });
  for (const i of intentions) if (i.createdAt) events.push({ type: "intentions", at: i.createdAt, uid: i.userId });
  for (const c of calls) {
    for (const v of c.visualizations) {
      const at = v.createdAt || c.startTime;
      if (!at) continue;
      events.push({ type: "visualizations", at, uid: c.userId, value: typeof v.duration === "number" && v.duration > 0 ? v.duration / 60 : undefined });
      if (typeof v.duration === "number" && v.duration > 0) events.push({ type: "minutesCreated", at, uid: c.userId, value: v.duration / 60 });
    }
  }
  for (const l of listens) {
    if (!l.createdAt) continue;
    if (l.kind === "play") events.push({ type: "plays", at: l.createdAt, uid: l.userId });
    else if (l.kind === "listen" && l.seconds > 0) events.push({ type: "minutesListened", at: l.createdAt, uid: l.userId, value: Math.min(l.seconds, 3600) / 60 });
  }
  return events;
}

// Rows behind one chart: every event of one type inside the window, newest first, with who did it.
// Intention titles are private writing and are never included.
export function eventRows(events, directory, type, days, now = new Date(), limit = 2000) {
  if (!METRIC_TYPES.includes(type)) return null;
  const { start, end } = windowBounds(days, now);
  const rows = events
    .filter((e) => e.type === type && e.at instanceof Date && e.at >= start && e.at < end)
    .sort((a, b) => b.at - a.at);
  return {
    type,
    days,
    total: rows.length,
    truncated: rows.length > limit,
    rows: rows.slice(0, limit).map((e) => {
      const u = directory.get(e.uid) || {};
      return {
        at: e.at.toISOString(),
        uid: e.uid || "",
        username: u.username || "",
        email: u.email || "",
        value: typeof e.value === "number" ? Math.round(e.value * 10) / 10 : null,
      };
    }),
  };
}
