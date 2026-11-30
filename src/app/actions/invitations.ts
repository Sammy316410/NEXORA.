"use server";

import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { supabaseServer } from "@/lib/supabase/server";
import { getHotelAccess, getOrganizationAccess } from "@/lib/tenant-access";

const organizationRoles = ["admin", "executive", "finance_admin", "auditor", "property_manager"] as const;
const hotelRoles = ["hotel_manager", "department_manager", "receptionist", "housekeeping", "maintenance", "service_staff", "finance_staff"] as const;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createTenantInvitation(formData: FormData): Promise<void> {
  const organizationId = String(formData.get("organizationId") ?? "").trim();
  const hotelId = String(formData.get("hotelId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "").trim();
  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const scope = hotelId ? "hotel" : "organization";

  if (!organizationId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/command/invitations?error=invalid");
  }

  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const organizationAccess = await getOrganizationAccess(organizationId);
  const hotelAccess = hotelId ? await getHotelAccess(hotelId) : null;
  if (scope === "organization") {
    if (!organizationAccess || !["owner", "admin"].includes(organizationAccess.role)) {
      redirect("/command/invitations?error=forbidden");
    }
    if (!(organizationRoles as readonly string[]).includes(role)) {
      redirect("/command/invitations?error=role");
    }
  } else {
    if (!hotelAccess || hotelAccess.organizationId !== organizationId) {
      redirect("/command/invitations?error=forbidden");
    }
    const canInvite = ["owner", "admin"].includes(organizationAccess?.role ?? "") ||
      hotelAccess.hotelRole === "hotel_manager";
    if (!canInvite || !(hotelRoles as readonly string[]).includes(role)) {
      redirect("/command/invitations?error=role");
    }
    if (["department_manager", "receptionist", "housekeeping", "maintenance", "service_staff"].includes(role) && !departmentId) {
      redirect("/command/invitations?error=role");
    }
    if (departmentId) {
      const { data: department, error: departmentError } = await db()
        .from("departments")
        .select("id")
        .eq("id", departmentId)
        .eq("hotel_id", hotelId)
        .maybeSingle();
      if (departmentError || !department) redirect("/command/invitations?error=role");
    }
  }

  const token = randomBytes(32).toString("hex");
  const { error } = await db().rpc("nexora_create_tenant_invitation_v2", {
    p_organization_id: organizationId,
    p_hotel_id: hotelId || null,
    p_department_id: departmentId || null,
    p_email: email,
    p_scope: scope,
    p_role: role,
    p_token_hash: hashToken(token),
    p_invited_by: user.id,
  });
  if (error) throw new Error("Could not create invitation. Please check the selected property and your permissions.");

  // The token is shown once to the inviter. Only its SHA-256 hash is stored.
  redirect("/command/invitations?link=" + encodeURIComponent(token));
}

export async function acceptTenantInvitation(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) redirect("/command/invitations?error=invalid");

  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email || !user.email_confirmed_at) redirect("/login");

  // One database transaction locks the invitation, provisions any required
  // legacy staff profile, creates the membership, records the audit event,
  // and marks the invitation accepted. Concurrent clicks cannot double-claim.
  const { error } = await db().rpc("nexora_accept_tenant_invitation", {
    p_token_hash: hashToken(token),
    p_user_id: user.id,
  });
  if (error) {
    const message = error.message || "";
    if (/invalid|expired|email does not match/i.test(message)) {
      redirect("/command/invitations?error=invalid");
    }
    if (/already assigned|different hotel|different staff/i.test(message)) {
      throw new Error("This account is already linked to a different hotel staff profile.");
    }
    throw new Error("We couldn't activate this invitation. Please ask the inviter to issue a new link.");
  }

  redirect("/portfolio");
}
