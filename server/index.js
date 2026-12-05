// Starts Siu's server. Settings come from server/.env (see .env.example).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(here, ".env");
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const port = Number(process.env.PORT || 5070);
const { app } = createApp({
  dbFile: process.env.SIU_DB || path.join(here, "siu.db"),
  geminiKey: process.env.GEMINI_API_KEY || "",
  clientDir: path.join(here, "..", "client", "dist"),
});
app.listen(port, () => console.log(`Siu is listening on http://localhost:${port} (${process.env.GEMINI_API_KEY ? "Gemini" : "basic"} mode)`));
