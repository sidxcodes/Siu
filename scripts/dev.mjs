// Runs Siu's server (restarts on changes) and the website with hot reload, together.
import { spawn } from "node:child_process";
const run = (name, cmd, args) => {
  const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `[${name}] `)));
  return p;
};
const kids = [run("api", "node", ["--watch", "server/index.js"]), run("web", "npx", ["vite", "client"])];
const stop = () => { for (const k of kids) k.kill(); process.exit(); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
