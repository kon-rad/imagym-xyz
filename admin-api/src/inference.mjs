const API_ROOT = "https://api.together.ai/v1";
const CHAT_MODEL = "zai-org/GLM-5.3-Flash";
const SPEECH_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B";
const HOUR = 60 * 60 * 1000;
const MAX_BODY = 64 * 1024;

const limits = {
  chat: { user: 30, global: 300 },
  speech: { user: 60, global: 900 },
};

function json(res, status, body) {
  if (res.destroyed) return;
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) continue;
    chunks.push(chunk);
  }
  if (size > MAX_BODY) throw new Error("body too large");
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function chatPayload(body) {
  if (!Array.isArray(body?.messages) || body.messages.length < 1 || body.messages.length > 2) return null;
  if (!body.messages.every(m => ["system", "user"].includes(m?.role)
      && typeof m?.content === "string" && m.content.trim().length > 0)) return null;
  if (body.messages.at(-1).role !== "user") return null;
  if (body.messages.length === 2 && body.messages[0].role !== "system") return null;
  if (![350, 4000].includes(body.max_tokens)) return null;
  return {
    model: CHAT_MODEL,
    messages: body.messages.map(({ role, content }) => ({ role, content })),
    max_tokens: body.max_tokens,
    temperature: 0.7,
    reasoning_effort: "low",
    stream: false,
  };
}

function speechPayload(body) {
  if (typeof body?.input !== "string" || !body.input.trim() || body.input.length > 12000) return null;
  return {
    model: SPEECH_MODEL,
    input: body.input,
    voice: "aiden",
    language: "en",
    response_format: "mp3",
    extra_params: { instructions: "Calm, warm and unhurried guided visualization narration." },
  };
}

export function createInferenceHandler({ verifyToken, apiKey, fetchImpl = fetch, now = Date.now }) {
  let windowStart = now();
  const counts = new Map();
  const active = new Map();
  let totalActive = 0;

  function reserve(uid, kind) {
    const time = now();
    if (time - windowStart >= HOUR) {
      counts.clear();
      windowStart = time;
    }
    const userKey = kind + ":" + uid;
    const globalKey = kind;
    const userCount = counts.get(userKey) || 0;
    const globalCount = counts.get(globalKey) || 0;
    const userActive = active.get(uid) || 0;
    if (userCount >= limits[kind].user || globalCount >= limits[kind].global
        || userActive >= 5 || totalActive >= 20) return null;
    counts.set(userKey, userCount + 1);
    counts.set(globalKey, globalCount + 1);
    active.set(uid, userActive + 1);
    totalActive++;
    return () => {
      const remaining = active.get(uid) - 1;
      if (remaining) active.set(uid, remaining);
      else active.delete(uid);
      totalActive--;
    };
  }

  return async function handle(req, res, pathname) {
    const kind = pathname === "/api/inference/chat" ? "chat"
      : pathname === "/api/inference/speech" ? "speech" : null;
    if (!kind) return json(res, 404, { error: "not found" });
    if (req.method !== "POST") return json(res, 405, { error: "method not allowed" });
    const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || "");
    if (!match) return json(res, 401, { error: "Sign in required." });
    let uid;
    try {
      uid = (await verifyToken(match[1])).uid;
      if (!uid) throw new Error("missing uid");
    } catch {
      return json(res, 401, { error: "Sign in required." });
    }
    if (!apiKey) return json(res, 503, { error: "Inference is temporarily unavailable." });
    let body;
    try { body = await readBody(req); }
    catch { return json(res, 400, { error: "Invalid request." }); }
    const payload = kind === "chat" ? chatPayload(body) : speechPayload(body);
    if (!payload) return json(res, 400, { error: "Invalid request." });
    const release = reserve(uid, kind);
    if (!release) return json(res, 429, { error: "Generation limit reached. Try again later." });

    const disconnect = new AbortController();
    const onClose = () => disconnect.abort();
    res.once("close", onClose);
    try {
      const endpoint = kind === "chat" ? "/chat/completions" : "/audio/speech";
      const upstream = await fetchImpl(API_ROOT + endpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.any([disconnect.signal, AbortSignal.timeout(100_000)]),
        redirect: "error",
      });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        const status = upstream.status === 429 ? 429 : 502;
        return json(res, status, { error: "Generation provider temporarily unavailable." });
      }
      if (kind === "chat") {
        const result = await upstream.json();
        const content = result?.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) {
          return json(res, 502, { error: "Empty script response. Please retry." });
        }
        return json(res, 200, { content });
      }
      const type = upstream.headers.get("content-type") || "";
      if (!type.startsWith("audio/") && !type.startsWith("application/octet-stream")) {
        await upstream.body?.cancel();
        return json(res, 502, { error: "Invalid speech response. Please retry." });
      }
      const audio = Buffer.from(await upstream.arrayBuffer());
      if (!audio.length) return json(res, 502, { error: "Empty speech response. Please retry." });
      if (res.destroyed) return;
      res.writeHead(200, {
        "Content-Type": "audio/mpeg",
        "Content-Length": audio.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(audio);
    } catch {
      return json(res, 502, { error: "Generation provider temporarily unavailable." });
    } finally {
      res.off("close", onClose);
      release();
    }
  };
}
