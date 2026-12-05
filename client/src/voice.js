// Voice: ask by speaking, and hear Siu's answers (in browsers that support the Web Speech API)
const Recognition = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const canListen = Boolean(Recognition);
export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export function listen({ onText, onEnd }) {
  if (!Recognition) return null;
  const r = new Recognition();
  r.lang = "en-IN"; r.interimResults = true; r.maxAlternatives = 1;
  r.onresult = (e) => onText([...e.results].map((x) => x[0].transcript).join(" "), e.results[e.results.length - 1].isFinal);
  r.onend = onEnd; r.onerror = onEnd;
  r.start();
  return r;
}

// Read an answer aloud, without the Markdown, links and source numbers
export function speak(markdown) {
  if (!canSpeak) return;
  const text = String(markdown).replace(/\[(\d+)\]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "").replace(/^- /gm, "").replace(/https?:\/\/\S+/g, "");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-IN"; u.rate = 1.03;
  speechSynthesis.speak(u);
}
export const stopSpeaking = () => canSpeak && speechSynthesis.cancel();
