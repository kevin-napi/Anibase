import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { boxDay } from "@/lib/loot";
import { hasOpenedBox } from "@/lib/loot-data";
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
  const isBoxReady = await hasOpenedBox(user.id, boxDay(new Date())).then(
    (opened) => !opened,
    (error) => {
      unstable_rethrow(error); // Next.js signals prerendering with errors.
      console.error("Could not check the daily box", error);
      return false;
    },
  );
  return (
    <div className="flex items-center gap-4">
      <Link
        href="/box"
        className="relative text-sm font-semibold hover:text-accent"
      >
        Daily box
        {isBoxReady && (
          <>
            <span className="absolute -top-0.5 -right-2 size-2 rounded-full bg-accent" />
            <span className="sr-only"> (ready to open)</span>
          </>
        )}
      </Link>
      <Link href="/list" className="text-sm font-semibold hover:text-accent">
        My list
      </Link>
      <Link href="/account" aria-label="Your account" className="rounded-full">
        <Avatar name={user.name} image={user.image} size={36} />
      </Link>
    </div>
  );
}
