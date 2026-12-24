"use server";

import { cookies } from "next/headers";
import { getCurrentUser } from "./auth";
import { WELCOME_COOKIE } from "./welcome";
import { NEW_DAYS } from "./welcome-data";

/** In a cookie, as nobody sees the card again once they aren't new. */
export async function hideWelcome() {
  const user = await getCurrentUser();
  if (!user) return;
  (await cookies()).set(WELCOME_COOKIE, user.id, {
    httpOnly: true,
    maxAge: NEW_DAYS * 86_400,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
