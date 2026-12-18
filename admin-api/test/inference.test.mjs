import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createInferenceHandler } from "../src/inference.mjs";

async function fixture(t, options = {}) {
  const calls = [];
  const verifyToken = async token => {
    if (token !== "valid-firebase-token") throw new Error("expired");
    return { uid: "test-user" };
  };
  const fetchImpl = async (url, request) => {
    const payload = JSON.parse(request.body);
    calls.push({ url, payload, authorization: request.headers.Authorization });
    if (url.endsWith("/speech")) return new Response(new Uint8Array([1, 2, 3]), {
      headers: { "Content-Type": "audio/mpeg" },
    });
    return Response.json({ choices: [{ message: { content: "I breathe.", reasoning_content: "private trace" } }] });
  };
  const handler = createInferenceHandler({ verifyToken, apiKey: "test-provider-key", fetchImpl, ...options });
  const server = createServer((req, res) => handler(req, res, req.url));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = (path, body, token = "valid-firebase-token") => fetch(
    "http://127.0.0.1:" + server.address().port + "/api/inference/" + path,
    { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) },
  );
  return { calls, post };
}

const chat = { messages: [{ role: "user", content: "Write a calm sentence." }], max_tokens: 350 };

test("Firebase required and invalid tokens never reach Together", async t => {
  const { calls, post } = await fixture(t);
  assert.equal((await post("chat", chat, null)).status, 401);
  assert.equal((await post("speech", { input: "hello" }, "expired")).status, 401);
  assert.equal(calls.length, 0);
});

test("server owns model, key and reasoning settings", async t => {
  const { calls, post } = await fixture(t);
  const response = await post("chat", { ...chat, model: "untrusted", stream: true, temperature: 100 });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { content: "I breathe." });
  assert.equal(calls[0].authorization, "Bearer test-provider-key");
  assert.equal(calls[0].payload.model, "zai-org/GLM-5.3-Flash");
  assert.equal(calls[0].payload.reasoning_effort, "low");
  assert.equal(calls[0].payload.stream, false);
  assert.equal(calls[0].payload.temperature, 0.7);
});

test("speech returns bytes and selects the existing voice on the server", async t => {
  const { calls, post } = await fixture(t);
  const response = await post("speech", { input: "Breathe.", voice: "injected", model: "other" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "audio/mpeg");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array([1, 2, 3]));
  assert.equal(calls[0].payload.model, "Qwen/Qwen3-TTS-12Hz-1.7B");
  assert.equal(calls[0].payload.voice, "aiden");
});

test("invalid and oversized requests never consume provider capacity", async t => {
  const { calls, post } = await fixture(t);
  assert.equal((await post("chat", { ...chat, max_tokens: 1000000 })).status, 400);
  assert.equal((await post("chat", { ...chat, messages: [{ role: "tool", content: "hi" }] })).status, 400);
  assert.equal((await post("speech", { input: "x".repeat(70000) })).status, 400);
  assert.equal(calls.length, 0);
});

test("missing key fails closed and provider errors are sanitized", async t => {
  const missing = await fixture(t, { apiKey: "" });
  assert.equal((await missing.post("chat", chat)).status, 503);
  const failing = await fixture(t, { fetchImpl: async () => Response.json({ error: "private error" }, { status: 400 }) });
  const response = await failing.post("chat", chat);
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "Generation provider temporarily unavailable." });
});

test("per-user hourly quota bounds provider calls and resets", async t => {
  let time = 0;
  const { calls, post } = await fixture(t, { now: () => time });
  for (let i = 0; i < 30; i++) {
    const response = await post("chat", chat);
    assert.equal(response.status, 200);
    await response.text();
  }
  assert.equal((await post("chat", chat)).status, 429);
  assert.equal(calls.length, 30);
  time += 60 * 60 * 1000;
  assert.equal((await post("chat", chat)).status, 200);
});
