import { timingSafeEqual } from "node:crypto";
import { runAiAutomationWorker } from "@/lib/ai/worker";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const supplied = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  if (!authorised(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runAiAutomationWorker(10);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("[ai-worker-route] worker run failed", error);
    return Response.json(
      { ok: false, error: "AI worker run failed. Check server logs." },
      { status: 500 },
    );
  }
}
