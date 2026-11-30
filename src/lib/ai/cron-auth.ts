import "server-only";
import { timingSafeEqual } from "node:crypto";

export function isCronAuthorized(authorization: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret) return false;
  const expected = `Bearer ${secret}`;
  const suppliedBytes = Buffer.from(authorization ?? "");
  const expectedBytes = Buffer.from(expected);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}
