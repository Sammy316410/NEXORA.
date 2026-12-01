# NEXORA

NEXORA is an AI-assisted hospitality operating system, launching with **hotels first**. It brings property owners, executives, managers, hotel teams and guests into one accountable platform—with one login for people who manage multiple properties.

The product is organised around four connected surfaces:

- **NEXORA COMMAND** — the owner and management workspace for properties, rooms, reservations, workforce, guest requests, payments, reporting and operational oversight.
- **NEXORA WORKFORCE** — role-scoped staff access for shifts, assignments, task status and work history.
- **NEXORA GUEST** — guest booking and stay access, digital check-in/out, service requests, bills and payment journeys.
- **NEXORA AI CORE** — controlled operational intelligence and event-driven proposals. Actions with operational impact require the appropriate approval; payments, refunds and permission changes are not autonomous AI actions.

A hotel can operate independently from a single owner account. When that owner adds another hotel, both properties can sit under the same organisation and be switched from one portfolio. Organisation membership and hotel-level roles remain separate, so visibility does not automatically grant operational permissions.

The initial release is web-first. Sandbox payment flows are for testing; live payment credentials and settlement are kept separate. Restaurants, bars, clubs and other hospitality businesses are planned as later product expansions, not part of the initial hotel launch.

## Live links

| What | Link |
| --- | --- |
| Current product/demo domain | https://nextpeg.xyz |
| Legacy hackathon demo | https://nexora-olive-kappa.vercel.app |
| Legacy demo launcher | https://nexora-olive-kappa.vercel.app/demo |
| Health check | https://nextpeg.xyz/api/health |

The original Room 204 demo assets remain in [`docs/room-card.pdf`](docs/room-card.pdf) as legacy demonstration material.

| Surface | Who | Where |
| --- | --- | --- |
| Public site and account access | Visitors, owners and invited team members | `/`, `/login`, `/register`, `/onboarding` |
| NEXORA COMMAND | Owners, executives and authorised hotel managers | `/portfolio`, `/command` |
| NEXORA WORKFORCE | Hotel staff and department managers | `/staff`, `/dashboard`, mobile API |
| NEXORA GUEST | Guests with a valid reservation or stay link | `/g/<token>`, `/guest` |
| NEXORA AI CORE | Authorised managers and approvers | `/command/ai`, `/command/ai/approvals` |
| Platform control | Explicitly provisioned NEXORA platform operators | `/platform`, `/platform/audit` |

## Demo script (3 devices)

