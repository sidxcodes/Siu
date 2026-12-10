# CronForge: Durable Workflow & Distributed Saga Orchestrator

A working durable-execution engine in the style of Temporal and AWS Step Functions. Multi-step business workflows that span separate services either run to full completion, even across worker crashes and page reloads, or automatically run their undo actions in reverse until nothing is left half-done.

Built with React, Tailwind CSS and lucide-react. The engine is plain JavaScript with no framework and has 26 unit tests.

## The core idea

Workflow state is **never stored directly**. Two pure functions do all the orchestration:

```js
reduce(definition, events)          // fold the append-only event history into state
decide(definition, state, now)      // the next command, decided only from that state
```

A worker's in-memory state is just a cache. When a worker crashes, another worker (or the same one after restart) calls `reduce()` on the stored history, gets exactly the same state back, and continues calling `decide()`. Steps that already finished are **not** run again, because their `ActivityCompleted` events are already in the history.

The only randomness (retry jitter) is decided once and **written into the event** (`RetryScheduled.retry_at`), so replay never re-rolls it.

## What works

| Area | What it does |
|---|---|
| Event history | Append-only log: `WorkflowStarted`, `CompensationRegistered`, `ActivityScheduled`, `ActivityCompleted`, `ActivityFailed`, `RetryScheduled`, `TimerStarted`, `TimerFired`, `SignalAwaited`, `SignalReceived`, `CompensationTriggered`, `CompensationScheduled`, `CompensationCompleted`, `WorkerLeaseAcquired`, `WorkflowCompleted`, `WorkflowRolledBack`… |
| Crash recovery | Workers hold leases. Crash one: its memory and in-flight tasks vanish. After the lease expires another worker takes over, replays the history and resumes. **Recover** restarts the same worker, which also rebuilds from history. |
| Process restart | The workspace is saved in the browser. Reload mid-workflow: every running workflow is rebuilt from history and finishes. |
| Idempotent activities | Every activity uses key `${execution_id}:${step_name}`. The simulated external systems keep a ledger: if a crash happens after a side effect but before its result was recorded, the re-dispatched activity gets the stored result and no second side effect is made. |
| Retries | Transient errors (503, timeouts) retry with full-jitter exponential backoff, bounded per step. Permanent business errors skip retries and start the rollback. |
| Saga rollback | Each undo is registered **before** its forward step runs. Rollback pops the stack in strict LIFO order. Undo actions are idempotent, and a safe no-op when the forward step never committed. A partial failure (resource created, then error) is still cleaned up. |
| Undo failures | Undo actions retry with backoff. If one keeps failing the workflow becomes `FAILED` (needs repair); "Mark repaired & resume rollback" continues it. |
| Human in the loop | Signal steps suspend without holding a thread (approve or reject from the UI). Signals that arrive early are buffered. A rejection can roll the workflow back. |
| Durable timers | Fire time is stored in history, so a timer survives crashes and reloads. |
| Branching | Optional `when` condition per step, e.g. approval only if `input.amount > 50000`. |
| Versioning | Saving a definition with the same name creates a new version; running executions keep the version they started with. |
| Control plane | Saga canvas (forward + rollback tracks), chaos injection per step, worker rack with crash/recover, event history with **time travel** (state rebuilt from events 1..k), compensation stack, side-effects ledger, trace export. |
| Templates + builder | SaaS Tenant Onboarding, Multi-Service Order Fulfillment, Zero-Downtime Cloud Deployment, plus a step editor with live validation. |
| AI architect | Describe a process in plain English and get steps with matching idempotent undos. Uses Gemini (your key) or Claude (in the Claude-hosted demo); an offline rule engine is always the fallback. |

## Data model

| Table | Fields |
|---|---|
| `workflow_definitions` | id, name, version, steps_json[] (name, kind, action, compensation, timeout_ms, max_retries, duration_ms, signal, when) |
| `workflow_executions` | id (`wf_…`), definition_id, status (PENDING, RUNNING, PAUSED, COMPENSATING, ROLLED_BACK, COMPLETED, FAILED), current_step_index, context_json, worker_id, lease_expires_at |
| `event_history` | seq, execution_id, event_type, step_name, payload_json, timestamp, worker (+ which events were replayed, per recovery) |
| `compensation_stack` | derived from history: step, action, idempotency key, status (REGISTERED, EXECUTED, SKIPPED) |

## Code layout

```
src/engine/orchestrator.js   pure reduce() / decide(): the deterministic core
src/engine/engine.js         workers, leases, failover, task queue, side-effect ledger, event store
src/engine/definitions.js    templates, validation, normalization
src/engine/architect.js      AI architect (Gemini / Claude / rule engine)
src/components/              saga canvas, execution view, history + time travel, builder, architect, settings
tests/engine.test.js         26 tests
```

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # 26 tests
npm run build   # static build in dist/
```

For Gemini: Settings → AI architect → paste your API key (kept only in your browser). In production, call Gemini from a backend.

## A 2-minute demo

1. Start **SaaS Tenant Onboarding** with "Fatal error, full rollback". Watch steps 1–3 run, step 4 fail, and the undo track run 4 → 1. Step 4's undo is a no-op because it never committed.
2. Start it again with "Happy path". While step 3 runs, click **Crash W1 mid-flight**. After the lease runs out, W2 replays the history and carries on. The KPI "Duplicate side effects blocked" goes to 1.
3. Start **Order Fulfillment** (₹64,999 needs approval). It waits. Reject it: payment authorization and stock reservation are undone in reverse.
4. Start **Zero-Downtime Deployment** and reload the page during the bake timer. It resumes and finishes.
5. Open **Event history** and drag the time-travel slider to see the state at any event.

## Tests

`npm test` covers: template validity, completion with a skipped branch, undo registered before every activity, replay equals live state, transient retries with recorded backoff, timeouts, exhausted retries → rollback, strict LIFO rollback with a no-op undo, partial-failure cleanup, flaky undo retries, permanently failing undo → FAILED → resume, operator cancel, crash after a side effect with failover and no duplicate, same-worker recovery, full process restart from stored state, all workers down then recovery, approval, rejection rollback, skipped approval for small orders, buffered early signals, durable timer, pause/resume, pure `decide()`, and the AI architect (rule engine, fallback, saved and run with rollback).

Timers, backoff and latencies run in seconds so you can watch them. The design is the same at production time scales.
