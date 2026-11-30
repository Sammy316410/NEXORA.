import { db } from "@/lib/db";
import { demoModeEnabled } from "@/lib/demo";
import { workpegConfig } from "@/lib/workpeg";
import { mobile } from "@/lib/mobile-auth";

// GET: public sign-in configuration. Do not guess a tenant before the user
// authenticates; the login response returns the exact hotel for that staff user.
export async function GET() {
  return mobile(async () => {
    let hotel = { name: "NEXORA", shortName: "NEXORA" };
    const slug = process.env.NEXORA_HOTEL_SLUG?.trim();
    if (slug) {
      const { data, error } = await db().from("hotels").select("name, short_name").eq("slug", slug).maybeSingle();
      if (error) throw new Error("The configured mobile hotel could not be loaded.");
      if (data) hotel = { name: data.name, shortName: data.short_name };
    }
    return {
      hotel,
      demo: demoModeEnabled(),
      workpegSignIn: workpegConfig().signInEnabled,
    };
  });
}
