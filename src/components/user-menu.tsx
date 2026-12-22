import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { Avatar } from "./avatar";

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link
        href="/sign-in"
        className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-ink hover:bg-paper"
      >
        Sign in
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-4">
      <Link href="/list" className="text-sm font-semibold hover:text-accent">
        My list
      </Link>
      <Link href="/account" aria-label="Your account" className="rounded-full">
        <Avatar name={user.name} image={user.image} size={36} />
      </Link>
    </div>
  );
}
