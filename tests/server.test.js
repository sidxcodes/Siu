import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "../server/app.js";

let server, base, db;
before(async () => {
  const made = createApp({ dbFile: ":memory:" });
  db = made.db;
  server = made.app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); });

const post = (path, body, token) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const get = (path, token) => fetch(base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });

// Reads Siu's streamed answer into { meta, text, done }
async function chat(question, extra = {}) {
  const res = await post("/api/chat", { question, session: "test-session", ...extra });
  assert.match(res.headers.get("content-type"), /^text\/event-stream/);
  const raw = await res.text();
  const out = { text: "" };
  for (const block of raw.split("\n\n").filter(Boolean)) {
    const event = /event: (\w+)/.exec(block)[1], data = JSON.parse(/data: (.*)/.exec(block)[1]);
    if (event === "delta") out.text += data.t; else if (event === "replace") out.text = data.text; else out[event] = data;
  }
  return out;
}

test("health and profile", async () => {
  assert.deepEqual(await (await get("/api/health")).json(), { ok: true, mode: "basic" });
  const p = await (await get("/api/profile")).json();
  assert.equal(p.profile.ai_name, "Siu");
  assert.equal(p.projects.length, 20);
  assert.equal(p.profile.gemini, false);
});

test("chat streams an answer with sources and follow-ups", async () => {
  const r = await chat("What is Tokenomy?");
  assert.equal(r.meta.kind, "project");
  assert.ok(r.meta.sources.length >= 1);
  assert.match(r.text, /Tokenomy/);
  assert.ok(r.done.followups.length >= 2);
});

test("unknown questions reach the admin, and his answer teaches Siu", async () => {
  const before = await chat("Does he have a driving licence?");
  assert.equal(before.meta.unknown, true);

  const setup = await (await post("/api/admin/setup", { password: "a-strong-password" })).json();
  assert.ok(setup.token);
  assert.equal((await post("/api/admin/setup", { password: "another-password" })).status, 409);
  assert.equal((await post("/api/admin/login", { password: "wrong-password" })).status, 401);
  const { token } = await (await post("/api/admin/login", { password: "a-strong-password" })).json();

  assert.equal((await get("/api/admin/unanswered")).status, 401);
  assert.equal((await get("/api/admin/unanswered", token.slice(0, -2) + "xx")).status, 401);
  const open = await (await get("/api/admin/unanswered", token)).json();
  const item = open.find((u) => /driving licence/.test(u.question));
  assert.ok(item);
  assert.equal((await post(`/api/admin/unanswered/${item.id}/answer`, { answer: "Yes, he has a two-wheeler driving licence." }, token)).status, 200);

  const after = await chat("Does he have a driving licence?");
  assert.equal(after.meta.unknown, false);
  assert.match(after.text, /two-wheeler/);

  const overview = await (await get("/api/admin/overview", token)).json();
  assert.ok(overview.questions >= 3 && overview.notes === 1);
  const convs = await (await get("/api/admin/conversations", token)).json();
  assert.ok(convs[0].turns >= 4);
});

test("leave a message", async () => {
  assert.equal((await post("/api/message", { name: "Asha", email: "not-an-email", body: "Hi" })).status, 400);
  assert.equal((await post("/api/message", { name: "Asha", email: "asha@example.com", body: "We'd like to interview Siddharth." })).status, 200);
  const { token } = await (await post("/api/admin/login", { password: "a-strong-password" })).json();
  const inbox = await (await get("/api/admin/messages", token)).json();
  assert.equal(inbox[0].name, "Asha");
});

test("job fit and tour", async () => {
  assert.equal((await post("/api/fit", { text: "short" })).status, 400);
  const fit = await (await post("/api/fit", { text: "Looking for a full stack intern with React, Node.js, Express, MongoDB and Docker experience." })).json();
  assert.ok(fit.score >= 80);
  const tour = await (await get("/api/tour")).json();
  assert.ok(tour.stops.length >= 5);
});

test("rewrites with Gemini when a key is set, and falls back to basic mode when Gemini fails", async () => {
  const fakeOk = async () => new Response(new ReadableStream({ start(c) {
    c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Tokenomy cuts AI bills [1]." }] } }] })}\n\n`)); c.close();
  } }), { status: 200 });
  const fakeFail = async () => new Response("nope", { status: 500 });
  for (const [impl, expect] of [[fakeOk, /cuts AI bills/], [fakeFail, /\*\*Tokenomy\*\* \(AI/]]) {
    const { app, db: d } = createApp({ geminiKey: "test-key", fetchImpl: impl });
    const s = app.listen(0); await new Promise((r) => s.once("listening", r));
    const res = await fetch(`http://127.0.0.1:${s.address().port}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: "What is Tokenomy?" }) });
    const raw = await res.text();
    let text = "";
    for (const block of raw.split("\n\n").filter(Boolean)) { const ev = /event: (\w+)/.exec(block)[1], data = JSON.parse(/data: (.*)/.exec(block)[1]); if (ev === "delta") text += data.t; if (ev === "replace") text = data.text; }
    assert.match(text, expect);
    s.close(); d.close();
  }
});

test("rate limit stops floods", async () => {
  const { app, db: d } = createApp({});
  const s = app.listen(0); await new Promise((r) => s.once("listening", r));
  const url = `http://127.0.0.1:${s.address().port}/api/message`;
  let last;
  for (let i = 0; i < 7; i++) last = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "x", email: "x@y.z", body: "hello" }) });
  assert.equal(last.status, 429);
  s.close(); d.close();
});
