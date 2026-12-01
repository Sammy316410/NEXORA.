import { isCronAuthorized } from "@/lib/ai/cron-auth";
import { runAiAutomationWorker } from "@/lib/ai/worker";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"))) {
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
