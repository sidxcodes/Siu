import { useEffect, useMemo, useRef, useState } from "react";
import { renderMarkdown } from "../../engine/render.js";
import { api, session, streamChat } from "./api.js";
import { canListen, canSpeak, listen, speak, stopSpeaking } from "./voice.js";
import { Avatar } from "./Avatar.jsx";

let nextId = 1;

export function Chat({ data, compact = false, queued = null }) {
  const { profile, projects } = data;
  const bySlug = useMemo(() => new Map(projects.map((p) => [p.slug, p])), [projects]);
  const [messages, setMessages] = useState(() => [{ id: nextId++, role: "assistant", kind: "greeting", text: `Hi! I'm **${profile.ai_name}**, ${profile.first_name}'s twin AI. Ask me about his projects, skills or studies. Every answer comes from his real résumé and project write-ups, with sources.`, followups: profile.suggested.slice(0, 4), sources: [], projects: [] }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [depth, setDepth] = useState(() => localStorage.getItem("siu-depth") || "simple");
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(null);
  const logRef = useRef(null), inputRef = useRef(null), abortRef = useRef(null);

  useEffect(() => { try { localStorage.setItem("siu-depth", depth); } catch { /* private window */ } }, [depth]);
  useEffect(() => { const el = logRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [messages]);
  useEffect(() => () => { abortRef.current?.abort(); stopSpeaking(); }, []);
  // A question from outside the chat (the "Take the tour" button)
  useEffect(() => { if (queued) send(queued.text); }, [queued?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id, fn) => setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, ...fn(m) } : m)));

  async function send(text) {
    const question = String(text ?? input).trim();
    if (!question || busy) return;
    setInput(""); setBusy(true); stopSpeaking();
    const history = messages.filter((m) => m.kind !== "greeting").slice(-8).map((m) => ({ role: m.role, text: m.text, projects: m.projects || [] }));
    const you = { id: nextId++, role: "user", text: question };
    const me = { id: nextId++, role: "assistant", text: "", streaming: true, sources: [], projects: [], followups: [] };
    setMessages((ms) => [...ms, you, me]);
    abortRef.current = new AbortController();
    try {
      await streamChat({ question, history, depth }, (ev, d) => {
        if (ev === "meta") update(me.id, () => ({ kind: d.kind, sources: d.sources, projects: d.projects, tour: d.tour, unknown: d.unknown, mode: d.mode, step: 0 }));
        else if (ev === "delta") update(me.id, (m) => ({ text: m.text + d.t }));
        else if (ev === "replace") update(me.id, () => ({ text: d.text }));
        else if (ev === "done") update(me.id, (m) => { if (voiceOn) speak(m.text); return { followups: d.followups, streaming: false }; });
      }, abortRef.current.signal);
    } catch (e) {
      if (e.name !== "AbortError") update(me.id, () => ({ text: `Sorry, I couldn't answer just now (${e.message}). Please try again in a moment.`, kind: "error" }));
    } finally {
      update(me.id, () => ({ streaming: false }));
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function stop() { abortRef.current?.abort(); setBusy(false); }
  function reset() { stop(); stopSpeaking(); setMessages((ms) => ms.slice(0, 1)); }
  function mic() {
    if (listening) { listening.stop(); return; }
    const r = listen({
      onText: (t, final) => { setInput(t); if (final) { setListening(null); send(t); } },
      onEnd: () => setListening(null),
    });
    setListening(r);
  }

  return (
    <section className={`chat${compact ? " compact" : ""}`} aria-label={`Chat with ${profile.ai_name}`}>
      <header className="chat-head">
        <Avatar thinking={busy} />
        <div className="who"><b>{profile.ai_name}</b><small>{profile.first_name}'s twin AI · {profile.gemini ? "natural answers" : "answers from facts"}</small></div>
        <div className="depth" role="radiogroup" aria-label="How deep should answers go">
          {[["simple", "Simple"], ["technical", "Technical"]].map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={depth === v} className={depth === v ? "on" : ""} onClick={() => setDepth(v)}>{l}</button>
          ))}
        </div>
        {canSpeak && <button type="button" className={`icon${voiceOn ? " on" : ""}`} aria-pressed={voiceOn} title={voiceOn ? "Stop reading answers aloud" : "Read answers aloud"} onClick={() => { setVoiceOn(!voiceOn); stopSpeaking(); }}>{voiceOn ? "🔊" : "🔈"}</button>}
        <button type="button" className="icon" title="Start over" aria-label="Start over" onClick={reset}>↺</button>
      </header>

      <div className="log" ref={logRef} aria-live="polite">
        {messages.map((m) => m.role === "user"
          ? <div key={m.id} className="msg you">{m.text}</div>
          : <Answer key={m.id} m={m} bySlug={bySlug} depth={depth} profile={profile} onAsk={send} onStep={(step) => update(m.id, () => ({ step }))} />)}
      </div>

      <form className="ask" onSubmit={(e) => { e.preventDefault(); send(); }}>
        {canListen && <button type="button" className={`icon mic${listening ? " live" : ""}`} onClick={mic} aria-label={listening ? "Stop listening" : "Ask by speaking"} title={listening ? "Stop listening" : "Ask by speaking"}>🎙</button>}
        <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} placeholder={listening ? "Listening…" : `Ask ${profile.ai_name} about ${profile.first_name}…`} maxLength={600} aria-label={`Your question for ${profile.ai_name}`} />
        {busy ? <button type="button" className="send" onClick={stop}>Stop</button> : <button type="submit" className="send" disabled={!input.trim()}>Ask</button>}
      </form>
    </section>
  );
}

