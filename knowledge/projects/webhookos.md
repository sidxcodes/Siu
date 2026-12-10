# WebhookOS: Multi-Tenant Webhook Gateway & DLQ Control Plane

A working webhook delivery control plane in the style of Svix and Hookdeck. Producers publish events; WebhookOS stores them, blocks duplicates, fans them out to each tenant's subscribed endpoints, signs every request with the Standard Webhooks spec, retries failures with full-jitter backoff, opens a circuit breaker on failing receivers, and moves events that use up their retry budget into a dead-letter queue. In the DLQ, an AI diagnoser explains the failure and writes a JSON patch, and a token-bucket replay sends the fixed events back at a safe rate.

Built with React, Tailwind CSS and lucide-react. The delivery engine is plain JavaScript with no framework, covered by 21 unit tests.

## What works

| Area | What it does |
|---|---|
| Idempotency gate | `Idempotency-Key` is deduplicated per tenant inside a rolling window (default 10 min). A repeat returns the original event and sends nothing. |
| Tenant fan-out | One isolated delivery job per subscribed endpoint. Filters support exact types, `shipment.*` prefixes and `*`. |
| Signing | Real HMAC-SHA256 with Web Crypto. Headers: `webhook-id` (same on every retry), `webhook-timestamp`, `webhook-signature: v1,<base64>`. Matches the official Standard Webhooks test vector. |
| Secret rotation | New `whsec_` secret signs at once; the old one keeps signing (dual signatures) for a grace window, so receivers switch with zero downtime. After the window, a stale receiver fails with 401. |
| Retry rules | 2xx delivered. 410 disables the endpoint. 429 honours `Retry-After`. 5xx and timeouts retry with full jitter: `random(0, min(cap, base × 2ⁿ⁻¹))`. Other 4xx (400, 401, 422…) go straight to the DLQ, since retrying the same payload cannot succeed. |
| Circuit breaker | After N failures in a row the endpoint opens; traffic is held; after the cooldown one half-open probe is sent; success closes it, failure re-opens it. |
| Concurrency & quotas | Worker pool limit plus a per-tenant requests-per-second token bucket. |
| Receivers | Sandbox endpoints that really verify the signature, then answer 200, flaky 503, 500, 429, 400 schema mismatch, 410 or time out. |
| DLQ + AI | Diagnose sends payload + error to Gemini (your key) or Claude (in the Claude-hosted demo); a rule engine is always the fallback and works offline. You get the cause, an editable RFC 6902 JSON patch, a line diff, and a dry run against the receiver before applying. |
| Bulk fix | Apply one patch to every DLQ event with the same endpoint, event type and error. Only events the patch actually applies to are replayed. |
| Controlled replay | Token-bucket rate (1–10/s), live progress, pause, resume, stop, and automatic pause when a replayed event fails again. |
| Inspector | Per delivery: every attempt with request headers, response, latency, outcome and the next retry countdown; original vs patched payload. |
| Verification playground | Load any real attempt, verify it like a receiver would, tamper with one character to see it fail. Includes a Node.js/Express verifier. |
| Persistence | Workspace is saved in the browser (localStorage) and restored on reload; in-flight jobs go back in the queue. |

## Architecture

```
src/engine/            framework-free core (unit tested)
  engine.js            ingest, idempotency, fan-out, scheduler tick, retries, circuit breaker, DLQ, replay
  crypto.js            Standard Webhooks sign / verify, constant-time compare, whsec_ secrets
  util.js              full-jitter backoff, token bucket, ids
  consumer.js          sandbox receivers (verify signature, then chaos mode)
  jsonPatch.js         RFC 6902 add / remove / replace / move / copy / test
  diagnoser.js         Gemini + Claude providers, prompt, JSON validation, rule-based fallback
  selectors.js         KPIs and telemetry series
src/components/        React UI: delivery line, telemetry, stream, producer & chaos,
                       endpoints & secrets, DLQ & AI patcher, inspector, verify, settings
tests/engine.test.js   21 tests
```

The scheduler is a tick loop (every 200 ms) over due deliveries, sorted by `next_attempt_at`. React only reads engine state through `useSyncExternalStore`, so the engine can move to a Node worker unchanged.

| This app | Production equivalent |
|---|---|
| Web Crypto `crypto.subtle` | Node `crypto.createHmac` + `timingSafeEqual` |
| In-process tick scheduler | Redis + BullMQ or AWS SQS workers |
| localStorage workspace | PostgreSQL (transactional outbox) + Redis |
| Sandbox receivers | Real customer endpoints |
| Gemini call from the browser | Gemini call from a backend service, key kept server-side |

Delays are in seconds instead of minutes so you can watch retries happen. The shape of the policy is the same.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 21 tests
npm run build    # static build in dist/
```

To use Gemini: Settings → AI diagnoser → paste a Gemini API key (stored only in your browser). Model defaults to `gemini-2.5-flash` and can be changed.

## Try this demo path

1. **Producer & chaos** → Fire burst. CRM sync rejects events (400, missing `customer_email`), Analytics is flaky.
2. Watch the delivery line: retries with jitter, then the DLQ count climbs.
3. **Dead-letter queue** → Diagnose → the diagnoser finds the email under another field and proposes a `copy` patch.
4. Dry run → 200. Apply & replay all with this error → replay at 2/s, all delivered.
5. **Endpoints** → Rotate the Billing secret. Deliveries keep working (dual signatures). Wait for the grace window to end without updating the receiver: 401s land in the DLQ. Update receiver → replay.
6. Set Legacy ERP to 500 and fire events on Nova Logistics: the circuit opens after 5 failures, then probes and closes once you set it back to 200.

## Tests

`npm test` covers: the official Standard Webhooks signature vector, verification (tampered body, replay window, wrong secret), dual signatures, full-jitter bounds, token bucket, JSON patch, idempotency and its window, fan-out, 5xx retry → circuit → DLQ, half-open probe recovery, 429 Retry-After, 410 disabling, 400 → rule diagnosis → patch → replay, AI fallback, replay rate limit, pause-on-failure, secret rotation end to end, per-tenant quota, and bulk patch filtering.
