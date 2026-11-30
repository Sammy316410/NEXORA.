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
