// A catalogue of skills, the other names people use for them, and close relatives (for "partly matches" in the job-fit check).
import { normalize } from "./text.js";

// [name, category, other names..., ] relatives come from RELATED below
const LIST = [
  ["Python", "Languages", "py"], ["TypeScript", "Languages", "ts"], ["JavaScript", "Languages", "js", "es6", "ecmascript"],
  ["Kotlin", "Languages"], ["Dart", "Languages"], ["Swift", "Languages"], ["SQL", "Languages"], ["C++", "Languages", "cpp", "cplusplus"],
  ["Java", "Languages"], ["Go", "Languages", "golang", "go lang"], ["Rust", "Languages"], ["C#", "Languages", "csharp", ".net", "dotnet"], ["PHP", "Languages"],
  ["HTML", "Front end", "html5"], ["CSS", "Front end", "css3", "sass", "scss"], ["React", "Front end", "reactjs", "react.js"],
  ["Next.js", "Front end", "nextjs", "next js"], ["Angular", "Front end", "angular 19", "angularjs"], ["Vue", "Front end", "vuejs", "vue.js"],
  ["Svelte", "Front end"], ["Tailwind", "Front end", "tailwind css", "tailwindcss"], ["Flutter", "Mobile"], ["Jetpack Compose", "Mobile"],
  ["Android", "Mobile"], ["iOS", "Mobile"], ["React Native", "Mobile"], ["three.js", "Front end", "threejs", "webgl"],
  ["Node.js", "Back end", "node", "nodejs"], ["Express", "Back end", "express 5", "expressjs", "express.js"], ["FastAPI", "Back end", "fast api"],
  ["Flask", "Back end"], ["Django", "Back end"], ["Spring", "Back end", "spring boot", "springboot"], ["REST APIs", "Back end", "rest api", "rest apis", "restful", "api design"],
  ["GraphQL", "Back end"], ["Socket.IO", "Back end", "socketio", "websocket", "websockets"], ["JWT", "Back end", "auth", "authentication", "rbac", "oauth"],
  ["MongoDB", "Data", "mongo", "mongoose"], ["MySQL", "Data"], ["PostgreSQL", "Data", "postgres"], ["SQLite", "Data"], ["Redis", "Data"], ["IndexedDB", "Data"],
  ["scikit-learn", "AI", "sklearn", "scikit learn"], ["pandas", "AI"], ["NumPy", "AI", "numpy"], ["OpenCV", "AI", "computer vision", "cv2"], ["YOLO", "AI", "yolo11", "yolov8", "object detection"],
  ["Whisper", "AI", "faster-whisper", "speech to text", "speech-to-text"], ["LLMs", "AI", "llm", "large language models", "generative ai", "genai", "gemini", "openai", "claude api", "rag", "prompt engineering"],
  ["Ollama", "AI"], ["Machine learning", "AI", "ml"], ["Deep learning", "AI", "pytorch", "tensorflow", "keras", "neural networks"],
  ["Git", "Tools", "github", "version control"], ["GitHub Actions", "Tools", "ci", "ci/cd", "cicd", "continuous integration"], ["Docker", "Tools", "containers"],
  ["Kubernetes", "Tools", "k8s"], ["AWS", "Tools", "amazon web services"], ["Azure", "Tools"], ["GCP", "Tools", "google cloud"], ["Linux", "Tools", "ubuntu", "bash", "shell"],
  ["pytest", "Testing"], ["Playwright", "Testing"], ["Vitest", "Testing", "jest"], ["Automated testing", "Testing", "unit testing", "unit tests", "test automation", "automated tests", "tdd"], ["FFmpeg", "Tools", "ffmpeg"],
  ["Figma", "Design"], ["Accessibility", "Front end", "wcag", "a11y"], ["PWA", "Front end", "progressive web app", "service worker"], ["Web Workers", "Front end", "web worker", "webworkers"], ["WebAssembly", "Front end", "wasm", "pyodide"], ["CodeMirror", "Front end", "codemirror 6", "code editor"], ["Event sourcing", "Back end", "event-sourcing", "event sourced", "append-only log"], ["Webhooks", "Back end", "webhook", "standard webhooks", "hmac"], ["Leaflet", "Front end", "leaflet.js", "leafletjs", "openstreetmap"],
];
export const SKILLS = LIST.map(([name, cat, ...aliases]) => ({ name, cat, keys: [name, ...aliases].map(normalize).filter((k) => k.length > 1 && k !== "go") }));
const BY_NAME = new Map(SKILLS.map((s) => [s.name, s]));

