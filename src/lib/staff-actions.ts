"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { isUserId } from "./messages";
import { parseHandle } from "./profile";
import { getStaffRole } from "./report-data";
import { isGivenRole, type GivenRole } from "./staff";
import {
  addStaff,
  allowUploads,
  changeRole,
  stopUploads,
} from "./staff-data";

// The change itself checks for an owner again, as that waits for its turn: see
// lib/staff-data.ts. Checked here too, so nobody else makes others wait.

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const BAD_REQUEST = {
  error: "That didn't work. Reload the page and try again.",
};
const NOT_OWNER = { error: "Only owners can do that." };
const FAILED = { error: "That didn't save. Please try again." };

/** People often type the @ that profiles show. */
const readHandle = (username: string) =>
  parseHandle(username.trim().replace(/^@/, "")) ?? "";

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
    if ((await getStaffRole(user.id)) !== "owner") return NOT_OWNER;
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
    if ((await getStaffRole(user.id)) !== "owner") return NOT_OWNER;
    const error = await addStaff(user.id, readHandle(username), role);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not give a role", error);
    return FAILED;
  }
}

/** Lets someone upload pictures. */
export async function allowUploader(
  username: string,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (typeof username !== "string") return BAD_REQUEST;
  try {
    if ((await getStaffRole(user.id)) !== "owner") return NOT_OWNER;
    const error = await allowUploads(user.id, readHandle(username));
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not let someone upload", error);
    return FAILED;
  }
}

export async function stopUploader(
  userId: string,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isUserId(userId)) return BAD_REQUEST;
  try {
    if ((await getStaffRole(user.id)) !== "owner") return NOT_OWNER;
    const error = await stopUploads(user.id, userId);
    if (error) return { error };
    refresh();
    return {};
  } catch (error) {
    console.error("Could not stop someone's uploads", error);
    return FAILED;
  }
}
