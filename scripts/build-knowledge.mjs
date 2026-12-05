// Packs Siu's knowledge (profile, résumé, projects and their READMEs) into engine/data.js,
// which both the server and the browser load. Run it after editing anything in knowledge/: npm run knowledge
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildChunks } from "../engine/twin.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const profile = JSON.parse(read("knowledge/profile.json"));
const projects = JSON.parse(read("knowledge/projects.json"));
const resume = read("knowledge/resume.md");
const readmes = {};
for (const p of projects) {
  const f = p.slug === "siu" ? "README.md" : `knowledge/projects/${p.slug}.md`;
  if (fs.existsSync(path.join(root, f))) readmes[p.slug] = read(f);
}
const chunks = buildChunks({ resume, readmes, projects });
fs.writeFileSync(path.join(root, "engine", "data.js"),
  `// Made by scripts/build-knowledge.mjs from the knowledge/ folder. Don't edit by hand.\n` +
  `export const profile = ${JSON.stringify(profile)};\nexport const projects = ${JSON.stringify(projects)};\nexport const chunks = ${JSON.stringify(chunks)};\n`);
console.log(`Siu knows ${projects.length} projects and ${Object.keys(readmes).length} READMEs, in ${chunks.length} pieces.`);
