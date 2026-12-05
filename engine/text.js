// Text helpers: cleaning Markdown, splitting it into pieces, and turning words into search terms.
// Pure JavaScript with no imports, so it runs the same in Node and in the browser.

const STOP = new Set(("a an the and or but if then so of to in on at by for with from into about as is are was were be been being am do does did done " +
  "have has had having it its this that these those there here what which who whom whose when where why how can could should would will shall may might must " +
  "i me my we our you your he him his she her they them their siddharth sid siu bhat tell show give please know want let us some any all more most much many " +
  "very just also than too up out over again only own same such no not yes ok okay like get got make made use used using one two thing things").split(" "));

// Words that mean the same thing to a visitor
const SYNONYMS = {
  cv: ["resume"], resume: ["cv"], gpa: ["cgpa"], cgpa: ["gpa"], ml: ["machine", "learning"], js: ["javascript"], ts: ["typescript"],
  db: ["database"], frontend: ["front", "end"], backend: ["back", "end"], realtime: ["real", "time"], k8s: ["kubernetes"],
  llm: ["language", "model"], llms: ["language", "model"], cv2: ["opencv"], ui: ["interface"], ux: ["design"], api: ["endpoint"],
  intern: ["internship"], internship: ["intern"], college: ["university"], university: ["college"], degree: ["study"],
  hobby: ["interest"], hobbies: ["interest"], game: ["games"], games: ["game"], test: ["tests", "testing"], tests: ["test"],
};

export const normalize = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/c\+\+/g, "cplusplus").replace(/node\.js/g, "nodejs").replace(/next\.js/g, "nextjs").replace(/three\.js/g, "threejs")
  .replace(/socket\.io/g, "socketio").replace(/[^a-z0-9]+/g, " ").trim();

export function stem(w) {
  if (w.length <= 4) return w;
  if (w.endsWith("ies") || w.endsWith("ied")) return w.slice(0, -3) + "y";
  if (w.endsWith("ing") && w.length > 6) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 5) return w.slice(0, -2);
  if (w.endsWith("es") && /(sh|ch|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

export const words = (s) => normalize(s).split(" ").filter(Boolean);
export function terms(s, { expand = false } = {}) {
  const out = [];
  for (const w of words(s)) {
    if (STOP.has(w) || w.length < 2) continue;
    out.push(stem(w));
    if (expand && SYNONYMS[w]) for (const x of SYNONYMS[w]) out.push(stem(x));
  }
  return out;
}

// Markdown to plain text that reads well: no code, images, badges or link syntax
export function cleanMarkdown(md) {
  return String(md || "").replace(/\r\n/g, "\n")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<img[^>]*>/gi, "").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\s*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|\s)\*([^*\n]+)\*/g, "$1$2").replace(/__([^_]+)__/g, "$1")
    .replace(/^\s*\|?\s*:?-{3,}.*$/gm, "")
    .replace(/^\s*\|(.+)\|\s*$/gm, (_, row) => row.split("|").map((c) => c.trim()).filter(Boolean).join(": ") + ".")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+(.+?)\s*$/gm, (_, t) => (/[.!?:;]$/.test(t) ? t : `${t}.`))
    .replace(/[ \t]+/g, " ");
}

export function sentences(text) {
  return String(text).replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/).map((s) => s.trim()).filter((s) => s.length > 2);
}

// Split a document into small pieces under its headings. Install and run instructions are left out: visitors don't ask about them.
const SKIP_HEADINGS = /^(install|installation|setup|set up|getting started|run|running|run it|usage|build|building|development|licen[cs]e|contributing|requirements|prerequisites|commands|scripts|folder|project structure|file structure|structure|environment|deploy)/i;
export function chunkMarkdown(md, title, max = 650) {
  const out = [];
  let heading = title, skip = false, buf = [];
  const flush = () => {
    const text = cleanMarkdown(buf.join("\n")).split(/\n\s*\n/).map((p) => p.replace(/\n/g, " ").trim()).filter((p) => p.length > 30);
    buf = [];
    if (skip) return;
    let cur = "";
    for (const p of text) {
      if ((cur + " " + p).length > max && cur) { out.push({ heading, text: cur.trim() }); cur = ""; }
      cur += " " + p;
    }
    if (cur.trim()) out.push({ heading, text: cur.trim() });
  };
  for (const line of String(md || "").replace(/\r\n/g, "\n").split("\n")) {
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) { flush(); heading = h[1].length === 1 ? title : cleanMarkdown(h[2]).trim(); skip = SKIP_HEADINGS.test(heading); continue; }
    buf.push(line);
  }
  flush();
  return out;
}

export const redact = (s) => String(s).replace(/(\+?\d[\d\s-]{8,}\d)/g, "[number hidden]");

// Project READMEs are written as "I". Siu retells them about Siddharth: "I built" -> "he built"
export function thirdPerson(text, name = "Siddharth") {
  let first = true;
  return String(text)
    .replace(/\b(I(?:'|’)m|I am)\b/g, "he is").replace(/\b(I(?:'|’)ve|I have)\b/g, "he has").replace(/\bI(?:'|’)d\b/g, "he would")
    .replace(/\bI(?:'|’)ll\b/g, "he will").replace(/\bI\b/g, () => (first ? ((first = false), name) : "he"))
    .replace(/\bmyself\b/g, "himself").replace(/\bmy\b/g, "his").replace(/\bMy\b/g, "His").replace(/\bme\b/g, "him")
    .replace(/(^|[.!?]\s+)he\b/g, (_, a) => `${a}He`);
}

export const firstSentences = (s, n) => sentences(s).slice(0, n).join(" ");
