import { createHash, timingSafeEqual } from "node:crypto";

// Authentication for the Workpeg bridge (/api/workpeg/actions).
//
// Two settings can hold a secret:
//   NEXORA_BRIDGE_SECRET        the current secret
//   NEXORA_BRIDGE_SECRET_NEXT   optional: the secret being rotated in
// Both are accepted while both are set, so a rotation needs no downtime. See the
// README, "Rotating the bridge secret".
//
// A secret shorter than MIN_BRIDGE_SECRET_LENGTH is never accepted.

type Env = Record<string, string | undefined>;

export const MIN_BRIDGE_SECRET_LENGTH = 32;

const SETTINGS = ["NEXORA_BRIDGE_SECRET", "NEXORA_BRIDGE_SECRET_NEXT"] as const;

export interface BridgeSecrets {
  /** Secrets that may authorise a call: long enough, current one first, no duplicates. */
  accepted: string[];
  /** Names of settings that are set but too short. Names only, never values. */
  tooShort: string[];
}

export function bridgeSecrets(env: Env = process.env): BridgeSecrets {
  const accepted: string[] = [];
  const tooShort: string[] = [];
  for (const name of SETTINGS) {
    const value = env[name]?.trim();
    if (!value) continue;
    if (value.length < MIN_BRIDGE_SECRET_LENGTH) tooShort.push(name);
    else if (!accepted.includes(value)) accepted.push(value);
  }
  return { accepted, tooShort };
}

const digest = (value: string) => createHash("sha256").update(value).digest();

export type BridgeAuth = "ok" | "unauthorized" | "not_configured";

/**
 * Checks an Authorization header against the configured secrets.
 * Both sides are hashed first so the comparison is constant length, and every
 * accepted secret is compared so timing does not reveal which one matched.
 */
export function authorizeBridge(header: string | null, env: Env = process.env): BridgeAuth {
  const { accepted } = bridgeSecrets(env);
  if (accepted.length === 0) return "not_configured";
  const given = digest((header ?? "").replace(/^Bearer\s+/i, "").trim());
  let matched = false;
  for (const secret of accepted) {
    if (timingSafeEqual(given, digest(secret))) matched = true;
  }
  return matched ? "ok" : "unauthorized";
}

/** Configured values shorter than this are not redacted, so ordinary words are not mangled. */
const MIN_REDACTED_LENGTH = 8;

/**
 * Removes configured bridge secrets, and anything that looks like a bearer token,
 * from text that is about to be logged or returned.
 */
export function redactSecrets(text: string, env: Env = process.env): string {
  let out = text;
  for (const name of SETTINGS) {
    const value = env[name]?.trim();
    if (value && value.length >= MIN_REDACTED_LENGTH) out = out.split(value).join("[redacted]");
  }
  return out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]");
}
