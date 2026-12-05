// Turns Siu's small Markdown (bold, links, lists, [1] sources) into safe HTML. Shared by the app and the portfolio.
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function inline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|#[\w-]+)\)/g, (_, t, u) => `<a href="${u}"${u.startsWith("#") ? "" : ' target="_blank" rel="noopener"'}>${t}</a>`)
    .replace(/\s?\[(\d{1,2})\]/g, (_, n) => `<button type="button" class="cite" data-cite="${n}" aria-label="Source ${n}">${n}</button>`);
}
export function renderMarkdown(md) {
  const out = [];
  let list = null;
  for (const line of String(md || "").split("\n")) {
    const li = /^\s*[-•]\s+(.*)$/.exec(line);
    if (li) { (list ||= []).push(`<li>${inline(li[1])}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}
