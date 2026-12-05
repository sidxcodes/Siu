import { useEffect, useState } from "react";
import { renderMarkdown } from "../../engine/render.js";
import { api } from "./api.js";
import { Avatar } from "./Avatar.jsx";

const TABS = [["overview", "Overview"], ["inbox", "Inbox"], ["unanswered", "Unanswered"], ["conversations", "Conversations"], ["notes", "Notes"], ["test", "Test Siu"]];

export function Admin({ go }) {
  const [authed, setAuthed] = useState(api.hasToken());
  const [tab, setTab] = useState("overview");
  if (!authed) return <Login onDone={() => setAuthed(true)} go={go} />;
  return (
    <div className="admin">
      <aside>
        <a href="/" className="brand" onClick={(e) => { e.preventDefault(); go("/"); }}><Avatar size={30} /> Siu admin</a>
        <nav>{TABS.map(([k, l]) => <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</nav>
        <button type="button" className="out" onClick={() => { api.setToken(""); setAuthed(false); }}>Log out</button>
      </aside>
      <main>
        {tab === "overview" && <Overview onAuthFail={() => setAuthed(false)} />}
        {tab === "inbox" && <Inbox />}
        {tab === "unanswered" && <Unanswered />}
        {tab === "conversations" && <Conversations />}
        {tab === "notes" && <Notes />}
        {tab === "test" && <TestSiu />}
      </main>
    </div>
  );
}

function Login({ onDone, go }) {
  const [setup, setSetup] = useState(null);
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api.get("/api/admin/status").then((s) => setSetup(s.setup)).catch((e) => setError(e.message)); }, []);
  return (
    <main className="login">
      <form onSubmit={async (e) => {
        e.preventDefault(); setError("");
        try { const { token } = await api.post(setup ? "/api/admin/setup" : "/api/admin/login", { password: pw }); api.setToken(token); onDone(); } catch (err) { setError(err.message); }
      }}>
        <Avatar size={56} />
        <h1>{setup ? "Set your password" : "Welcome back"}</h1>
        <p>{setup ? "This is the first visit, so choose the owner password for Siu's admin panel." : "Log in to see messages, unanswered questions and conversations."}</p>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoComplete={setup ? "new-password" : "current-password"} aria-label="Password" minLength={setup ? 8 : 1} required />
        {error && <p className="error">{error}</p>}
        <button className="btn fill" type="submit">{setup ? "Create and enter" : "Log in"}</button>
        <a href="/" onClick={(e) => { e.preventDefault(); go("/"); }}>← Back to the chat</a>
      </form>
    </main>
  );
}

const useLoad = (path, deps = []) => {
  const [data, setData] = useState(null), [error, setError] = useState("");
  const load = () => api.get(path).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return [data, load, error];
};

function Overview({ onAuthFail }) {
  const [s, , error] = useLoad("/api/admin/overview");
  useEffect(() => { if (/log in/i.test(error)) { api.setToken(""); onAuthFail(); } }, [error]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <p className="error">{error}</p>;
  if (!s) return <p>Loading…</p>;
  const max = Math.max(1, ...s.daily.map((d) => d.n));
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10); return { day: d, n: s.daily.find((x) => x.day === d)?.n || 0 }; });
  return (
    <>
      <h2>Overview</h2>
      <p className="muted">Mode: <b>{s.mode === "gemini" ? "Gemini (natural answers)" : "Basic (answers straight from the facts)"}</b> · Siu knows {s.knows.projects} projects in {s.knows.pieces} pieces.</p>
      <div className="stats">
        {[["Conversations", s.conversations], ["Questions", s.questions], ["Answered", s.answered], ["Unanswered", s.unknown], ["Unread messages", s.unread], ["Your notes", s.notes]].map(([l, n]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}
      </div>
      <h3>Questions, last 14 days</h3>
      <div className="bars">{days.map((d) => <div key={d.day} title={`${d.day}: ${d.n}`}><i style={{ height: `${(d.n / max) * 100}%` }} /><span>{d.day.slice(8)}</span></div>)}</div>
      <h3>Most asked</h3>
      {s.top.length ? <ol className="top-q">{s.top.map((t) => <li key={t.text}>{t.text} <small>×{t.n}</small></li>)}</ol> : <p className="muted">No questions yet.</p>}
    </>
  );
}

function Inbox() {
  const [list, load] = useLoad("/api/admin/messages");
  if (!list) return <p>Loading…</p>;
  return (
    <>
      <h2>Inbox</h2>
      {!list.length && <p className="muted">No messages yet. When someone uses "Leave a message", it lands here.</p>}
      {list.map((m) => (
        <article key={m.id} className={`item${m.read ? "" : " unread"}`}>
          <header><b>{m.name}</b> <a href={`mailto:${m.email}`}>{m.email}</a> <small>{m.created} UTC</small></header>
          <p>{m.body}</p>
          <div className="row">
            <a className="btn line sm" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to Siu")}`}>Reply</a>
            {!m.read && <button className="btn line sm" type="button" onClick={() => api.post(`/api/admin/messages/${m.id}/read`).then(load)}>Mark read</button>}
            <button className="btn ghost sm" type="button" onClick={() => confirm("Delete this message?") && api.del(`/api/admin/messages/${m.id}`).then(load)}>Delete</button>
          </div>
        </article>
      ))}
    </>
  );
}

function Unanswered() {
  const [list, load] = useLoad("/api/admin/unanswered");
  const [drafts, setDrafts] = useState({});
  if (!list) return <p>Loading…</p>;
  return (
    <>
      <h2>Unanswered questions</h2>
      <p className="muted">Questions Siu said "I don't know" to. Answer once, and Siu knows it from then on.</p>
      {!list.length && <p className="muted">Nothing waiting. 🎉</p>}
      {list.map((u) => (
        <article key={u.id} className="item">
          <header><b>{u.question}</b> <small>asked {u.times}× · last {u.last} UTC</small></header>
          <textarea rows={3} value={drafts[u.id] || ""} onChange={(e) => setDrafts({ ...drafts, [u.id]: e.target.value })} placeholder="Your answer, written about yourself in the third person (he, his)…" aria-label={`Answer to: ${u.question}`} />
          <div className="row">
            <button className="btn fill sm" type="button" disabled={!drafts[u.id]?.trim()} onClick={() => api.post(`/api/admin/unanswered/${u.id}/answer`, { answer: drafts[u.id] }).then(load)}>Teach Siu</button>
            <button className="btn ghost sm" type="button" onClick={() => api.post(`/api/admin/unanswered/${u.id}/dismiss`).then(load)}>Dismiss</button>
          </div>
        </article>
      ))}
    </>
  );
}

function Conversations() {
  const [list] = useLoad("/api/admin/conversations");
  const [open, setOpen] = useState(null);
  const [turns, setTurns] = useState([]);
  useEffect(() => { if (open) api.get(`/api/admin/conversations/${open}`).then(setTurns); }, [open]);
  if (!list) return <p>Loading…</p>;
  return (
    <>
      <h2>Conversations</h2>
      {!list.length && <p className="muted">No conversations yet.</p>}
      <div className="convs">
        <ul>{list.map((c) => <li key={c.id}><button type="button" className={open === c.id ? "on" : ""} onClick={() => setOpen(c.id)}><b>{c.first || "(empty)"}</b><small>{c.turns / 2} questions · {c.last} UTC</small></button></li>)}</ul>
        <div className="transcript">{open ? turns.map((t, i) => <div key={i} className={`msg ${t.role === "user" ? "you" : "siu"}${t.unknown ? " unknown" : ""}`}>{t.role === "user" ? t.text : <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(t.text) }} />}</div>) : <p className="muted">Pick a conversation.</p>}</div>
      </div>
    </>
  );
}

