import "server-only";
import { db } from "./db";
import { supabaseServer } from "./supabase/server";
import type { Staff } from "./types";

function hotelRoleFor(staff: Staff): string {
  switch (staff.role) {
    case "admin":
      return "hotel_manager";
    case "manager":
      return "department_manager";
    case "front_desk":
      return "receptionist";
    default:
      return "service_staff";
  }
}

/**
 * Start a Supabase Auth session for a staff member we have already identified
 * some other way (Sign in with Workpeg, or the demo launcher). Uses a one-time
 * magic-link token that never leaves the server.
 *
 * Also ensures the authenticated user has a property membership. Existing
 * membership roles are preserved so a manager's configured permissions are
 * not overwritten on every login.
 */
export async function startStaffSessionFor(staff: Staff): Promise<void> {
  const admin = db().auth.admin;

  let userId = staff.user_id;
  if (!userId) {
    const created = await admin.createUser({
      email: staff.email,
      email_confirm: true,
      user_metadata: { full_name: staff.full_name },
    });
    if (created.error || !created.data.user) {
      throw new Error(`Could not create a login for ${staff.email}: ${created.error?.message}`);
    }
    userId = created.data.user.id;
    const { error: staffUpdateError } = await db()
      .from("staff")
      .update({ user_id: userId })
      .eq("id", staff.id);
    if (staffUpdateError) throw new Error(`Could not link the staff login: ${staffUpdateError.message}`);
  }

  const { data: hotel, error: hotelError } = await db()
    .from("hotels")
    .select("organization_id")
    .eq("id", staff.hotel_id)
    .single();
  if (hotelError || !hotel?.organization_id) {
    throw new Error(`Could not resolve the staff member's hotel organisation: ${hotelError?.message ?? "organisation missing"}`);
  }

  const { error: membershipError } = await db()
    .from("hotel_members")
    .upsert(
      {
        organization_id: hotel.organization_id,
        hotel_id: staff.hotel_id,
        user_id: userId,
        role: hotelRoleFor(staff),
      },
      { onConflict: "hotel_id,user_id", ignoreDuplicates: true },
    );
  if (membershipError) {
    throw new Error(`Could not establish the staff property membership: ${membershipError.message}`);
  }

  const link = await admin.generateLink({ type: "magiclink", email: staff.email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) {
    throw new Error(`Could not start a session: ${link.error?.message ?? "no token"}`);
  }

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (error) throw new Error(`Could not start a session: ${error.message}`);

  const { error: lastSeenError } = await db()
    .from("staff")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", staff.id);
  if (lastSeenError) throw new Error(`Could not update staff activity: ${lastSeenError.message}`);
}
