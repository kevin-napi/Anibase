"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { isUserId } from "./messages";
import { parseHandle } from "./profile";
import { isGivenRole, type GivenRole } from "./staff";
import { addStaff, changeRole } from "./staff-data";

// Both check for an owner along with the change itself: see lib/staff-data.ts.

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const BAD_REQUEST = {
  error: "That didn't work. Reload the page and try again.",
};
const FAILED = { error: "That didn't save. Please try again." };

/** Null takes the role away. */
export async function setStaffRole(
  userId: string,
  role: GivenRole | null,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isUserId(userId) || (role !== null && !isGivenRole(role))) {
    return BAD_REQUEST;
  }
  try {
    const error = await changeRole(user.id, userId, role);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not change a role", error);
    return FAILED;
  }
}

export async function addStaffMember(
  username: string,
  role: GivenRole,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (typeof username !== "string" || !isGivenRole(role)) return BAD_REQUEST;
  try {
    // People often type the @ that profiles show. What can't be a username is
    // still up to addStaff, so that only owners hear about it.
    const handle = parseHandle(username.trim().replace(/^@/, "")) ?? "";
    const error = await addStaff(user.id, handle, role);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not give a role", error);
    return FAILED;
  }
}
