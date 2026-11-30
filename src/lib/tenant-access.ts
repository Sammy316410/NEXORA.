import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "./db";
import { supabaseServer } from "./supabase/server";
import type { Hotel } from "./types";

export type OrganizationRole =
  | "owner"
  | "admin"
  | "executive"
  | "finance_admin"
  | "auditor"
  | "property_manager";

export type HotelRole =
  | "hotel_manager"
  | "department_manager"
  | "receptionist"
  | "housekeeping"
  | "maintenance"
  | "service_staff"
  | "finance_staff";


export type OrganizationAccess = {
  userId: string;
  organizationId: string;
  role: OrganizationRole;
};

/** Resolve organisation-level access without granting access from hotel membership alone. */
export async function getOrganizationAccess(
  organizationId: string,
): Promise<OrganizationAccess | null> {
  if (!organizationId) return null;

  const supabase = await supabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return null;

  const { data, error } = await db()
    .from("organization_members")
    .select("organization_id, user_id, role")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return null;
  return {
    userId: user.id,
    organizationId: data.organization_id,
    role: data.role as OrganizationRole,
  };
}

export async function requireOrganizationAccess(
  organizationId: string,
  allowedRoles?: readonly OrganizationRole[],
): Promise<OrganizationAccess> {
  const access = await getOrganizationAccess(organizationId);
  if (!access || (allowedRoles && !allowedRoles.includes(access.role))) {
    redirect("/login");
  }
  return access;
}

export type PlatformRole = "super_admin" | "support";

export type TenantAccess = {
  userId: string;
  organizationId: string;
  hotelId: string;
  organizationRole: OrganizationRole | null;
  hotelRole: HotelRole | null;
};

/**
 * Resolve a user's access to one explicitly selected hotel.
 * Never infer a tenant from the first hotel or a default slug.
 */
export async function getHotelAccess(hotelId: string): Promise<TenantAccess | null> {
  if (!hotelId) return null;

  const supabase = await supabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return null;

  const { data: hotel, error: hotelError } = await db()
    .from("hotels")
    .select("id, organization_id")
    .eq("id", hotelId)
    .maybeSingle();
  if (hotelError || !hotel?.organization_id) return null;

  const [{ data: membership, error: membershipError }, { data: organizationMembership, error: organizationError }] =
    await Promise.all([
      db()
        .from("hotel_members")
        .select("role")
        .eq("hotel_id", hotelId)
        .eq("user_id", user.id)
        .maybeSingle(),
      db()
        .from("organization_members")
        .select("role")
        .eq("organization_id", hotel.organization_id)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

  if (membershipError || organizationError) return null;
  const organizationRole = (organizationMembership?.role as OrganizationRole | undefined) ?? null;
  const hotelRole = (membership?.role as HotelRole | undefined) ?? null;
  const organizationWideManager = ["owner", "admin", "executive"].includes(organizationRole ?? "");

  // Organisation leaders can switch between every hotel in their organisation.
  // Other roles require an explicit property membership.
  if (!hotelRole && !organizationWideManager) return null;

  return {
    userId: user.id,
    organizationId: hotel.organization_id,
    hotelId,
    organizationRole,
    hotelRole,
  };
}

export async function requireHotelAccess(
  hotelId: string,
  allowedRoles?: readonly HotelRole[],
): Promise<TenantAccess> {
  const access = await getHotelAccess(hotelId);
  const organizationWideManager =
    access && ["owner", "admin", "executive"].includes(access.organizationRole ?? "");
  if (!access || (allowedRoles && !organizationWideManager && (!access.hotelRole || !allowedRoles.includes(access.hotelRole)))) {
    redirect("/login");
  }
  return access;
}

/**
 * Platform access is deliberately separate from hotel membership.
 * A platform account is valid only when explicitly registered and active.
 */
export type PlatformAccess = { userId: string; role: PlatformRole };

export const getPlatformAccess = cache(async (): Promise<PlatformAccess | null> => {
  const supabase = await supabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return null;

  const { data, error } = await db()
    .from("platform_admins")
    .select("role, active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data || !data.active) return null;
  return { userId: user.id, role: data.role as PlatformRole };
});

export async function requirePlatformAdmin(
  allowedRoles: readonly PlatformRole[] = ["super_admin"],
): Promise<PlatformAccess> {
  const access = await getPlatformAccess();
  if (!access || !allowedRoles.includes(access.role)) redirect("/login");
  return access;
}

/** Write a structured audit event after the caller has authorised the action. */
export async function writeAuditEvent(input: {
  organizationId?: string | null;
  hotelId?: string | null;
  actorUserId?: string | null;
  actorType: "user" | "guest" | "system" | "nexora_ai" | "platform_admin";
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome?: "success" | "denied" | "failure";
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await db().from("audit_logs").insert({
    organization_id: input.organizationId ?? null,
    hotel_id: input.hotelId ?? null,
    actor_user_id: input.actorUserId ?? null,
    actor_type: input.actorType,
    action: input.action,
    resource_type: input.resourceType,
    resource_id: input.resourceId ?? null,
    outcome: input.outcome ?? "success",
    metadata: input.metadata ?? {},
  });
  if (error) throw new Error(`Could not write audit event: ${error.message}`);
}
