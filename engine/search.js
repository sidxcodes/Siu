// BM25 search over Siu's knowledge pieces, plus spotting which projects a question is about.
import { normalize, terms } from "./text.js";

export class Index {
  constructor(chunks, { k1 = 1.4, b = 0.72 } = {}) {
    this.k1 = k1; this.b = b; this.docs = [];
    this.df = new Map();
    for (const c of chunks) this.add(c);
  }
  add(chunk) {
    // The heading and title count twice: they say what a piece is about
    const toks = terms(`${chunk.title} ${chunk.heading} ${chunk.heading} ${chunk.text}`);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
    this.docs.push({ chunk, tf, len: toks.length });
    this.avg = this.docs.reduce((s, d) => s + d.len, 0) / this.docs.length;
  }
  idf(t) { const n = this.docs.length, df = this.df.get(t) || 0; return Math.log(1 + (n - df + 0.5) / (df + 0.5)); }
  search(query, { k = 5, filter } = {}) {
    const q = [...new Set(terms(query, { expand: true }))];
    if (!q.length) return [];
    const out = [];
    for (const d of this.docs) {
      if (filter && !filter(d.chunk)) continue;
      let s = 0, hit = 0;
      for (const t of q) {
        const f = d.tf.get(t);
        if (!f) continue;
        hit++;
        s += this.idf(t) * (f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + this.b * d.len / this.avg));
      }
      // Pieces that match more of the question's words rank higher than ones that repeat a single word
      if (s > 0) out.push({ chunk: d.chunk, score: s * (0.6 + 0.4 * hit / q.length), coverage: hit / q.length });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, k);
  }
}

// Which projects does the question name? Longest names first, so "hypesift ai" wins over "ai".
export function findProjects(question, projects) {
  const q = ` ${normalize(question)} `;
  const names = projects.flatMap((p) => [p.name, p.slug.replace(/-/g, " "), ...(p.aliases || [])].map((n) => [normalize(n), p.slug]))
    .filter(([n]) => n.length > 2).sort((a, b) => b[0].length - a[0].length);
  const found = [];
  let rest = q;
  for (const [n, slug] of names) {
    if (rest.includes(` ${n} `)) { if (!found.includes(slug)) found.push(slug); rest = rest.replace(` ${n} `, "  "); }
  }
  return found;
}
