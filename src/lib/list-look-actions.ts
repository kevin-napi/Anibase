"use server";

import { cookies } from "next/headers";
import { LOOK_COOKIE, parseLook } from "./list-view";

/** For everyone, signed in or not. It says nothing about who they are. */
export async function chooseListLook(form: FormData) {
  (await cookies()).set(LOOK_COOKIE, parseLook(form.get("look")), {
    httpOnly: true,
    maxAge: 365 * 86_400,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