// Not the same skill, but close enough to learn quickly
const RELATED = {
  Vue: ["React", "Angular"], Svelte: ["React"], "React Native": ["React", "Flutter"], Django: ["Flask", "FastAPI"], Spring: ["Express", "FastAPI"],
  PostgreSQL: ["MySQL", "SQLite"], Redis: ["SQLite"], GraphQL: ["REST APIs"], Java: ["Kotlin"], "C#": ["Kotlin", "TypeScript"], Go: ["Python"],
  Kubernetes: ["Docker"], "Deep learning": ["scikit-learn", "YOLO"], Tailwind: ["CSS"],
  iOS: ["Swift", "Flutter"], Android: ["Kotlin", "Flutter"], NumPy: ["pandas"], Rust: ["C++"], PHP: ["JavaScript"], Figma: ["CSS"],
};
export const relatedTo = (name) => RELATED[name] || [];

// Find skills named in any text: a job description, a question, a project's tech list
export function extractSkills(text) {
  const t = ` ${normalize(text)} `, found = [];
  for (const s of SKILLS) if (s.keys.some((k) => k && t.includes(` ${k} `))) found.push(s.name);
  return found;
}
export const skillByName = (n) => BY_NAME.get(n);

// The skills a project shows, from its tech list and its own description
export function projectSkills(p) {
  return new Set(extractSkills(`${p.tech.join(" , ")} ${p.built || ""} ${p.tagline || ""}`));
}

// Topics visitors ask about that are not one tool: "which project shows real-time work?"
export const TOPICS = [
  { name: "real-time work", keys: ["real time", "realtime", "live update", "live updates", "websocket", "websockets", "socket"], projects: ["taskflow", "pulse", "crowdmate", "hypesift"] },
  { name: "AI and LLMs", keys: ["ai", "llm", "llms", "generative", "genai", "language model", "language models", "gpt", "rag"], projects: ["hypesift", "tokenomy", "termguard", "humanize-ai", "paroh"] },
  { name: "machine learning", keys: ["machine learning", "ml", "model training", "data science", "predict", "prediction"], projects: ["jobshield", "qualify-milk", "potspot", "tokenomy", "blackbox"] },
  { name: "computer vision", keys: ["computer vision", "vision", "image", "images", "object detection", "video"], projects: ["potspot", "hypesift"] },
  { name: "mobile apps", keys: ["mobile", "android", "ios", "iphone", "phone app", "phone apps", "app store"], projects: ["beam-share", "habit-tracker", "crowdmate"] },
  { name: "games and 3D", keys: ["game", "games", "gaming", "3d", "graphics", "webgl"], projects: ["rustbound", "pixelstore"] },
  { name: "testing and quality", keys: ["testing", "tests", "test", "quality", "ci", "automated tests", "tdd"], projects: ["codeladder", "hypesift", "cronforge", "webhookos", "crowdmate", "tokenomy", "rustbound", "termguard", "blackbox"] },
  { name: "security and privacy", keys: ["security", "secure", "privacy", "private", "encryption", "auth", "authentication", "rbac"], projects: ["beam-share", "webhookos", "termguard", "taskflow", "paroh"] },
  { name: "maps and location", keys: ["map", "maps", "location", "locations", "gps", "geolocation", "geospatial", "nearby"], projects: ["pulse", "potspot"] },
  { name: "distributed systems and reliability", keys: ["distributed systems", "distributed system", "reliability", "fault tolerance", "retries", "retry", "idempotency", "idempotent", "saga", "sagas", "workflow engine", "durable workflows", "event sourcing", "webhook", "webhooks", "message queue", "dead letter queue", "dlq", "circuit breaker", "system design"], projects: ["webhookos", "cronforge", "tokenomy", "blackbox"] },
  { name: "developer tools and coding practice", keys: ["developer tools", "dev tools", "coding practice", "online judge", "leetcode", "hackerrank", "code editor", "compiler", "interview prep", "edtech"], projects: ["codeladder", "blackbox"] },
  { name: "fraud and scam detection", keys: ["fraud", "fraud detection", "scam", "scams", "fake job", "fake jobs", "spam", "trust and safety"], projects: ["jobshield", "termguard"] },
  { name: "offline-first apps", keys: ["offline", "no internet", "offline first"], projects: ["beam-share", "crowdmate"] },
  { name: "full-stack web apps", keys: ["full stack", "fullstack", "web app", "web apps", "mern", "e commerce", "ecommerce"], projects: ["taskflow", "pulse", "codeladder", "pixelstore", "humanize-ai", "crowdmate"] },
  { name: "backend and APIs", keys: ["backend", "back end", "api", "apis", "server", "rest"], projects: ["taskflow", "webhookos", "cronforge", "jobshield", "tokenomy", "blackbox", "termguard"] },
  { name: "DevOps and incident tooling", keys: ["devops", "sre", "incident", "incidents", "outage", "outages", "monitoring", "logs"], projects: ["blackbox", "tokenomy"] },
  { name: "team work", keys: ["team", "teamwork", "collaboration", "hackathon"], projects: ["paroh", "habit-tracker"] },
];
export function findTopic(question) {
  const q = ` ${normalize(question)} `;
  return TOPICS.find((t) => t.keys.some((k) => q.includes(` ${normalize(k)} `))) || null;
}
