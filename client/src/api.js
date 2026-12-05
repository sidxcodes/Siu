// Talking to Siu's server
const json = async (res) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};
const token = () => sessionStorage.getItem("siu-admin") || "";
export const api = {
  get: (path) => fetch(path, { headers: { authorization: `Bearer ${token()}` } }).then(json),
  post: (path, body) => fetch(path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token()}` }, body: JSON.stringify(body || {}) }).then(json),
  del: (path) => fetch(path, { method: "DELETE", headers: { authorization: `Bearer ${token()}` } }).then(json),
  setToken: (t) => (t ? sessionStorage.setItem("siu-admin", t) : sessionStorage.removeItem("siu-admin")),
  hasToken: () => Boolean(token()),
};

// One visitor = one conversation id, kept for this browser tab
export const session = (() => {
  let s = sessionStorage.getItem("siu-session");
  if (!s) { s = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2); sessionStorage.setItem("siu-session", s); }
  return s;
})();

// Reads Siu's streamed answer. Calls onEvent(name, data) for meta, delta, replace and done.
export async function streamChat(body, onEvent, signal) {
  const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, session }), signal });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || "Siu couldn't answer right now."); }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (\w+)/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
      if (ev && data) onEvent(ev, JSON.parse(data));
    }
  }
}
