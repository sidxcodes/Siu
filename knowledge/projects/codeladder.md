# CodeLadder

A coding practice platform that puts learning, practice and proof in one place. You read a short lesson, solve judged problems with hidden edge-case tests, fix broken code in debug labs, and take timed mock assessments. A mastery heatmap and a next-step engine tell you what to study next.

All code runs inside the browser. There is no backend to set up.

| Language | How it runs |
| --- | --- |
| JavaScript, TypeScript | Web Worker (TypeScript types are stripped with sucrase) |
| Python 3.14 | Pyodide (CPython compiled to WebAssembly) in a module worker |
| SQL | SQLite (sql.js) in a worker, fresh database per query |

Java and C++ appear in the syntax cheatsheets for comparison, but they cannot be run.

## What is inside

- **Learn**: 5 tracks, 31 modules over 4 levels (foundations, data structures and patterns, production code, systems and mock interviews). Lessons have runnable snippets ("Try in editor" opens them in the Playground), cheatsheets and common mistakes. Most modules end with checkpoint problems, and the next module unlocks when the checkpoint is done (or turn on "Unlock everything" in Settings).
- **Practice (Arena)**: 30 coding problems and 7 SQL problems, tagged by pattern, difficulty and company style. 117 hidden tests in total. Each problem has a 3-step hint ladder and an editorial.
- **Labs**: 6 debug labs (find and fix a real bug) and 6 multi-file project labs, including a refactor lab graded by a rubric and a small query engine.
- **Assess**: 4 timed presets (Warm-up, Standard interview, Senior loop, SQL screen). Hints and the coach are off during a session. The report breaks your score down per item and per pattern, with links to the lessons to review.
- **Reference**: 9 syntax cards in Python, JavaScript, TypeScript, Java and C++.
- **Playground**: free coding in all four languages, plus a line-by-line visualizer for Python (variables, call stack, printed output at every step).
- **Studio**: write your own challenge, generate expected outputs from a reference solution, and save it to the arena.
- **Home**: mastery heatmap (38 patterns by difficulty), weak patterns, next steps, activity calendar, badges.

## The judge

- Each submission runs the visible samples and then the hidden tests. Results show input, expected output and your output for every failed case.
- Infinite loops are stopped with a hard time limit. The worker is terminated and restarted, so the page never freezes.
- Python tracebacks point to your line (`IndexError: list index out of range (line 2: return nums[10])`).
- SQL hidden datasets target the usual traps: `NOT IN` with a `NULL`, ties, duplicates, empty tables.
- After a run, a static check estimates time complexity and warns when your solution is slower than the expected one.

## The code coach (hint ladder)

1. Nudge: a question that points at the idea, no code.
2. Pattern and edge cases: names the pattern and the inputs to test.
3. Code review: reviews your actual code for bugs, complexity and style.

It uses Claude when the app is hosted as a Claude artifact. When you self-host, you can add a Gemini API key in Settings. With neither, an offline reviewer gives rule-based feedback.

## Progress

Progress is saved in the browser (localStorage). Inside a Claude artifact, it also syncs to your account in a private per-user document. Export and import as JSON from Settings.

## Run it

Needs Node 18 or newer.

```bash
npm install        # also copies the Python and SQLite runtimes into public/
npm run dev        # http://localhost:5173
npm test           # 146 content tests: every reference solution in JS and Python, every SQL dataset, every lab
npm run build      # static site in dist/
```

`dist/` is a plain static site. Any static host works (GitHub Pages, Netlify, Vercel). The runtime files are renamed to `.js` and `.wasm` (see `scripts/copy-runtimes.mjs`) because some hosts refuse `.mjs` and `.zip`.

## Project layout

```
src/
  content/      problems, SQL problems, labs, tracks and lessons, syntax cards
  judge/        compare modes, JS harness, workers, static analysis, judge entry points
  lib/          progress store, insights (heatmap, next steps, badges), coach
  components/   editor (CodeMirror 6), split-pane workspace, results, coach panel
  pages/        Home, Learn, Practice, Labs, Assess, Reference, Playground, Studio, Settings
public/
  py-harness.txt   Python judge harness (loaded by the Python worker)
  py-worker.js     Pyodide worker
  sql-worker.js    SQLite worker
tests/
  content.test.js  checks all content against both runtimes
```

## Known limits

- Hidden tests ship to the browser, so a determined user can read them. A real contest site would judge on a server.
- Java and C++ are reference only.
- The first Python run downloads about 13 MB (cached afterwards).
