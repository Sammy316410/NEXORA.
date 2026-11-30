# Rate limiting: proposal for review

**Status: proposal. Not applied. Not used by any code.** Nothing here has been run against any database. Approval is needed before the SQL is applied or any code calls it.

Files: [`rate-limits.sql`](rate-limits.sql) (the migration), [`rate-limits.rollback.sql`](rate-limits.rollback.sql) (the undo). They live outside `supabase/migrations/` on purpose, so `supabase db push` and `db reset` cannot apply them by accident.

## What it adds

| Object | Purpose |
| --- | --- |
| `public.rate_limits (bucket, window_start, hit_count)` | One row per bucket per time window. Primary key `(bucket, window_start)`. |
| `rate_limit_hit(p_bucket, p_limit, p_window_seconds)` | Counts one hit atomically. Returns `allowed`, `hit_count`, `retry_after_seconds`. |
| `rate_limit_purge(p_older_than)` | Deletes counters for windows that ended at least a day ago. |

It is additive. It does not alter, drop or read any existing table, column or row.

## How the counter stays correct under concurrency

`rate_limit_hit` does one `INSERT ... ON CONFLICT (bucket, window_start) DO UPDATE SET hit_count = hit_count + 1 RETURNING hit_count`. Postgres locks the conflicting row for that statement, so simultaneous callers are serialised and each one gets a distinct count. There is no read-then-write gap. Fifty parallel calls give counts 1 to 50 exactly once each.

Trade-off: a fixed window lets a client use up to twice the limit across a window boundary (the end of one window and the start of the next). That is acceptable for login and abuse protection. A sliding window costs more writes and is not needed here.

## Security

- **RLS** is enabled on `rate_limits` with **no policies**, the same as every other NEXORA table. `anon` and `authenticated` can do nothing. The server uses the service-role key, which bypasses RLS.
- **Privileges** are also revoked from `public`, `anon` and `authenticated` on the table and on both functions. Supabase grants execute on new functions to those roles by default, so the revoke is explicit. Execute is granted to `service_role` only.
- **Functions are `SECURITY INVOKER`** (not definer), with a pinned `search_path`, so they never run with more rights than the caller. Inputs are validated: bucket 1 to 200 characters, limit 1 to 100000, window 1 to 86400 seconds.
- **Purge cannot delete a live window**: it refuses an age under one day, which is the longest window allowed.
- **No personal data.** Buckets are built by the server as a keyed hash (HMAC-SHA256 with `NEXORA_SESSION_SECRET`, truncated), for example `login:email:<hash>`. Raw emails and IP addresses are never stored.

## Rollback

1. Set `RATE_LIMIT_MODE=off` in the app (see below) and deploy, so nothing calls the functions.
2. Run [`rate-limits.rollback.sql`](rate-limits.rollback.sql): it drops the two functions and the table. Only the counters are lost.

The forward migration does not modify anything that exists, so there is nothing to restore.

## What would be limited (proposed starting values)

| Endpoint | Bucket | Limit |
| --- | --- | --- |
| Staff login | per email hash | 5 per 15 minutes |
| Staff login | per IP hash | 30 per 15 minutes |
| `/auth/demo` | per IP hash | 20 per 10 minutes |
| Workpeg bridge, failed auth | per IP hash | 10 per 5 minutes |
| Workpeg bridge, all calls | per IP hash | 120 per minute |
| `/api/csp-report` | per IP hash | 60 per minute |

Not limited: payment webhooks (their signature already guards them, and a limit could drop real events), and the guest last-name check, which already has its own lock (5 tries, then 10 minutes).

The Workpeg bridge is called from Workpeg's servers, so many users may share one IP. Its numbers are deliberately generous.

## Rollout: shadow mode first

`RATE_LIMIT_MODE` (proposed, default `off` until approved):

- `off`: no calls, no counting.
- `log`: count, and log `[rate-limit] would block <endpoint>`, but never block. Run this first and read the logs to tune the numbers against real traffic.
- `enforce`: answer 429 with `Retry-After`.

## Decisions needed from you

