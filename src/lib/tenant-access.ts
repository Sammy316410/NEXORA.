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

/**
 * List only properties visible to the signed-in user. Any organisation member
 * can see properties in that organisation; each destination page separately
 * enforces the role's permissions. Other users need an explicit hotel_members record.
 */
export async function getAccessibleHotels(): Promise<Hotel[]> {
  const supabase = await supabaseServer();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return [];

  const [{ data: organizationMemberships, error: organizationError }, { data: hotelMemberships, error: hotelError }] =
    await Promise.all([
      db().from("organization_members").select("organization_id, role").eq("user_id", user.id),
      db().from("hotel_members").select("hotel_id").eq("user_id", user.id),
    ]);

  if (organizationError || hotelError) return [];
  const organizationIds = (organizationMemberships ?? [])
    .filter((membership) => Boolean(membership.organization_id))
    .map((membership) => membership.organization_id as string);
  const hotelIds = new Set((hotelMemberships ?? []).map((membership) => membership.hotel_id as string));

  const queries = [];
  if (organizationIds.length) {
    queries.push(db().from("hotels").select("*").in("organization_id", organizationIds));
  }
  if (hotelIds.size) {
    queries.push(db().from("hotels").select("*").in("id", [...hotelIds]));
  }
  if (!queries.length) return [];

  const results = await Promise.all(queries);
  if (results.some((result) => result.error)) return [];
  const unique = new Map<string, Hotel>();
  for (const result of results) {
    for (const hotel of (result.data ?? []) as Hotel[]) unique.set(hotel.id, hotel);
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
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
  // Any organisation membership grants property visibility within that organisation.
  // It does not grant operational permissions: each destination/action checks the
  // organisation role and/or explicit hotel role before exposing or changing data.
  if (!hotelRole && !organizationRole) return null;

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
  // Organisation membership grants visibility across the portfolio, but it
  // does not silently grant a property-specific role such as receptionist,
  // housekeeping, or finance staff. Callers that need organisation-level
  // authority must check requireOrganizationAccess separately.
  if (!access || (allowedRoles && (!access.hotelRole || !allowedRoles.includes(access.hotelRole)))) {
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
