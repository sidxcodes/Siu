import { useEffect, useState } from "react";
import { api } from "./api.js";
import { Avatar } from "./Avatar.jsx";
import { Chat } from "./Chat.jsx";
import { Fit } from "./Fit.jsx";
import { Admin } from "./Admin.jsx";

// A tiny router: three pages, no library needed
const usePath = () => {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => { const on = () => setPath(location.pathname); addEventListener("popstate", on); return () => removeEventListener("popstate", on); }, []);
  return [path, (p) => { history.pushState(null, "", p); setPath(p); scrollTo(0, 0); }];
};

export function App() {
  const [path, go] = usePath();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/api/profile").then(setData).catch((e) => setError(e.message)); }, []);
  const link = (to, label) => <a href={to} className={path === to ? "on" : ""} onClick={(e) => { e.preventDefault(); go(to); }}>{label}</a>;

  if (path.startsWith("/admin")) return <Admin go={go} />;
  return (
    <div className="page">
      <nav className="top">
        <a href="/" className="brand" onClick={(e) => { e.preventDefault(); go("/"); }}><Avatar size={30} /> Siu</a>
        <div className="nav-links">{link("/", "Chat")}{link("/fit", "Job fit")}<a href="https://github.com/sidxcodes/Siu" target="_blank" rel="noopener">How it works ↗</a></div>
      </nav>
      {error && <p className="error page-error">Siu's server isn't answering: {error}</p>}
      {!data ? !error && <div className="loading"><Avatar thinking size={56} /></div>
        : path === "/fit" ? <Fit data={data} go={go} />
        : <Home data={data} go={go} />}
      <footer className="foot">
        <span>Siu answers from {data?.profile.first_name || "Siddharth"}'s real résumé and project write-ups. It can still make mistakes, so check the sources.</span>
        <span><a href={data?.profile.portfolio || "https://sidxcodes.github.io"}>Portfolio</a> · <a href="/admin" onClick={(e) => { e.preventDefault(); go("/admin"); }}>Owner</a></span>
      </footer>
    </div>
  );
}

function Home({ data, go }) {
  const { profile } = data;
  const [queued, setQueued] = useState(null);
  const ask = (text) => setQueued({ text, n: Date.now() });
  return (
    <main className="home">
      <section className="intro">
        <p className="eyebrow">{profile.name}'s twin AI</p>
        <h1>Ask <em>{profile.ai_name}.</em></h1>
        <p className="lede">Everything you'd ask {profile.first_name} in a first call, answered in seconds, with the source of every fact.</p>
        <ul className="ticks">
          <li>Answers only from his real résumé and project write-ups</li>
          <li>Simple for recruiters, technical for engineers</li>
          <li>Says "I don't know" instead of guessing</li>
        </ul>
        <div className="row">
          <button type="button" className="btn fill" onClick={() => ask("Give me a quick tour of his projects")}>Take the 2-minute tour</button>
          <button type="button" className="btn line" onClick={() => go("/fit")}>Check a job fit</button>
        </div>
        <div className="person">
          <b>{profile.name}</b><span>{profile.headline}</span>
          <span className="open"><i /> {profile.looking_for}</span>
          <span className="person-links"><a href={`mailto:${profile.email}`}>Email</a> · <a href={profile.linkedin} target="_blank" rel="noopener">LinkedIn</a> · <a href={profile.github} target="_blank" rel="noopener">GitHub</a> · <a href={profile.resume_url} target="_blank" rel="noopener">Résumé</a></span>
        </div>
      </section>
      <Chat data={data} queued={queued} />
    </main>
  );
}
