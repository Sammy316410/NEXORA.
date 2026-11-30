"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { supabaseServer } from "@/lib/supabase/server";
import { getAccessibleHotels, getOrganizationAccess, writeAuditEvent } from "@/lib/tenant-access";

function slugPart(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "hotel";
}

export async function registerOwnerAccount(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || password.length < 8) redirect("/register?error=details");

  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error || !data.user) redirect("/register?error=signup");

  if (!data.session) {
    // Email confirmation is enabled. No tenant is created until the user
    // verifies the address and signs in, preventing unverified ownership.
    redirect("/login?error=confirm_email");
  }
  redirect("/onboarding");
}

export async function completeOwnerOnboarding(formData: FormData): Promise<void> {
  const hotelName = String(formData.get("hotelName") ?? "").trim();
  const organizationName = String(formData.get("organizationName") ?? "").trim() || hotelName;
  const shortName = String(formData.get("shortName") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const timezone = String(formData.get("timezone") ?? "Africa/Lagos").trim();
  const currency = String(formData.get("currency") ?? "NGN").trim().toUpperCase();

  if (hotelName.length < 2 || hotelName.length > 100 ||
      organizationName.length < 2 || organizationName.length > 100 ||
      shortName.length > 32 || address.length > 200 ||
      !/^[A-Z]{3}$/.test(currency) || timezone.length > 64) {
    redirect("/onboarding?error=details");
  }

  const supabase = await supabaseServer();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || !user.email_confirmed_at) redirect("/login");

  const existingHotels = await getAccessibleHotels();
  if (existingHotels.length) redirect("/portfolio");

  const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
  const organizationSlug = `${slugPart(organizationName)}-${suffix}`;
  const hotelSlug = `${slugPart(hotelName)}-${suffix}`;
  const { data, error } = await db().rpc("nexora_create_organization_with_hotel", {
    p_user_id: user.id,
    p_organization_name: organizationName,
    p_organization_slug: organizationSlug,
    p_hotel_name: hotelName,
    p_hotel_slug: hotelSlug,
    p_short_name: shortName || hotelName.slice(0, 32),
    p_address: address || null,
    p_timezone: timezone,
    p_currency: currency,
  });
  if (error || !data?.[0]?.hotel_id) {
    throw new Error("We couldn't create your hotel workspace. Please try again.");
  }

  await writeAuditEvent({
    organizationId: data[0].organization_id,
    hotelId: data[0].hotel_id,
    actorUserId: user.id,
    actorType: "user",
    action: "organization.owner_onboarded",
    resourceType: "hotel",
    resourceId: data[0].hotel_id,
    metadata: { hotelName, organizationName },
  });
  redirect("/portfolio");
}


export async function addHotelToOrganization(formData: FormData): Promise<void> {
  const organizationId = String(formData.get("organizationId") ?? "").trim();
  const hotelName = String(formData.get("hotelName") ?? "").trim();
  const shortName = String(formData.get("shortName") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const timezone = String(formData.get("timezone") ?? "Africa/Lagos").trim();
  const currency = String(formData.get("currency") ?? "NGN").trim().toUpperCase();

  if (!organizationId || hotelName.length < 2 || hotelName.length > 100 ||
      shortName.length > 32 || address.length > 200 ||
      !/^[A-Z]{3}$/.test(currency) || timezone.length > 64) {
    redirect("/portfolio/add?error=details");
  }

  const supabase = await supabaseServer();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const access = await getOrganizationAccess(organizationId);
  if (!access || !["owner", "admin"].includes(access.role)) redirect("/portfolio");

  const slug = `${slugPart(hotelName)}-${randomUUID().replace(/-/g, "").slice(0, 10)}`;
  const { data: hotelId, error } = await db().rpc("nexora_add_hotel_to_organization", {
    p_user_id: user.id,
    p_organization_id: organizationId,
    p_hotel_name: hotelName,
    p_hotel_slug: slug,
    p_short_name: shortName || hotelName.slice(0, 32),
    p_address: address || null,
    p_timezone: timezone,
    p_currency: currency,
  });
  if (error || !hotelId) throw new Error("We couldn't add this property. Please try again.");

  await writeAuditEvent({
    organizationId,
    hotelId,
    actorUserId: user.id,
    actorType: "user",
    action: "organization.hotel_added",
    resourceType: "hotel",
    resourceId: hotelId,
    metadata: { hotelName },
  });
  redirect("/portfolio");
}
