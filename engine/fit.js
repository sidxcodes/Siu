// Job-fit check: paste a job description, see which skills Siddharth has, which are close, and which are new to him.
import { extractSkills, projectSkills, relatedTo } from "./skills.js";
import { normalize } from "./text.js";

// Everything Siddharth has shown: his skill list, his résumé and every project
export function ownedSkills(profile, projects, resume = "") {
  const have = new Map(); // skill -> projects that show it
  const note = (s, slug) => { if (!have.has(s)) have.set(s, []); if (slug && !have.get(s).includes(slug)) have.get(s).push(slug); };
  for (const s of extractSkills(`${Object.values(profile.skills || {}).flat().join(" , ")} ${resume}`)) note(s);
  for (const p of projects) for (const s of projectSkills(p)) note(s, p.slug);
  if (["pytest", "Playwright", "Vitest"].some((s) => have.has(s))) note("Automated testing");
  for (const p of projects) if (/\btests?\b/i.test(p.wins.join(" "))) note("Automated testing", p.slug);
  if (have.has("scikit-learn") || have.has("YOLO")) note("Machine learning");
  if (have.has("Kotlin") || have.has("Flutter")) note("Android");
  if (have.has("Swift")) note("iOS");
  return have;
}

export function jobFit(jd, { profile, projects, resume }) {
  const text = String(jd || "").slice(0, 12000);
  const wanted = extractSkills(text);
  const have = ownedSkills(profile, projects, resume);
  const name = (slug) => projects.find((p) => p.slug === slug)?.name || slug;
  const matched = [], partial = [], missing = [];
  for (const s of wanted) {
    if (have.has(s)) matched.push({ skill: s, projects: have.get(s).slice(0, 3).map(name) });
    else {
      const near = relatedTo(s).filter((r) => have.has(r));
      if (near.length) partial.push({ skill: s, near });
      else missing.push({ skill: s });
    }
  }
  const total = matched.length + partial.length + missing.length;
  const score = total ? Math.round(((matched.length + 0.5 * partial.length) / total) * 100) : 0;

  // The projects that cover the most of what the job asks for
  const ranked = projects.map((p) => {
    const ps = projectSkills(p);
    return { p, hits: wanted.filter((s) => ps.has(s) || (have.get(s) || []).includes(p.slug)) };
  }).filter((x) => x.hits.length).sort((a, b) => b.hits.length - a.hits.length).slice(0, 3)
    .map(({ p, hits }) => ({ slug: p.slug, name: p.name, tagline: p.tagline, skills: hits, repo: p.repo, live: p.live || p.play }));

  const n = normalize(text);
  const notes = [];
  if (/\b(\d+)\s*(\+|plus)?\s*years?\b/.test(n) && !/\b0\s*(to|-)\s*\d\s*years?\b/.test(n)) notes.push("The role asks for years of experience. Siddharth is an MCA student (graduating 2027) with a three-month AI/ML internship, and he makes up for it with 15 shipped projects, most with tests and CI.");
  if (/\b(intern|internship|fresher|graduate|entry level|junior|trainee)\b/.test(n)) notes.push("This is an entry-level or internship role, which is exactly what Siddharth is looking for.");

  const verdict = !total ? "I couldn't find any skills in that text. Paste the full job description, including the requirements."
    : score >= 75 ? "A strong match." : score >= 50 ? "A good match, with a few things to pick up." : score >= 30 ? "A partial match." : "Not a close match for his current skills.";
  return { score, total, verdict, matched, partial, missing, projects: ranked, notes };
}
