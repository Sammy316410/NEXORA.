# Phase 0 commit errata

Some commit messages on `phase-0/safety-net` describe a change that is in a different
commit, or say something that turned out to be wrong. History has not been rewritten.
This file is the correction. It was written by reading each commit's actual diff.

| Commit | What the message says | What the diff actually contains | Where the rest is |
| --- | --- | --- | --- |
| `f35a64a` | Lists the login page, the Workpeg bridge and `.env.example` | `src/lib/demo.ts`, `src/lib/demo.test.ts`, `src/app/auth/demo/route.ts`, `src/app/actions/manager.ts` | Login page and `.env.example` are in `259a260`. The bridge change is in `63dbab7`. |
| `259a260` | Also mentions the Workpeg bridge | `src/app/login/page.tsx` and `.env.example` only | Bridge change: `63dbab7` |
| `9619591` | Says existing callers of `paymentsConfig()` are unaffected | True for application code. **False for `scripts/e2e-payments.ts`**, which asserted that an unknown provider falls back to the sandbox. | Fixed in `26fe21c` |
| `9619591`, `e345df3` | Stray backslashes before quotation marks | Cosmetic only | None needed |
| `8d3edc7` | Says `workpeg/function/app/main.py` now refuses secrets under 32 characters | `main.py` was left out of that commit | `5550ffb` |

Correct descriptions, in short:

- `f35a64a`: demo-mode guard (`demoModeEnabled`), its use in `/auth/demo` and `resetDemoAction`
  (manager only, no built-in password), and the tests for the guard.
- `259a260`: the login page respects the same guard; `.env.example` documents the new variables.
- `63dbab7`: the Workpeg bridge no longer acts as a built-in default staff member.
- `9619591`: payments fail closed instead of defaulting to the sandbox.
- `5550ffb`: the Workpeg function refuses a bridge secret shorter than 32 characters.

The diffs were read through the GitHub API. No commit was run, built or tested when this
file was written.
