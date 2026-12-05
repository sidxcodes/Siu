import { useState } from "react";
import { api } from "./api.js";

const SAMPLE = `Software Developer Intern
We're looking for a developer intern to join our product team.
Requirements: Python, React and TypeScript. Experience with REST APIs, FastAPI or Django, and PostgreSQL.
Nice to have: Docker, AWS, Git and GitHub Actions, and some experience with LLMs.`;

export function Fit({ data }) {
  const { profile } = data;
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function check(e) {
    e.preventDefault(); setError(""); setBusy(true);
    try { setResult(await api.post("/api/fit", { text })); } catch (err) { setError(err.message); setResult(null); } finally { setBusy(false); }
  }
  const r = result;
  return (
    <main className="fit">
      <div className="fit-head">
        <p className="eyebrow">Job-fit check</p>
        <h1>Is {profile.first_name} a <em>fit?</em></h1>
        <p className="lede">Paste a job description. {profile.ai_name} compares it with his real skills and projects, and shows what matches, what's close and what he'd need to learn.</p>
      </div>
      <form onSubmit={check} className="fit-form">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} placeholder="Paste the job description here…" aria-label="Job description" maxLength={12000} />
        <div className="row">
          <button className="btn fill" type="submit" disabled={busy || text.trim().length < 30}>{busy ? "Checking…" : "Check the fit"}</button>
          <button className="btn line" type="button" onClick={() => setText(SAMPLE)}>Try a sample</button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>
      {r && (
        <section className="fit-result" aria-live="polite">
          <div className="score" style={{ "--p": r.score }}><b>{r.score}%</b><span>{r.verdict}</span></div>
          {r.total > 0 && <div className="groups">
            <div><h3>Has it <small>{r.matched.length}</small></h3><ul>{r.matched.map((m) => <li key={m.skill} className="ok"><b>{m.skill}</b>{m.projects.length > 0 && <span> in {m.projects.join(", ")}</span>}</li>)}</ul></div>
            <div><h3>Close <small>{r.partial.length}</small></h3><ul>{r.partial.map((m) => <li key={m.skill} className="near"><b>{m.skill}</b><span> knows {m.near.join(" and ")}</span></li>)}{!r.partial.length && <li className="none">Nothing here</li>}</ul></div>
            <div><h3>To learn <small>{r.missing.length}</small></h3><ul>{r.missing.map((m) => <li key={m.skill} className="gap"><b>{m.skill}</b></li>)}{!r.missing.length && <li className="none">Nothing here</li>}</ul></div>
          </div>}
          {r.notes.map((n) => <p key={n} className="note">{n}</p>)}
          {r.projects.length > 0 && <>
            <h3 className="proof">The projects that prove it</h3>
            <div className="proof-list">{r.projects.map((p) => (
              <article key={p.slug}><h4>{p.name}</h4><p>{p.tagline}</p><small>{p.skills.join(" · ")}</small>
                <div className="links">{p.live && <a href={p.live} target="_blank" rel="noopener">Try it ↗</a>}{p.repo && <a href={p.repo} target="_blank" rel="noopener">Code ↗</a>}</div></article>
            ))}</div>
          </>}
          <p className="note">Want to talk? <a href={`mailto:${profile.email}?subject=${encodeURIComponent("A role that fits you")}`}>Email {profile.first_name}</a>.</p>
        </section>
      )}
    </main>
  );
}
