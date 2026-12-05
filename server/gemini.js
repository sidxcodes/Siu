// Optional: Google Gemini rewrites Siu's draft answer in natural words. With no key, Siu answers in basic mode.
const MODELS = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];

export function makeGemini(key, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  if (!key) return null;
  let model = null;
  return {
    async *stream(prompt) {
      const tries = model ? [model] : MODELS;
      let lastError;
      for (const m of tries) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${m}:streamGenerateContent?alt=sse`, {
            method: "POST", signal: ctrl.signal,
            headers: { "content-type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 400 } }),
          });
          if (!res.ok) { lastError = new Error(`Gemini ${m}: HTTP ${res.status}`); if (res.status === 404) continue; throw lastError; }
          model = m;
          const reader = res.body.getReader(), dec = new TextDecoder();
          let buf = "";
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
              if (!line.startsWith("data:")) continue;
              try {
                const j = JSON.parse(line.slice(5));
                const t = j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
                if (t) yield t;
              } catch { /* a partial line; the rest comes in the next piece */ }
            }
          }
          return;
        } catch (e) { lastError = e; if (e.name === "AbortError") throw new Error("Gemini took too long"); throw e; }
        finally { clearTimeout(timer); }
      }
      throw lastError || new Error("No Gemini model available");
    },
  };
}
