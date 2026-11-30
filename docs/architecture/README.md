# NEXORA Multi-Organisation Architecture

**Source:** NEXORA-Architecture.pdf (17 landscape pages)  
**Repository:** Sammy316410/NEXORA.  
**Target branch:** phase-0/safety-net  
**Architecture baseline:** 3a168ee (30 November 2026)  
**Status:** Approved architecture direction; implementation not yet verified.

## Approved decisions

| ID | Area | Approved decision |
|---|---|---|
| D1 | Staff identity | One staff identity with memberships per hotel. A person can belong to multiple hotels; access is determined by active membership and permissions at the selected hotel. |
| D2 | Guest accounts | Passwordless access per stay for V1, bound to one reservation. Optional persistent guest accounts are deferred. |
| D3 | AI autonomy | Tiered controlled autonomy. Default to propose-only except low-risk classification and status messages. Human approval remains required for sensitive or consequential actions. |
| D4 | Housekeeping | Generalise the existing request engine with a request kind; retain its SLA timers and audit trail. |
| D5 | Platform super-admin | Break-glass support access, visible to the affected organisation and fully audited. |
| D6 | Organisation executive | Read-only operational scope. |
| D7 | Online booking | Include simple availability and a deposit in V1; defer advanced rate plans. |
| D8 | Notifications | In-app first, behind a channel adapter so email/SMS can be added later. |
| D9 | Currency and tax | Configure per hotel; no tax engine in V1. |
| D10 | Identity-document retention | Deferred for legal review based on operating jurisdiction. No retention duration is approved here. |

## Product surfaces

- **COMMAND:** organisation portfolio, hotel switching, management, people and invitations, role-aware navigation, payments, reporting and audit visibility.
- **WORKFORCE:** individual staff accounts, hotel/department membership, task assignment, accept/decline, shifts and attendance.
- **GUEST:** booking, reservation-linked passwordless access, stay requests, identity capture/verification, payment and guest check-out.
- **AI Core:** event-driven classification and proposals, typed commands, approval inbox, controlled low-risk automation, escalation and kill switch.

The initial commercial launch remains hotels-first. The architecture should allow later hospitality categories without expanding the V1 scope.

## Architecture and security principles

1. Add organisation and membership tenancy without breaking the current single-hotel application.
2. Resolve a `TenantContext` at every server entry point. Domain services receive this context rather than trusting bare organisation, hotel, actor or resource IDs.
3. Enforce permissions through explicit permission strings and `can()`; never trust client-supplied roles.
4. Use database RLS as a second line of defence, composite tenant-aware foreign keys, and generated cross-tenant tests.
5. Keep staff identity global and hotel access membership-based. Revoke sessions when a membership is removed.
6. Guest access is derived from the signed stay session; do not accept arbitrary reservation IDs as authority.
7. AI uses a narrowly scoped service principal and typed domain commands. It does not write payment state and cannot bypass the same policy layer used by humans.
8. Maintain append-only audit records, structured request logging, scoped Realtime channels, explicit webhook secrets, rate limits, tested backups and restore procedures.
9. Keep identity documents separate, encrypted, access-controlled and excluded from AI inputs. Retention remains blocked on legal review.
10. Preserve the existing demo organisation and current demo journey throughout migration.

## Implementation roadmap

| Phase | Scope | Exit condition |
|---|---|---|
| 0 | Safety net: CI, dependency decision, build verification, rate-limit review | CI green including production build |
| 1 | Additive tenancy foundation: organisations, profiles, organisation memberships, hotel memberships and verified backfill of the current hotel | Existing app/demo unchanged; backfill row counts verified |
| 2 | Tenant context and permission policy layer | Two-organisation cross-tenant test suite passes |
| 3 | Schema hardening: UUID/tenant-aware keys, composite FKs, RLS, scoped Realtime | Isolation proven at application and database layers |
| 4 | COMMAND portfolio, hotel switcher, people, invitations, permissions and audit view | Each role sees only its permitted scope |
| 5 | WORKFORCE shifts, attendance, task assignment and membership lifecycle | Staff sees only assigned hotel/department scope |
| 6 | Sandbox payments v2, refunds, idempotency, folio ledger and mode separation | All sandbox outcomes reproducible; live guards remain enforced |
| 7 | GUEST booking, identity capture/verification and check-in/check-out | End-to-end guest journey with receptionist approval |
| 8 | AI Core read-only proposals and audit trail | Proposals visible with no side effects |
| 9 | AI controlled actions, approval inbox, low-risk automation and kill switch | No action outside permitted class under tests |
| 10 | Launch hardening: CSP, rate limits, restore drill, load and penetration testing | Launch acceptance criteria signed off |

## Migration guardrails

- Use additive, reversible migrations and rehearse against a database copy before production.
- Do not change or remove existing demo routes or demo data during Phase 1.
- Backfill the existing hotel as Organisation 1 / Hotel 1 and verify row counts.
- Keep deprecated structures in place until later phases and compatibility checks are complete.
- Do not begin phases 2–3 until staging isolation tests and restore procedures are ready.
- Run typecheck, lint, unit tests, end-to-end tests and production build in CI before each phase merges.

## Deferred items and explicit non-decisions

- D10 is not approved: retention period and deletion policy require legal review for the applicable jurisdiction.
- Advanced rate plans and tax calculation are outside V1.
- Email and SMS delivery are deferred behind the notification adapter.
- This document records approved direction; it does not claim that migrations, code changes, builds or database tests have been completed.

## Source document

The detailed 17-page analysis is the source of truth for the current-state audit, entity/table design, permission matrix, security risk register, acceptance criteria and file inventory. This decision record captures the approved decisions and implementation guardrails; it does not replace those detailed sections.
