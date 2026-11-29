import { summarizeCspReport } from "@/lib/csp-report";

// Receives Content-Security-Policy violation reports from browsers (see next.config.ts).
// It is unauthenticated by nature, so it keeps to the least it can do: read a small body,
// write at most a few short log lines (src/lib/csp-report.ts removes tokens and paths),
// and touch no database. Rate limiting is a separate, pending Phase 0 item.

const MAX_BYTES = 10_000;

async function readCapped(request: Request, max: number): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return new Response(null, { status: 413 });
  let text: string | null;
  try {
    text = await readCapped(request, MAX_BYTES);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (text === null) return new Response(null, { status: 413 });
  for (const line of summarizeCspReport(text)) console.warn("[csp-report]", line);
  return new Response(null, { status: 204 });
}