1. **If the counter call fails** (database error). DECIDED by the owner, 2026-11-29: **login fails open** (the request goes through and the failure is logged; Supabase Auth's own protections stay in place). **The bridge fails closed** (the request is refused). Demo login and CSP reports were not part of that decision: they are still proposed to fail open, pending confirmation.
2. **Client IP source.** OPEN. The owner asked that no header be assumed until the hosting provider and trusted proxy setup are verified. The IP must come from a header the hosting platform sets and a client cannot forge. The README says the app is on Vercel, which I have not been able to verify, so the exact header is a decision to confirm once the host is known.
3. **Starting limits.** OPEN. The table above is a proposal. The owner asked to see the limits separately for login, demo login and the bridge before any implementation.
4. **Purge schedule.** OPEN. No purge mechanism is to be implemented yet; whether `pg_cron` is available must be confirmed first. `pg_cron` may not be enabled. Either enable it and schedule `select public.rate_limit_purge();` daily, or call purge opportunistically from the app (for example on about 1 in 500 hits). Rows are tiny, so a delay is harmless.

## Tests (to run after approval, against a LOCAL Supabase only)

Proposed as `scripts/e2e-rate-limits.ts`, run like the other e2e scripts (`node --env-file=.env.local --import tsx scripts/e2e-rate-limits.ts`). It uses only supabase-js, and touches only rows whose bucket starts with `test:`. **Never run it against a database that holds real data.** None of this has been run.

```ts
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  if (ok) console.log(`  ok   ${label}`);
  else { failures++; console.log(`  FAIL ${label}`, detail ?? ""); }
}
const hit = (bucket: string, limit: number, windowSeconds: number) =>
  db.rpc("rate_limit_hit", { p_bucket: bucket, p_limit: limit, p_window_seconds: windowSeconds });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log("\nConcurrent requests: no lost updates");
  for (let attempt = 1; attempt <= 2; attempt++) {
    const bucket = `test:concurrent:${randomUUID()}`;
    const results = await Promise.all(Array.from({ length: 50 }, () => hit(bucket, 20, 3600)));
    const { data: rows } = await db.from("rate_limits").select("hit_count").eq("bucket", bucket);
    if ((rows?.length ?? 0) > 1 && attempt === 1) continue; // straddled a window boundary: run it once more
    const rowsOut = results.map((r) => r.data?.[0]);
    check("no call errored", results.every((r) => !r.error), results.find((r) => r.error)?.error);
    check("exactly 20 allowed, 30 denied", rowsOut.filter((r) => r?.allowed).length === 20 && rowsOut.filter((r) => !r?.allowed).length === 30);
    const counts = rowsOut.map((r) => r!.hit_count).sort((a, b) => a - b);
    check("counts are 1..50, each exactly once", counts.every((c, i) => c === i + 1), counts);
    check("the stored count is 50", rows?.length === 1 && rows[0].hit_count === 50, rows);
    check("retry_after is between 1 and the window", rowsOut.every((r) => r!.retry_after_seconds >= 1 && r!.retry_after_seconds <= 3600));
    break;
  }

  console.log("\nWindow expiry: allowed again after the window ends");
  // Start just after a 3-second window boundary so three quick calls share one window.
  while (Date.now() % 3000 > 500) await sleep(25);
  const b = `test:expiry:${randomUUID()}`;
  const r1 = await hit(b, 2, 3), r2 = await hit(b, 2, 3), r3 = await hit(b, 2, 3);
  check("first two calls allowed", r1.data?.[0].allowed === true && r2.data?.[0].allowed === true);
  check("third call denied", r3.data?.[0].allowed === false, r3.data);
  const wait = r3.data?.[0].retry_after_seconds ?? 3;
  check("retry_after is 1 to 3 seconds", wait >= 1 && wait <= 3, wait);
  await sleep(wait * 1000 + 300);
  const r4 = await hit(b, 2, 3);
  check("after the window: allowed again, count restarts at 1", r4.data?.[0].allowed === true && r4.data?.[0].hit_count === 1, r4.data);

  console.log("\nBad arguments are rejected");
  for (const [label, args] of [
    ["empty bucket", ["", 5, 60]],
    ["201-character bucket", ["x".repeat(201), 5, 60]],
    ["limit 0", ["test:bad", 0, 60]],
    ["window 0", ["test:bad", 5, 0]],
    ["window over a day", ["test:bad", 5, 86401]],
  ] as const) {
    const res = await hit(...(args as [string, number, number]));
    check(`${label} is refused`, res.error !== null, res.data);
  }

  console.log("\nPurge removes only old windows");
  const oldBucket = `test:old:${randomUUID()}`;
  const freshBucket = `test:fresh:${randomUUID()}`;
  await db.from("rate_limits").insert({ bucket: oldBucket, window_start: new Date(Date.now() - 3 * 86400_000).toISOString(), hit_count: 7 });
  await hit(freshBucket, 5, 60);
  const purged = await db.rpc("rate_limit_purge");
  check("purge ran and removed at least the old row", !purged.error && Number(purged.data) >= 1, purged);
  const { data: oldLeft } = await db.from("rate_limits").select("bucket").eq("bucket", oldBucket);
  const { data: freshLeft } = await db.from("rate_limits").select("bucket").eq("bucket", freshBucket);
  check("the old window is gone", oldLeft?.length === 0);
  check("the current window is kept", freshLeft?.length === 1);
  const tooSoon = await db.rpc("rate_limit_purge", { p_older_than: "1 hour" });
  check("purging windows younger than a day is refused", tooSoon.error !== null);

  console.log("\nPrivileges: the browser keys can do nothing");
  const viaAnonRpc = await anon.rpc("rate_limit_hit", { p_bucket: "test:anon", p_limit: 5, p_window_seconds: 60 });
  check("anon cannot call rate_limit_hit", viaAnonRpc.error !== null, viaAnonRpc.data);
  const viaAnonPurge = await anon.rpc("rate_limit_purge");
  check("anon cannot call rate_limit_purge", viaAnonPurge.error !== null);
  const viaAnonRead = await anon.from("rate_limits").select("*");
  check("anon cannot read the table", viaAnonRead.error !== null || (viaAnonRead.data?.length ?? 0) === 0, viaAnonRead);

  await db.from("rate_limits").delete().like("bucket", "test:%"); // clean up this script's own rows only
  console.log(`\n${failures ? `${failures} check(s) failed` : "All rate-limit checks passed"}.`);
  process.exit(failures ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
```

The script needs a local Supabase with `rate-limits.sql` applied to that local database only. The expiry test takes about 4 seconds.