| Device | Who | Open |
| --- | --- | --- |
| Laptop (on the projector) | **Grace**, front desk lead | `/demo` → **Open as Grace** (the dashboard) |
| A judge's phone | The guest in Room 204 | Scan the Room 204 QR code, enter the last name **Okafor** |
| Staff phone | **Amaka**, housekeeping | The staff app (see [Run the staff app](#run-the-staff-app)), then under **Demo: open as** tap **Amaka**. No app installed? `/demo` → **Open as Amaka** in a phone browser. |

1. **Guest:** tap **Something else?**, type "two extra towels" and tap **Find the right service**. NEXORA picks **Extra towels** (Housekeeping). Tap **Continue**, then **Send request**. It gets a code (NX-1042 after a reset).
2. **Grace:** the request lands in **Pending** with a toast. Open it and assign the **Suggested** person, Amaka. The guest's tracker flips to **Assigned**.
3. **Amaka:** the phone buzzes. Tap **Start task**: the guest sees "Amaka is on the way".
4. **Amaka:** tap **Mark complete**: the guest sees **Done** and can give a thumbs up. The dashboard's history shows every step and how long each one took.

Then, if there is time, show the AI, payments and reset moments in [The demo in four minutes](#the-demo-in-four-minutes).

## How it fits together

```
Owner / executives / managers       Hotel staff             Guests
        /portfolio                  /staff                 /g/<token>
            |                         |                       |
     NEXORA COMMAND  <---------- NEXORA WORKFORCE ------ NEXORA GUEST
            \                         |                       /
             '----------- NEXORA web platform ----------------'
                         Next.js server actions
                                  |
                Supabase: Postgres, Auth, Realtime
                                  |
              NEXORA AI CORE: events, policies, approvals
                                  |
              Sandbox payment adapters · future live gateway
```

- **COMMAND** (`src/app/command`): hotel-scoped operational workspace. The active hotel is selected from the user's verified portfolio membership; the cookie is never treated as authority by itself.
- **WORKFORCE** (`src/app/staff`, `src/app/dashboard`, `mobile/`): staff tasks and legacy-compatible mobile access. Each staff profile remains property-scoped in this release.
- **GUEST** (`src/app/guest`, `src/app/g`): stay-linked guest services, request tracking and payment flows.
- **AI CORE** (`src/lib/ai`): event queue, policy evaluation, approval inbox and a narrowly scoped approved-priority executor. AI cannot autonomously collect or refund payments, change permissions, or alter tenant settings.
- **Platform control** (`src/app/platform`): separate Super Admin and support access, not inherited from hotel membership.
- **Workpeg** (`workpeg/`): the existing integration bridge remains available for compatible workflows. See [`workpeg/README.md`](workpeg/README.md).

The full details are in [Architecture](#architecture).

## Quick start (local)

Needs Node 22+ (enforced by `engines` in `package.json`) and Docker Desktop (running).

```bash
npm install
npm run db:start          # local Supabase in Docker; prints URL and keys
cp .env.example .env.local
# paste the printed API URL, publishable key and secret key into .env.local
# set NEXORA_SESSION_SECRET (e.g. `openssl rand -hex 32`)
# set NEXORA_BRIDGE_SECRET the same way (32+ characters) if you use the Workpeg bridge or run `npm run test:e2e`
npm run db:reset          # applies every migration, then seeds the Amber Coast demo property
npm run dev               # http://localhost:3000
```

The seed prints David's guest link (Room 204, last name **Okafor**). Staff accounts use `@ambercoast.demo` emails with the password you set in `DEMO_STAFF_PASSWORD` (see `.env.example`): `grace@` (front desk lead), `funmi@` (general manager), `amaka@` (housekeeping), `tunde@` (maintenance). In demo mode the launcher and login page also offer one-tap profiles.

Use one browser (or device) per staff role: a staff session lives in the browser. The guest session is separate, so a guest and one staff member can share a browser.

### Run the staff app

Needs the **Expo Go** app on the phone, and the phone and laptop on the same Wi-Fi.

```bash
cd mobile
npm install
npx expo start --lan      # scan the QR code it prints with Expo Go (Android) or the Camera app (iOS)
```

By default the app talks to `npm run dev` on the laptop (port 3000). To use the live demo instead, tap **Change** under the sign-in form and enter `https://nexora-olive-kappa.vercel.app`. You can also set `EXPO_PUBLIC_API_URL` in `mobile/.env`.

## Legacy hackathon demo walkthrough

The following is retained for the original Amber Coast / Room 204 demonstration. It is not the new hotel-owner onboarding or COMMAND product walkthrough.

1. Open `/demo` on the projector. Scan the Room 204 QR code with a phone and enter **Okafor**.
2. Guest taps **Extra towels**, sets ×2, adds a note, sends. The request is NX-1042.
3. Dashboard (Grace) gets a toast and the card in **Pending**. Open it and assign the **Suggested** person (Amaka). The guest's tracker flips to **Assigned**.
4. Staff phone (Amaka) buzzes. **Start task**: the guest sees "Amaka is on the way". **Mark complete**: the guest sees **Done** and taps thumbs up.
5. In the request drawer, the history shows every step and the three clocks (assigned, response and resolution) against their targets.
6. AI moment: in the guest portal choose **Something else?** and type "water is dripping from my ceiling". It routes to Maintenance as Urgent.
7. Payments: in the guest portal tap **Food and drinks**, add jollof rice and a Chapman, and choose **Pay now**. On the sandbox checkout, pay with the declined card `4000 0000 0000 0002` first to show the failure screen, then **Try again** with `4084 0840 8408 4081`. The order goes straight to the kitchen, the dashboard shows a payment toast, and **Payments** lists both attempts. **Your stay → Your bill** shows every charge, payment and receipt, and lets the guest pay the balance.
8. **Reset demo** on the launcher rebuilds everything, and codes restart at NX-1042.

## Architecture

- **Next.js 16 (App Router)** with classic dynamic rendering. Cache Components is deliberately off: almost every screen is live, per-user data. Server Actions handle every write.
- **Supabase**: Postgres, Auth (staff email/password and the session bridge for Sign in with Workpeg) and Realtime Broadcast.
- **Security model**: row level security is on for every table, with **no policies**, so the browser can read nothing directly. Every read and write goes through the server, which checks the guest or staff session first and then uses the secret key. Realtime pings carry no guest names; screens re-fetch through the server, and also poll every few seconds as a safety net.
- **Guest access**: an unguessable per-stay token in the QR code or link, plus a last-name check (5 tries, then a 10-minute lock). The signed session cookie expires at the hotel's local checkout time, converted with its IANA timezone, and checkout revokes the link.
- **Request engine** (`src/lib/requests.ts`, the "Guest Promise Engine"): every change runs a guarded state transition, writes a history event naming who acted, pings every open screen, and mirrors to Workpeg.
- **Multi-tenant access** (`src/lib/tenant-access.ts`): one organisation identity can access multiple hotels; each property has its own memberships. Portfolio visibility does not itself grant hotel operations permissions. Tenant selection is revalidated server-side on every protected surface.
- **Onboarding and invitations**: owner signup creates the first organisation, hotel and owner membership atomically. Additional properties join an existing organisation. Invitation creation and acceptance are transactional and email-bound; email delivery still needs a configured provider.
- **AI CORE** (`src/lib/ai`): classifies guest requests, captures operational events, evaluates allowlisted actions against policy and queues manager approvals. The current worker can execute only an approved priority escalation after rechecking the request. Check-in/out, guest messaging, room changes, payments, refunds and permission changes are not autonomous AI operations.
- **AI classification**: uses Claude when `ANTHROPIC_API_KEY` is configured and a deterministic rules fallback otherwise. The interface identifies which engine produced the result.
- **Workpeg** (`src/lib/workpeg*.ts`, `workpeg/`):
  1. **Sign in with Workpeg**: OpenID Connect with PKCE; the staff member is matched by Workpeg subject or email.
  2. **Requests mirrored to Workpeg Tables**: a "NEXORA Requests" table, written over REST with the server-only `WORKPEG_PK`.
  3. **Workpeg AI actions**: the `workpeg/` peg publishes 9 manifest actions. Its function forwards them to `/api/workpeg/actions`, which authorises writes itself and records them as "via Workpeg AI, for <person>".
  4. Everything is logged under **Settings → Integrations**.
- **Payments** (`src/lib/payments`): gateway adapters behind one interface, hosted checkout, server-side confirmation and the stay's bill. See [Payments](#payments-test-mode-for-the-hackathon).

```
src/app/            routes: /, /login, /g/[token], /guest/*, /staff/*, /dashboard/*, /api/*, /auth/*
src/app/actions/    server actions (guest, staff, manager)
src/lib/            engine, sessions, AI, Workpeg, stats, seed
src/lib/payments/   gateway adapters (sandbox, Paystack), checkout, confirmation, the bill
src/app/pay/        sandbox checkout page and the gateway return URL
src/components/     UI kit (ui.tsx, status.tsx), guest/, staff/, dashboard/, client/
supabase/           migrations (schema + RLS lockdown, payments)
workpeg/            the NEXORA peg: manifest actions, skill, bridge function (Python)
scripts/            seed.ts, e2e.ts, e2e-payments.ts
docs/phase-0/       Phase 0 notes: commit errata, proposed CI workflow
```

## Payments (test mode for the hackathon)

Guests order from the room-service menu and **pay now** or **charge it to the room**, and can pay their whole bill from their phone. During the hackathon everything runs in **test mode**: no real money moves.

- **Flow**: NEXORA records a payment attempt and sends the guest to the gateway's hosted checkout page. When the guest comes back, or the gateway's signed webhook arrives, NEXORA asks the gateway what happened (verify) and only then marks the payment as paid. The browser is never trusted, and card numbers never touch NEXORA.
- **What updates on its own**: a successful order payment moves the order from *Awaiting payment* to *Pending* and starts the kitchen's clock. The bill updates, the dashboard shows a toast, and **Payments** lists the transaction. A failed or cancelled payment leaves the order waiting, with *Try again*, *Charge to room instead* or *Cancel order*.
- **Safety checks**: amounts come from the server (menu prices, the bill). The confirmed amount and currency must match. Confirming twice changes nothing. A double tap on Pay reuses the open checkout. Money that arrives after a cancel, or a second payment for the same order, is flagged for a refund under **Needs attention**.
- **Switching gateways is configuration only**. Each gateway is one adapter in `src/lib/payments/providers/`:

| Stage | Settings | Money |
| --- | --- | --- |
| 1. Sandbox (default) | `PAYMENT_PROVIDER=sandbox` | None: built-in gateway, test cards only |
| 2. Paystack test mode | `PAYMENT_PROVIDER=paystack`, `PAYSTACK_SECRET_KEY=sk_test_…`, webhook URL set in Paystack | None: Paystack's test cards |
| 3. Live | `PAYSTACK_SECRET_KEY=sk_live_…` **and** `PAYMENTS_ALLOW_LIVE=true` | Real |

The key decides test or live, so a test key can never take real money, and a live key is refused unless `PAYMENTS_ALLOW_LIVE=true`. **Settings → Integrations** shows the current gateway, mode and webhook URL.

Sandbox test cards (any other number is refused):

| Card | Result |
| --- | --- |
| `4084 0840 8408 4081` | Approved (Visa) |
| `5399 8383 8383 8381` | Approved (Mastercard) |
| `4000 0000 0000 0002` | Declined by the card issuer |
| `4000 0000 0000 9995` | Insufficient funds |

**Bank transfer** on the sandbox page confirms after about 6 seconds, the way real transfers do.

## Production and security requirements

These came out of Phase 0 of the production hardening. They matter before NEXORA holds real guest, staff or payment data.

**Demo mode is off by default in production.** `NEXORA_DEMO_MODE=true` alone does nothing when `NODE_ENV=production`; a deliberate demo deployment also needs `NEXORA_ALLOW_DEMO_IN_PRODUCTION=true`. Never set either where real data lives: demo mode opens passwordless staff login and a data-reset button. **Reset demo** is manager-only and refuses to run unless `DEMO_STAFF_PASSWORD` is set (there is no built-in password).

**Payments fail closed.** In production, set `PAYMENT_PROVIDER` explicitly. An unset or unknown provider takes no payments (it no longer falls back to the sandbox). The sandbox in production needs `PAYMENTS_ALLOW_SANDBOX=true`. Live Paystack needs an `sk_live_…` key and `PAYMENTS_ALLOW_LIVE=true`. Verifying existing payments and webhooks keeps working either way.

**Workpeg bridge.** `NEXORA_BRIDGE_SECRET` must be at least 32 characters; a shorter one is refused and the bridge answers 503 (the server log names the setting, never its value). A Workpeg user whose email matches no NEXORA staff member can read but cannot change anything. `NEXORA_BRIDGE_DEFAULT_ACTOR` is a demo-only stand-in and needs demo mode.

**Rotating the bridge secret (no downtime).** Generate the new value yourself (`openssl rand -hex 32`) and put it only in the hosting settings. Never in a commit or a chat.

1. NEXORA host: set `NEXORA_BRIDGE_SECRET_NEXT` to the new value and redeploy. NEXORA now accepts both.
2. Workpeg function: set its `NEXORA_BRIDGE_SECRET` to the new value and redeploy it. Run one action to check.
3. NEXORA host: set `NEXORA_BRIDGE_SECRET` to the new value, delete `NEXORA_BRIDGE_SECRET_NEXT`, redeploy. The old secret is refused from here on.

**Security headers** on every route: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN` and `Strict-Transport-Security`.

**Content-Security-Policy is report-only.** A `Content-Security-Policy-Report-Only` header is sent, and browsers post violations to `/api/csp-report`, which logs one short line each (`[csp-report] ...`; it never logs a path, query or guest token). Nothing is blocked. Before it is enforced: walk through the guest portal (`/g/<token>` then `/guest`), the staff app (`/staff`), the manager dashboard (`/dashboard`) and a payment return (`/pay/...`) with the header on, read the `[csp-report]` lines in the host's logs, fix or allow what is real, and move scripts from `'unsafe-inline'` to per-request nonces.

**Not done yet:** login, demo and bridge rate limiting (a database-backed design is proposed and awaiting review), and a repository-wide secret scan.

**Deployments that relied on the old defaults will change behaviour when this work is merged.** The hackathon demo at the live link above runs in demo mode with sandbox payments. After a merge it also needs `NEXORA_ALLOW_DEMO_IN_PRODUCTION=true`, `PAYMENTS_ALLOW_SANDBOX=true`, `PAYMENT_PROVIDER=sandbox`, a `DEMO_STAFF_PASSWORD`, and a 32+ character `NEXORA_BRIDGE_SECRET`, or demo login, Reset demo, sandbox checkout and the Workpeg bridge will stop working. If that deployment holds anything other than demo data, treat it as real.

## Environment variables

See `.env.example`. Only the three Supabase values and `NEXORA_SESSION_SECRET` are needed to run. Everything else switches features on.

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Database, auth, realtime. The secret key is server only. |
| `NEXORA_SESSION_SECRET` | Signs guest sessions. 32+ random characters. |
| `NEXORA_DEMO_MODE` | `true` shows the launcher, one-tap demo profiles and Reset demo. In production it also needs `NEXORA_ALLOW_DEMO_IN_PRODUCTION`. |
| `NEXORA_ALLOW_DEMO_IN_PRODUCTION` | `true` lets demo mode run when `NODE_ENV=production`. Only for a deliberate demo deployment. |
| `DEMO_STAFF_PASSWORD` | Password for the seeded demo staff accounts. Reset demo refuses to run without it. |
| `ANTHROPIC_API_KEY` | Optional: Claude for request sorting and the shift summary (`NEXORA_AI_MODEL` overrides the model). |
| `WORKPEG_CLIENT_ID`, `WORKPEG_CLIENT_SECRET` | Sign in with Workpeg. Register `{APP_URL}/auth/workpeg/callback`. |
| `WORKPEG_PK`, `WORKPEG_BUSINESS_ID` | Mirror requests into Workpeg Tables. |
| `NEXORA_BRIDGE_SECRET` | Shared with the peg function for Workpeg AI actions. 32+ characters, or the bridge answers 503. |
| `NEXORA_BRIDGE_SECRET_NEXT` | Optional, only while rotating: a second accepted secret (32+ characters). |
| `NEXORA_BRIDGE_DEFAULT_ACTOR` | Demo only: staff email the bridge acts as for an unmatched Workpeg user. No default. |
| `PAYMENT_PROVIDER` | `sandbox` or `paystack`. In production an unset or unknown value takes no payments. |
| `PAYMENTS_ALLOW_SANDBOX` | `true` lets the sandbox gateway run in production. Not for real guests. |
| `PAYSTACK_SECRET_KEY` | Paystack secret key, server only. `sk_test_…` means test mode. |
| `PAYMENTS_ALLOW_LIVE` | Must be `true` before an `sk_live_…` key can take real money. Leave it unset for the hackathon. |
| `PAYMENT_CURRENCY` | Default `NGN`. |
| `SANDBOX_WEBHOOK_SECRET` | Optional. Signs sandbox webhooks; defaults to `NEXORA_SESSION_SECRET`. |

## Testing

```bash
npm run typecheck && npm run lint && npm run build
npm test               # unit tests: no database, no network (demo guard, payments config, bridge auth, CSP reports, SLA, formatting)
npm run test:e2e       # with `npm run dev` running: core loop, routing rules, Workpeg AI bridge
npm run test:payments  # no dev server needed: checkout, failures, transfers, refunds, webhooks, Paystack (mocked), live-key guard
(cd workpeg/function && python -I -m unittest -v)   # the Workpeg function, against a local stub server
```

`npm test` and the Python tests need no database or credentials and are what CI runs. `test:e2e` and `test:payments` need a local Supabase and **reset the demo data when they start and finish**, so never point `.env.local` at a database that holds real data. `test:e2e` also needs `NEXORA_BRIDGE_SECRET` (32+ characters) in `.env.local`.

## Deploying (Vercel + hosted Supabase)

1. Create a Supabase project. Run `npx supabase link --project-ref <ref>`, then `npx supabase db push` to apply the migration.
2. Seed it (**demo deployments only**: seeding rebuilds the demo hotel and its data): put the hosted URL and secret key in `.env.local` temporarily, run `npm run db:seed`, then restore the local values. Never run the seed, `db:reset` or the e2e scripts against a database that holds real data.
3. Import the repo into Vercel. Set the env vars above for Production, with `APP_URL` set to the production URL. Deploy.
4. For Paystack test mode, set the webhook URL in the Paystack dashboard (Settings → API Keys & Webhooks) to `{APP_URL}/api/payments/webhook/paystack`.
5. Print the room QR cards from Reservations, or use the launcher's QR code.

## Hackathon-day checklist

- [ ] Ask the organisers for: an OIDC client ID and secret, a registered redirect URI, a `WORKPEG_PK`, the `nexora` namespace, and a test business with the peg installed.
- [ ] Add the Workpeg env vars, redeploy, and confirm **Settings → Integrations** shows each feature as On.
- [ ] Submit the peg and publish its manifest (see `workpeg/README.md`). Peg review can take time, so ask for a fast-track.
- [ ] Payments work with no setup (sandbox). To also show Paystack test mode: create a Paystack account, copy the **test** secret key into `PAYSTACK_SECRET_KEY`, set `PAYMENT_PROVIDER=paystack`, and set the webhook URL. Do not set `PAYMENTS_ALLOW_LIVE`.
- [ ] Frame NEXORA against the day-1 challenge you choose (guest experience or operations).
- [ ] Rehearse the four-minute demo. Keep a hotspot and a recorded backup.


## NEXORA COMMAND and AI CORE (multi-tenant foundation)

The current rebuild adds an organisation and property membership layer on top of the existing hotel records. A single owner or executive login can switch between hotels in the same organisation; each property still has its own operational access rules. A single independent hotel follows the same onboarding flow without requiring a group setup.

- **COMMAND** is the management surface for the active hotel: rooms, reservations, workforce, payments, guest requests and AI CORE.
- **Portfolio** lists only hotels the signed-in user is authorised to access.
- **Invitations** provision organisation or property memberships; staff access remains property-scoped.
- **AI CORE** separates read-only analysis from actions requiring manager approval. Payments, refunds, permission changes and tenant settings are outside AI authority.
- **AI approval inbox** records a manager's approval or rejection. The first executor is deliberately narrow: it can apply only an explicitly approved request-priority escalation, and only if the request is still active and its priority has not changed since the proposal. Other approved action types are not executed.

### AI worker deployment

The worker endpoint is `GET /api/cron/ai-worker`. It requires an `Authorization: Bearer <CRON_SECRET>` header and is scheduled once daily by Vercel Cron as a recovery sweep. New guest-request events also trigger an immediate background worker run after the guest response, so normal processing does not wait for the daily schedule. Set a long random `CRON_SECRET` in the Vercel project environment for the deployment environment, and keep it out of source control. The same variable is used locally if testing the route.

The worker requires the migrations under `supabase/migrations/` to be applied before it can claim events or execute approved proposals. Apply and verify migrations in a non-production Supabase project first. Do not apply them to a live database until a backup and migration review are complete.

The worker currently handles only `guest_request.created` events. It re-reads the request and hotel from the database, checks tenant ownership, analyses the request and creates a pending manager proposal when confidence and policy checks permit. Manager approval is required before the narrowly scoped priority executor can act. No payment, refund, guest messaging, check-in/out, room-status or staff-permission automation is enabled.


### Platform administration

The separate `/platform` control surface is restricted to active `super_admin` accounts in `platform_admins`. It provides read-only organisation/property oversight and recent audit activity. The `/platform/audit` view is available to both `super_admin` and `support` roles. Platform accounts are not self-registered; a trusted database administrator must provision them. Platform support access does not grant access to hotel operational actions.
