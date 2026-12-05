// Siu's API: chat (streamed), job-fit, tour, messages, and an admin panel for Siddharth.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { makeSiu, profile, projects } from "../engine/index.js";
import { buildPrompt, rewritable } from "../engine/prompt.js";
import { normalize } from "../engine/text.js";
import { openDb } from "./db.js";
import { makeGemini } from "./gemini.js";

export function createApp({ dbFile = ":memory:", geminiKey = "", clientDir = null, fetchImpl, now = () => Date.now() } = {}) {
  const db = openDb(dbFile);
  const gemini = makeGemini(geminiKey, { fetchImpl });
  let siu = makeSiu(db.notes());
  const relearn = () => { siu = makeSiu(db.notes()); };

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));
  app.use((req, res, next) => {
    res.set({ "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "x-frame-options": "SAMEORIGIN" });
    next();
  });

  // ---------------------------------------------------------------- a small rate limit per visitor
  const hits = new Map();
  const limit = (max, windowMs) => (req, res, next) => {
    const key = `${req.ip}:${req.path}`, t = now();
    const h = (hits.get(key) || []).filter((x) => t - x < windowMs);
    if (h.length >= max) return res.status(429).json({ error: "Too many requests. Please wait a minute and try again." });
    h.push(t); hits.set(key, h); next();
  };

  // ---------------------------------------------------------------- public
  const publicProfile = () => ({
    name: profile.name, first_name: profile.first_name, ai_name: profile.ai_name, headline: profile.headline, pitch: profile.pitch,
    email: profile.email, linkedin: profile.linkedin, github: profile.github, portfolio: profile.portfolio, resume_url: profile.resume_url,
    looking_for: profile.looking_for, suggested: profile.suggested, gemini: Boolean(gemini),
  });
  app.get("/api/health", (req, res) => res.json({ ok: true, mode: gemini ? "gemini" : "basic" }));
  app.get("/api/profile", (req, res) => res.json({ profile: publicProfile(), projects: projects.map(({ slug, name, kind, tagline, tech, image, repo, live, play, itch }) => ({ slug, name, kind, tagline, tech, image, repo, live, play, itch })) }));
  app.get("/api/tour", (req, res) => res.json({ stops: siu.tour() }));
  app.post("/api/fit", limit(20, 60_000), (req, res) => {
    const text = String(req.body?.text || "");
    if (text.trim().length < 30) return res.status(400).json({ error: "Paste the job description (at least a few lines)." });
    res.json(siu.fit(text));
  });
  app.post("/api/message", limit(5, 60_000), (req, res) => {
    const name = String(req.body?.name || "").trim().slice(0, 100), email = String(req.body?.email || "").trim().slice(0, 200), body = String(req.body?.body || "").trim().slice(0, 4000);
    if (!name || !body) return res.status(400).json({ error: "Please add your name and a message." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Please add a valid email so Siddharth can reply." });
    db.addMessage({ name, email, body, session: String(req.body?.session || "").slice(0, 64) });
    res.json({ ok: true });
  });

  // The chat answer arrives as server-sent events: meta (sources, projects), text pieces, then done (follow-ups)
  app.post("/api/chat", limit(30, 60_000), async (req, res) => {
    const question = String(req.body?.question || "").slice(0, 600);
    const depth = req.body?.depth === "technical" ? "technical" : "simple";
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8).map((h) => ({ role: h.role === "assistant" ? "assistant" : "user", text: String(h.text || "").slice(0, 600), projects: Array.isArray(h.projects) ? h.projects.slice(0, 4).map(String) : [] })) : [];
    const session = String(req.body?.session || crypto.randomUUID()).slice(0, 64);
    const result = siu.ask(question, { history, depth });

    res.set({ "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    send("meta", { kind: result.kind, sources: result.sources.map(({ id, ...s }) => s), projects: result.projects, tour: result.tour || null, unknown: result.unknown, mode: gemini && rewritable(result) ? "gemini" : "basic" });

    let text = result.text;
    let streamed = false;
    if (gemini && rewritable(result)) {
      try {
        let out = "";
        for await (const piece of gemini.stream(buildPrompt({ profile, question, result, history, depth }))) {
          out += piece;
          if (!out.startsWith("[NO")) { send("delta", { t: piece }); streamed = true; }
        }
        if (out.trim() && !out.includes("[NO_ANSWER]")) text = out.trim();
        else if (streamed) send("replace", { text });
      } catch (e) {
        if (streamed) send("replace", { text });
        streamed = false;
        console.warn(`[siu] Gemini failed, basic mode used: ${e.message}`);
      }
    }
    if (!streamed) for (const piece of text.match(/\S+\s*/g) || []) send("delta", { t: piece });
    send("done", { followups: result.followups });
    res.end();

    try {
      const c = db.conversation(session);
      db.addTurn(c, "user", question);
      db.addTurn(c, "assistant", text, result.kind, result.unknown);
      if (result.unknown && question.trim()) db.addUnanswered(question.trim(), normalize(question));
    } catch (e) { console.warn(`[siu] could not save the conversation: ${e.message}`); }
  });

  // ---------------------------------------------------------------- admin (one owner, password set on first visit)
  const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString("hex");
  const sign = (secret, payload) => crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const tokenFor = (secret) => { const payload = `owner.${now() + 7 * 864e5}`; return `${payload}.${sign(secret, payload)}`; };
  const auth = (req, res, next) => {
    const a = db.admin(), tok = String(req.get("authorization") || "").replace(/^Bearer /, "");
    const i = tok.lastIndexOf(".");
    const payload = tok.slice(0, i), sig = tok.slice(i + 1), exp = Number(payload.split(".")[1]);
    const digest = (s) => crypto.createHash("sha256").update(s).digest();
    const ok = a && i > 0 && crypto.timingSafeEqual(digest(sign(a.secret, payload)), digest(sig)) && exp > now();
    if (!ok) return res.status(401).json({ error: "Please log in again." });
    next();
  };
  app.get("/api/admin/status", (req, res) => res.json({ setup: !db.admin() }));
  app.post("/api/admin/setup", limit(5, 60_000), (req, res) => {
    if (db.admin()) return res.status(409).json({ error: "The owner account already exists. Please log in." });
    const pw = String(req.body?.password || "");
    if (pw.length < 8) return res.status(400).json({ error: "Use a password of at least 8 characters." });
    const salt = crypto.randomBytes(16).toString("hex"), secret = crypto.randomBytes(32).toString("hex");
    db.setAdmin(salt, hash(pw, salt), secret);
    res.json({ token: tokenFor(secret) });
  });
  app.post("/api/admin/login", limit(8, 60_000), (req, res) => {
    const a = db.admin();
    if (!a) return res.status(409).json({ error: "Set a password first." });
    const given = Buffer.from(hash(String(req.body?.password || ""), a.salt)), real = Buffer.from(a.hash);
    if (!crypto.timingSafeEqual(given, real)) return res.status(401).json({ error: "Wrong password." });
    res.json({ token: tokenFor(a.secret) });
  });
  const admin = express.Router();
  admin.use(auth);
  admin.get("/overview", (req, res) => res.json({ ...db.stats(), mode: gemini ? "gemini" : "basic", knows: { projects: projects.length, pieces: siu.index.docs.length } }));
  admin.get("/messages", (req, res) => res.json(db.messages()));
  admin.post("/messages/:id/read", (req, res) => { db.markRead(Number(req.params.id)); res.json({ ok: true }); });
  admin.delete("/messages/:id", (req, res) => { db.deleteMessage(Number(req.params.id)); res.json({ ok: true }); });
  admin.get("/unanswered", (req, res) => res.json(db.unanswered()));
  admin.post("/unanswered/:id/answer", (req, res) => {
    const u = db.getUnanswered(Number(req.params.id)), answer = String(req.body?.answer || "").trim().slice(0, 2000);
    if (!u) return res.status(404).json({ error: "That question is gone." });
    if (answer.length < 3) return res.status(400).json({ error: "Write an answer first." });
    db.addNote(u.question, answer); db.setUnanswered(u.id, "answered"); relearn();
    res.json({ ok: true });
  });
  admin.post("/unanswered/:id/dismiss", (req, res) => { db.setUnanswered(Number(req.params.id), "dismissed"); res.json({ ok: true }); });
  admin.get("/conversations", (req, res) => res.json(db.conversations()));
  admin.get("/conversations/:id", (req, res) => res.json(db.turns(Number(req.params.id))));
  admin.get("/notes", (req, res) => res.json(db.notes()));
  admin.post("/notes", (req, res) => {
    const question = String(req.body?.question || "").trim().slice(0, 300), answer = String(req.body?.answer || "").trim().slice(0, 2000);
    if (!question || !answer) return res.status(400).json({ error: "Add both a question and its answer." });
    db.addNote(question, answer); relearn(); res.json({ ok: true });
  });
  admin.delete("/notes/:id", (req, res) => { db.deleteNote(Number(req.params.id)); relearn(); res.json({ ok: true }); });
  // Try a question and see how Siu decided
  admin.post("/test", (req, res) => {
    const question = String(req.body?.question || "");
    const result = siu.ask(question, { depth: req.body?.depth === "technical" ? "technical" : "simple" });
    const search = siu.index.search(question, { k: 5 }).map((h) => ({ title: h.chunk.title, heading: h.chunk.heading, score: Number(h.score.toFixed(2)), coverage: Number(h.coverage.toFixed(2)) }));
    res.json({ result, search });
  });
  app.use("/api/admin", admin);
  app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));

  // ---------------------------------------------------------------- the website (after npm run build)
  if (clientDir && fs.existsSync(clientDir)) {
    app.use(express.static(clientDir, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(clientDir, "index.html")));
  }
  app.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ error: err.status === 400 ? "That request didn't look right." : "Something went wrong on Siu's side." }); });

  return { app, db };
}
