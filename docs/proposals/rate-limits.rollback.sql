-- ROLLBACK for docs/proposals/rate-limits.sql. Run by hand, only if that file was applied.
--
-- It drops only the objects that file created (two functions and one table). The only
-- data lost is the request counters, which are short-lived by design. Nothing else is
-- touched. Before running it, set RATE_LIMIT_MODE=off in the app (see rate-limits.md)
-- so no code is still calling the functions.

begin;
drop function if exists public.rate_limit_purge(interval);
drop function if exists public.rate_limit_hit(text, integer, integer);
drop table if exists public.rate_limits;
commit;
