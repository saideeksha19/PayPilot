# PayPilot

PayPilot is an agent-spend governance control plane. It evaluates autonomous purchase
requests with a deterministic policy engine, routes high-risk requests to human
approvers, settles approved payments through PayPal Sandbox, reconciles webhooks, and
maintains a tamper-evident audit ledger.

## Project Demo and Screenshots

**Project demonstration:** [Watch PayPilot on YouTube](https://youtu.be/OHgfLMd0GMg)

<table>
<tr>
<td><img src="docs/screenshots/01-paypilot-capture.png" width="260" alt="PayPilot screenshot 1"></td>
<td><img src="docs/screenshots/02-paypilot-capture.png" width="260" alt="PayPilot screenshot 2"></td>
<td><img src="docs/screenshots/03-paypilot-capture.png" width="260" alt="PayPilot screenshot 3"></td>
</tr>
<tr>
<td><img src="docs/screenshots/04-paypilot-capture.png" width="260" alt="PayPilot screenshot 4"></td>
<td><img src="docs/screenshots/05-paypilot-capture.png" width="260" alt="PayPilot screenshot 5"></td>
<td><img src="docs/screenshots/06-paypilot-capture.png" width="260" alt="PayPilot screenshot 6"></td>
</tr>
<tr>
<td><img src="docs/screenshots/07-paypilot-capture.png" width="260" alt="PayPilot screenshot 7"></td>
<td></td>
<td></td>
</tr>
</table>
## Run Locally

**Prerequisites:** Node.js 22+ (uses the built-in `node:sqlite` module).

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and configure the values you need.
3. Start the full-stack app: `npm run dev`

The server hosts the API and, in development, the Vite SPA. Open the URL printed by
the server (default `http://localhost:3000`).

## Features

- **Landing experience:** cinematic product page with an animated system architecture
  view and an embedded explainer video (`public/paypilot-architecture.mp4`).
- **Dashboard:** live spend metrics, transaction chart, anomaly rate, and budget use.
- **Transactions:** ledger, status filtering, pagination, PayPal capture details, and
  sandbox refunds for captured payments.
- **Approvals:** exactly-once human approval decisions with replay protection.
- **Policies and Agents:** server-persisted governance rules and role-gated management.
- **Attack Simulation Lab:** seven isolated scenarios run through the real deterministic
  policy/security engine. Simulations never create transactions or execute payments, and
  are recorded in the audit ledger under the `SIMULATION` category.
- **Audit Ledger:** hash-chained, tamper-evident event history.
- **Settings:** organization profile, currency, AI model/confidence threshold, PayPal
  configuration status, and risk controls.

## Authentication

Every `/api` route is authenticated except `/api/health`, `/api/auth/*`, and
`/api/webhooks/paypal` (which verifies PayPal signatures).

- **Demo mode** (default outside production): sign in with an authorized demo account.
  The default password is `paypilot-demo` unless `PAYPILOT_DEMO_PASSWORD` overrides it.
- **Production mode:** set `PAYPILOT_AUTH_MODE=production` (or `NODE_ENV=production`)
  and provide `PAYPILOT_API_TOKENS` as a JSON array of
  `{id,name,email,role,token}` entries. Password login is disabled.

Roles are enforced server-side: analysts can request and view spend, while only
CFO/Controller/Super Admin roles can approve purchases or edit policies. The kill
switch and demo reset are limited to CFO/Super Admin.

## Persistence

State is stored in SQLite at `PAYPILOT_DB_PATH` (default `data/paypilot.sqlite`). Use
`PAYPILOT_DB_PATH=:memory:` for ephemeral runs. Transactions, approvals, policies,
idempotency records, organization/risk settings, processed webhook events, and the
hash-chained audit ledger survive restarts.

The `data/` directory is gitignored. Back it up or mount a persistent volume in
production. SQLite is single-node; use one server instance per database file.

## PayPal Sandbox

Configure these from the PayPal Developer Portal:

```dotenv
PAYPAL_CLIENT_ID="..."
PAYPAL_CLIENT_SECRET="..."
PAYPAL_BASE_URL="https://api-m.sandbox.paypal.com"
PAYPAL_WEBHOOK_ID="..."
```

Register the webhook URL at `https://<your-host>/api/webhooks/paypal` for capture
completed/denied/refunded events. Invalid signatures are rejected. Duplicate webhook
events are deduplicated by event ID, and refunds reverse committed agent spend exactly
once. Without credentials, approved payments stay in `APPROVED` (never fabricated as
captured), and refunds are refused.

PayPal Sandbox only. Do not use live credentials with this demo.

## Deploy

1. Set production auth and secrets (`NODE_ENV=production`, `PAYPILOT_API_TOKENS`,
   `PAYPILOT_SESSION_SECRET`, optional `PAYPILOT_CORS_ORIGINS`).
2. Build the client: `npm run build`
3. Start the server: `npm start` (runs `tsx server.ts`; install dev dependencies or
   keep `tsx` available in the runtime image).
4. Persist `PAYPILOT_DB_PATH` and expose `PORT` (default `3000`).
5. If behind a reverse proxy, set `PAYPILOT_TRUST_PROXY=1` so rate limiting sees client
   IPs correctly. Termination and HTTPS are the proxy's responsibility.

Never deploy in demo auth mode to a public host. Verify sandbox captures, refunds, and
webhooks against your own PayPal account before claiming production readiness.

## Tests

`npm test` runs the deterministic policy engine, PayPal/state-machine/refund, auth/RBAC,
and HTTP integration suites. `npm run lint` type-checks and `npm run build` builds the UI.
