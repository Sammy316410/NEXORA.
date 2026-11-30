"use server";

import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { supabaseServer } from "@/lib/supabase/server";
import { getHotelAccess, getOrganizationAccess, writeAuditEvent } from "@/lib/tenant-access";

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
  }

  const token = randomBytes(32).toString("hex");
  const { error } = await db().from("tenant_invitations").insert({
    organization_id: organizationId,
    hotel_id: hotelId || null,
    email,
    scope,
    role,
    token_hash: hashToken(token),
    invited_by: user.id,
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });
  if (error) throw new Error("Could not create invitation.");

  await writeAuditEvent({
    organizationId,
    hotelId: hotelId || null,
    actorUserId: user.id,
    actorType: "user",
    action: "tenant.invitation.created",
    resourceType: "tenant_invitation",
    metadata: { email, scope, role },
  });

  // The token is shown once to the inviter. Only its SHA-256 hash is stored.
  redirect("/command/invitations?link=" + encodeURIComponent(token));
}

export async function acceptTenantInvitation(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) redirect("/command/invitations?error=invalid");

  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email || !user.email_confirmed_at) redirect("/login");

  const { data: invitation, error } = await db()
    .from("tenant_invitations")
    .select("*")
    .eq("token_hash", hashToken(token))
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (error || !invitation || invitation.email.toLowerCase() !== user.email.toLowerCase()) {
    redirect("/command/invitations?error=invalid");
  }

  if (invitation.scope === "organization") {
    const { error: membershipError } = await db().from("organization_members").upsert({
      organization_id: invitation.organization_id,
      user_id: user.id,
      role: invitation.role,
    }, { onConflict: "organization_id,user_id", ignoreDuplicates: true });
    if (membershipError) throw new Error("Could not activate organisation membership.");
  } else {
    // The current Workforce profile is one hotel per staff identity. Do not
    // silently move an existing staff account to another property.
    const { data: existingMembership, error: existingMembershipError } = await db()
      .from("hotel_members")
      .select("role")
      .eq("hotel_id", invitation.hotel_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (existingMembershipError) throw new Error("Could not verify the existing hotel membership.");

    const { data: existingStaff, error: staffLookupError } = await db()
      .from("staff")
      .select("id, hotel_id, user_id, role")
      .eq("user_id", user.id)
      .maybeSingle();
    if (staffLookupError) throw new Error("Could not verify the existing staff profile.");
    if (existingStaff && existingStaff.hotel_id !== invitation.hotel_id) {
      throw new Error("This staff account is already assigned to another hotel. Multi-property staff assignments will be enabled when Workforce supports them.");
    }

    const legacyRole = invitation.role === "hotel_manager" || invitation.role === "department_manager"
      ? "manager"
      : invitation.role === "receptionist" ? "front_desk" : "staff";

    if (!existingStaff) {
      const fullName = String(user.user_metadata?.full_name ?? user.email.split("@")[0] ?? "Team member");
      const { data: emailStaff, error: emailLookupError } = await db()
        .from("staff")
        .select("id, hotel_id, user_id")
        .eq("email", user.email)
        .maybeSingle();
      if (emailLookupError) throw new Error("Could not verify the staff email.");
      if (emailStaff) {
        if (emailStaff.hotel_id !== invitation.hotel_id || (emailStaff.user_id && emailStaff.user_id !== user.id)) {
          throw new Error("This email is already linked to a different hotel staff profile.");
        }
        const { error: linkError } = await db().from("staff")
          .update({ user_id: user.id, role: legacyRole, full_name: fullName })
          .eq("id", emailStaff.id);
        if (linkError) throw new Error("Could not link the hotel staff profile.");
      } else {
        const { error: createStaffError } = await db().from("staff").insert({
          hotel_id: invitation.hotel_id,
          user_id: user.id,
          full_name: fullName,
          email: user.email,
          role: legacyRole,
          on_duty: false,
        });
        if (createStaffError) throw new Error("Could not create the hotel staff profile.");
      }
    } else if (!existingMembership) {
      const { error: roleSyncError } = await db().from("staff")
        .update({ role: legacyRole })
        .eq("id", existingStaff.id);
      if (roleSyncError) throw new Error("Could not apply the invited staff role.");
    }

    const { error: membershipError } = await db().from("hotel_members").upsert({
      organization_id: invitation.organization_id,
      hotel_id: invitation.hotel_id,
      user_id: user.id,
      role: invitation.role,
    }, { onConflict: "hotel_id,user_id", ignoreDuplicates: true });
    if (membershipError) throw new Error("Could not activate hotel membership.");
  }

  const { error: acceptedError } = await db()
    .from("tenant_invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invitation.id)
    .is("accepted_at", null);
  if (acceptedError) throw new Error("Membership was added, but invitation confirmation failed.");

  await writeAuditEvent({
    organizationId: invitation.organization_id,
    hotelId: invitation.hotel_id,
    actorUserId: user.id,
    actorType: "user",
    action: "tenant.invitation.accepted",
    resourceType: "tenant_invitation",
    resourceId: invitation.id,
  });
  redirect("/portfolio");
}
