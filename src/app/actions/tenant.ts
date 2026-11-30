"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getHotelAccess } from "@/lib/tenant-access";

const ACTIVE_HOTEL_COOKIE = "nexora_active_hotel";

export async function selectHotel(formData: FormData): Promise<void> {
  const hotelId = String(formData.get("hotelId") ?? "").trim();
  if (!hotelId) redirect("/portfolio");

  // Verify the signed-in user can access this exact property before storing it.
  const access = await getHotelAccess(hotelId);
  if (!access) redirect("/portfolio");

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_HOTEL_COOKIE, hotelId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  // Finance administrators and auditors land directly in their read-focused
  // ledger rather than the operational COMMAND workspace.
  if (["finance_admin", "auditor"].includes(access.organizationRole ?? "") || access.hotelRole === "finance_staff") {
    redirect("/command/payments");
  }
  redirect("/command");
}
