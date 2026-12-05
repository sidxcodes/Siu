# Siu

**Siddharth Bhat's twin AI.** Ask it anything about his projects, skills and studies, and it answers only from his real résumé and project write-ups, with the source of every fact.

[![CI](https://github.com/sidxcodes/Siu/actions/workflows/ci.yml/badge.svg)](https://github.com/sidxcodes/Siu/actions/workflows/ci.yml)

**Try it:** Siu lives on my portfolio at [sidxcodes.github.io/#siu](https://sidxcodes.github.io/#siu), running right in the page with no server.

![Siu answering a question about HypeSift AI, with its source open](docs/screenshots/home.png)

## Why I built it

Recruiters have a few minutes per candidate and ask the same questions every time: what did you build, how, with which tools, what came out of it, are you available? I wanted them to get straight answers at any hour, without a single made-up fact. So Siu never guesses: every sentence points to the fact it came from, and when it doesn't know something, it says so and offers to pass the question on to me.

## What it does

- **Answers from real facts only.** My résumé and the README of every project are split into small pieces and searched. Every answer shows numbered sources you can open.
- **Simple or technical.** One toggle: plain words for recruiters, or the architecture, stack and numbers for engineers.
- **Guided project tour.** "Give me a tour" walks through my best projects one by one, with the screenshot, what it does, the proof and the links.
- **Follow-up suggestions.** After every answer Siu suggests two or three next questions, and each one is checked to be answerable.
- **Honest "I don't know".** Unknown questions get a polite "I don't know yet" and a *leave a message* form. They also land in my admin panel, and once I answer, Siu knows from then on.
- **Private stays private.** Salary, age, family, address, ID numbers and similar questions get a "let's talk directly". The phone number is never shown.
- **Job-fit check.** Paste a job description to see which skills I have (and in which projects), which are close, and which I'd need to learn.
- **Voice.** Ask by speaking and hear the answers, in browsers that support it.
- **Admin panel.** Overview with stats, inbox, unanswered questions, full conversations, my own notes, and a "Test Siu" box that shows how each answer was chosen.
- **Two ways to run.** A full app (server and website), or just the engine inside a web page with no server at all, which is how it runs on my portfolio.

| Technical answer | Guided tour |
|---|---|
| ![Technical answer about Tokenomy](docs/screenshots/technical.png) | ![The guided project tour](docs/screenshots/tour.png) |

| "I don't know" and leave a message | Job-fit check |
|---|---|
| ![An honest unknown answer with the message form](docs/screenshots/unknown.png) | ![Job-fit result](docs/screenshots/job-fit.png) |

| Admin overview | Unanswered questions |
|---|---|
| ![Admin overview](docs/screenshots/admin-overview.png) | ![Unanswered questions](docs/screenshots/admin-unanswered.png) |

| Test Siu | Phone |
|---|---|
| ![Test Siu shows the search scores](docs/screenshots/admin-test.png) | <img src="docs/screenshots/mobile.png" width="260" alt="Siu on a phone"> |

The visitor questions and the recruiter message in these screenshots are made up for the demo.

## How it works

```
Question
   │
   ├─► Fixed replies: greetings, who Siu is, privacy, contact, prompt tricks
   │
   ├─► What is it about?  a project · a skill or topic · education · internship
   │                      · hobbies · availability · the tour · "tell me more"
   │
   ├─► Otherwise: BM25 search over the résumé, every README and my notes
   │       └─► below the confidence bar ─► "I don't know" + leave a message
   │
   ▼
Answer built from the matching facts, with [1] [2] sources and follow-ups
   │
   └─► (optional) Gemini rewrites the draft in natural words, using ONLY those facts
```

- **The engine** (`engine/`) is plain JavaScript with no dependencies, so the same code runs in Node and in the browser. It has a BM25 search index with synonyms and stemming that I wrote from scratch, intent rules, a skills catalogue with aliases and "close relatives" for the job-fit check, a third-person rewriter for the READMEs ("I built" → "he built"), and a safe Markdown renderer.
- **The knowledge** lives in `knowledge/`: `profile.json`, `resume.md`, `projects.json` and the project READMEs. `npm run knowledge` packs it into `engine/data.js`.
- **The server** (`server/`) is Express with Node's built-in SQLite. It streams answers as server-sent events, rate-limits visitors, stores conversations, messages, unanswered questions and my notes, and protects the admin panel with a scrypt-hashed password and signed tokens.
- **The website** (`client/`) is React and Vite, in the same look as my portfolio.

## Tech stack

| Part | Tools |
|---|---|
| Engine | JavaScript (ES modules), BM25 search written from scratch |
| Server | Node.js 22+, Express 5, `node:sqlite`, server-sent events |
| AI (optional) | Google Gemini, with a fallback to basic mode when it fails or has no key |
| Website | React 18, Vite, Web Speech API |
| Tests | `node:test`: 23 tests covering privacy, intents, every project, follow-ups, job fit, the API, admin auth, the Gemini fallback and rate limits |
| CI | GitHub Actions |

## Run it

You need **Node.js 22.13 or newer**.

```bash
git clone https://github.com/sidxcodes/Siu.git
cd Siu
npm install
npm run build      # builds the website
npm start          # http://localhost:5070
```

The admin panel is at http://localhost:5070/admin. The first visit asks you to set the owner password.

For development with hot reload: `npm run dev` (website on http://localhost:5177).

### Optional: natural answers with Gemini

Copy `server/.env.example` to `server/.env` and add a free key from [Google AI Studio](https://aistudio.google.com/apikey). Siu then asks Gemini to rewrite each draft answer using only the facts it picked. Without a key, everything still works in basic mode.

### Use it on a website with no server

The `engine/` folder runs in any browser:

```js
import { makeSiu, renderMarkdown } from "./engine/index.js";
const siu = makeSiu();
const answer = siu.ask("What is Tokenomy?", { depth: "simple" });
element.innerHTML = renderMarkdown(answer.text);
```

## Make it about you

Edit the files in `knowledge/` (your profile, résumé, projects and READMEs), run `npm run knowledge`, and restart. The twin's name comes from `ai_name` in `profile.json`.

## Tests

```bash
npm test
```

## License

MIT, see [LICENSE](LICENSE).
