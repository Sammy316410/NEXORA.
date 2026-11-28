import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { homeFor } from "@/lib/auth";
import { demoModeEnabled } from "@/lib/demo";
import { startStaffSessionFor } from "@/lib/staff-session";
import type { Staff } from "@/lib/types";

// Demo launcher only (NEXORA_DEMO_MODE=true, and in production also
// NEXORA_ALLOW_DEMO_IN_PRODUCTION=true): one tap opens the staff app as a
// seeded staff member, so the judging demo doesn't stall on typing passwords.
export async function GET(request: NextRequest) {
  if (!demoModeEnabled()) redirect("/login");
  const who = (request.nextUrl.searchParams.get("as") ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const { data } = await db().from("staff").select("*").eq("email", `${who}@ambercoast.demo`).maybeSingle();
  if (!data) redirect("/login?error=demo_user");
  const staff = data as Staff;
  await startStaffSessionFor(staff);
  redirect(homeFor(staff));
}