function Answer({ m, bySlug, depth, profile, onAsk, onStep }) {
  const [open, setOpen] = useState(null);
  const html = useMemo(() => renderMarkdown(m.text), [m.text]);
  const cards = (m.kind === "tour" ? [] : (m.projects || []).slice(0, m.kind === "project" ? 1 : 2)).map((s) => bySlug.get(s)).filter(Boolean);
  const clickCite = (e) => { const b = e.target.closest("[data-cite]"); if (b) setOpen(Number(b.dataset.cite) === open ? null : Number(b.dataset.cite)); };
  return (
    <div className="msg siu">
      {m.streaming && !m.text ? <span className="typing" aria-label="Siu is thinking"><i /><i /><i /></span> : <div className="md" onClick={clickCite} dangerouslySetInnerHTML={{ __html: html }} />}
      {open && m.sources[open - 1] && (
        <div className="source"><b>Source {open}: {m.sources[open - 1].title}{m.sources[open - 1].heading && m.sources[open - 1].heading !== m.sources[open - 1].title ? `, ${m.sources[open - 1].heading}` : ""}</b>
          <p>{m.sources[open - 1].text.slice(0, 420)}{m.sources[open - 1].text.length > 420 ? "…" : ""}</p>
          {m.sources[open - 1].url && <a href={m.sources[open - 1].url} target="_blank" rel="noopener">Open the original</a>}
        </div>
      )}
      {!m.streaming && m.sources?.length > 0 && !open && <p className="from">From {[...new Set(m.sources.map((s) => s.title))].join(", ")} · tap a number to see the fact</p>}
      {m.tour && <Tour stops={m.tour} step={m.step || 0} depth={depth} onStep={onStep} />}
      {!m.streaming && cards.length > 0 && <div className="cards">{cards.map((p) => <ProjectCard key={p.slug} p={p} />)}</div>}
      {!m.streaming && m.unknown && <LeaveMessage profile={profile} />}
      {!m.streaming && m.followups?.length > 0 && (
        <div className="chips" aria-label="Suggested questions">{m.followups.map((f) => <button key={f} type="button" className="chip" onClick={() => onAsk(f)}>{f}</button>)}</div>
      )}
    </div>
  );
}

export function ProjectCard({ p }) {
  return (
    <article className="card">
      {p.image && <img src={p.image} alt="" loading="lazy" />}
      <div>
        <small>{p.kind}</small>
        <h4>{p.name}</h4>
        <p>{p.tagline}</p>
        <div className="links">
          {p.play && <a className="primary" href={p.play} target="_blank" rel="noopener">Play ↗</a>}
          {p.live && <a className="primary" href={p.live} target="_blank" rel="noopener">Live ↗</a>}
          {p.repo && <a href={p.repo} target="_blank" rel="noopener">Code ↗</a>}
        </div>
      </div>
    </article>
  );
}

function Tour({ stops, step, depth, onStep }) {
  const s = stops[step];
  return (
    <div className="tour" aria-live="polite">
      <div className="tour-top"><span>Stop {s.step} of {s.of}</span><span className="dots">{stops.map((x, i) => <i key={x.slug} className={i === step ? "on" : ""} />)}</span></div>
      {s.image && <img src={s.image} alt={`Screenshot of ${s.name}`} />}
      <h4>{s.name} <small>{s.kind}</small></h4>
      <p>{depth === "technical" ? s.built : s.simple}</p>
      <ul>{s.wins.slice(0, depth === "technical" ? 3 : 2).map((w) => <li key={w}>{w}</li>)}</ul>
      {depth === "technical" && <p className="tech">{s.tech.join(" · ")}</p>}
      <div className="tour-nav">
        <button type="button" onClick={() => onStep(step - 1)} disabled={step === 0}>← Back</button>
        <div className="links">
          {s.play && <a href={s.play} target="_blank" rel="noopener">Play ↗</a>}
          {s.live && <a href={s.live} target="_blank" rel="noopener">Live ↗</a>}
          {s.repo && <a href={s.repo} target="_blank" rel="noopener">Code ↗</a>}
        </div>
        {step < stops.length - 1 ? <button type="button" className="next" onClick={() => onStep(step + 1)}>Next →</button> : <span className="end">That's the tour!</span>}
      </div>
    </div>
  );
}

function LeaveMessage({ profile }) {
  const [state, setState] = useState("closed");
  const [form, setForm] = useState({ name: "", email: "", body: "" });
  const [error, setError] = useState("");
  if (state === "sent") return <p className="sent">Thanks! {profile.first_name} will get back to you soon.</p>;
  if (state === "closed") return <button type="button" className="leave" onClick={() => setState("open")}>Leave {profile.first_name} a message</button>;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <form className="leave-form" onSubmit={async (e) => {
      e.preventDefault(); setError("");
      try { await api.post("/api/message", { ...form, session }); setState("sent"); } catch (err) { setError(err.message); }
    }}>
      <input placeholder="Your name" value={form.name} onChange={set("name")} required maxLength={100} aria-label="Your name" />
      <input placeholder="Your email" type="email" value={form.email} onChange={set("email")} required maxLength={200} aria-label="Your email" />
      <textarea placeholder={`Your question or message for ${profile.first_name}`} value={form.body} onChange={set("body")} required rows={3} maxLength={4000} aria-label="Your message" />
      {error && <p className="error">{error}</p>}
      <button type="submit">Send to {profile.first_name}</button>
    </form>
  );
}