function Notes() {
  const [list, load] = useLoad("/api/admin/notes");
  const [q, setQ] = useState(""), [a, setA] = useState(""), [error, setError] = useState("");
  if (!list) return <p>Loading…</p>;
  return (
    <>
      <h2>Your notes</h2>
      <p className="muted">Extra facts Siu can use. Add a question a recruiter might ask and your answer.</p>
      <form className="item" onSubmit={async (e) => { e.preventDefault(); setError(""); try { await api.post("/api/admin/notes", { question: q, answer: a }); setQ(""); setA(""); load(); } catch (err) { setError(err.message); } }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Question, e.g. Can he join immediately?" aria-label="Question" />
        <textarea rows={3} value={a} onChange={(e) => setA(e.target.value)} placeholder="Answer, e.g. He can start an internship from January 2027." aria-label="Answer" />
        {error && <p className="error">{error}</p>}
        <button className="btn fill sm" type="submit">Add note</button>
      </form>
      {list.map((n) => (
        <article key={n.id} className="item"><header><b>{n.question}</b></header><p>{n.answer}</p>
          <button className="btn ghost sm" type="button" onClick={() => confirm("Delete this note?") && api.del(`/api/admin/notes/${n.id}`).then(load)}>Delete</button></article>
      ))}
    </>
  );
}

function TestSiu() {
  const [q, setQ] = useState(""), [depth, setDepth] = useState("simple"), [out, setOut] = useState(null);
  return (
    <>
      <h2>Test Siu</h2>
      <p className="muted">Ask a question and see how Siu decided, without it being saved.</p>
      <form className="row" onSubmit={async (e) => { e.preventDefault(); setOut(await api.post("/api/admin/test", { question: q, depth })); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask something…" aria-label="Test question" style={{ flex: 1 }} />
        <select value={depth} onChange={(e) => setDepth(e.target.value)} aria-label="Depth"><option value="simple">Simple</option><option value="technical">Technical</option></select>
        <button className="btn fill sm" type="submit">Ask</button>
      </form>
      {out && (
        <div className="test-out">
          <p><b>Kind:</b> {out.result.kind}{out.result.unknown ? " (unknown)" : ""} · <b>Projects:</b> {out.result.projects.join(", ") || "none"}</p>
          <div className="msg siu"><div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(out.result.text) }} /></div>
          <h3>Sources</h3><ol>{out.result.sources.map((s, i) => <li key={i}><b>{s.title}</b> · {s.heading}: {s.text.slice(0, 160)}…</li>)}</ol>
          <h3>Top search matches</h3>
          <table><thead><tr><th>Piece</th><th>Score</th><th>Coverage</th></tr></thead>
            <tbody>{out.search.map((h, i) => <tr key={i}><td>{h.title} · {h.heading}</td><td>{h.score}</td><td>{Math.round(h.coverage * 100)}%</td></tr>)}</tbody></table>
          <p className="muted">Follow-ups: {out.result.followups.join(" · ")}</p>
        </div>
      )}
    </>
  );
}
