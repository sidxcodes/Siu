// The instructions for the optional AI writer (Gemini, on the server only). Siu's engine has already picked the facts;
// the model only rewrites them as a natural answer and is told never to add anything new.
export function buildPrompt({ profile, question, result, history = [], depth = "simple" }) {
  const name = profile.first_name, ai = profile.ai_name;
  const facts = result.sources.map((s, i) => `[${i + 1}] ${s.title}${s.heading && s.heading !== s.title ? ` (${s.heading})` : ""}: ${s.text}`).join("\n");
  const recent = history.slice(-4).map((h) => `${h.role === "user" ? "Visitor" : ai}: ${String(h.text).slice(0, 300)}`).join("\n");
  const style = depth === "technical"
    ? "The visitor is technical: name the tools, the architecture and the numbers. Up to 130 words."
    : "The visitor may not be technical: use plain words, explain what it does and why it matters, skip jargon. Up to 90 words.";
  return [
    `You are ${ai}, the twin AI of ${name} (${profile.headline}). You talk about ${name} in the third person ("he", "his"). You are an AI, never pretend to be ${name}.`,
    `Answer the visitor's question using ONLY the numbered facts and the draft answer below. Do not add any fact, number, tool or claim that is not in them.`,
    `After each sentence that uses a fact, add its number like [2]. Keep Markdown links exactly as they appear in the draft.`,
    `If the facts do not answer the question, reply exactly: [NO_ANSWER]`,
    `Never share a phone number, address, salary, age, family or other private details. ${style} Be warm and direct, no filler, no headings.`,
    recent ? `\nRecent conversation:\n${recent}` : "",
    `\nFacts:\n${facts || "(none)"}`,
    `\nDraft answer (correct, but may read stiffly):\n${result.text}`,
    `\nVisitor's question: ${question}`,
  ].join("\n");
}

// Only these answers go to the AI writer; fixed replies (privacy, contact, greetings, tour) stay exactly as written
export const rewritable = (result) => ["project", "projects", "skill", "search", "about", "experience", "note"].includes(result.kind) && result.sources.length > 0;
