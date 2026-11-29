// Turns a browser's CSP violation report into short, safe log lines.
//
// What is kept: the disposition, the directive, the blocked ORIGIN (never a path or
// query) and the FIRST path segment of the page. Guest links carry a secret token in
// the path (/g/<token>), and reports can carry other URLs, so none of that is logged.

const MAX_LINES = 5;

function clip(value: unknown, max = 100): string {
  return (typeof value === "string" ? value : "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const KEYWORDS = /^(inline|eval|self|wasm-eval|trusted-types-policy|trusted-types-sink)$/;

function blockedOrigin(value: unknown): string {
  const raw = clip(value, 300);
  if (!raw) return "";
  if (KEYWORDS.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol === "data:" || url.protocol === "blob:") return url.protocol.slice(0, -1);
    return url.origin === "null" ? "other" : url.origin;
  } catch {
    return "other";
  }
}

function firstSegment(value: unknown): string {
  try {
    const segment = new URL(clip(value, 300)).pathname.split("/")[1] ?? "";
    return `/${clip(segment, 20)}`;
  } catch {
    return "";
  }
}

function describe(record: Record<string, unknown>): string | null {
  const directive = clip(
    record["effective-directive"] ?? record.effectiveDirective ?? record["violated-directive"] ?? record.violatedDirective,
    60,
  ).split(" ")[0];
  if (!directive) return null;
  const blocked = blockedOrigin(record["blocked-uri"] ?? record.blockedURL ?? record.blockedURI);
  const page = firstSegment(record["document-uri"] ?? record.documentURL ?? record.documentURI);
  const disposition = clip(record.disposition, 10) || "report";
  return `${disposition} ${directive} blocked=${blocked || "-"} page=${page || "-"}`;
}

/**
 * Accepts the legacy format ({"csp-report": {...}}) and the Reporting API format
 * ([{type: "csp-violation", body: {...}}]). Anything else, or invalid JSON, gives [].
 */
export function summarizeCspReport(raw: string): string[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const records: Record<string, unknown>[] = [];
  if (Array.isArray(data)) {
    for (const entry of data) {
      if (isRecord(entry) && entry.type === "csp-violation" && isRecord(entry.body)) records.push(entry.body);
    }
  } else if (isRecord(data) && isRecord(data["csp-report"])) {
    records.push(data["csp-report"]);
  }
  return records
    .slice(0, MAX_LINES)
    .map(describe)
    .filter((line): line is string => line !== null);
}
