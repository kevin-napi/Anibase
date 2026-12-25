import Link from "next/link";
import { banLength, banName, type BanLength, type CurrentBan } from "@/lib/ban";
import { BanForm } from "./ban-form";

type Props = {
  name: string | null;
  current: CurrentBan | null;
  ban: (length: BanLength, reason: string) => Promise<{ error?: string }>;
};

/** For banning someone who deleted their account, by the logins it had. */
export function BanLeaver({ name, current, ban }: Props) {
  return (
    <>
      <p>
        <Link href="/moderation" className="underline hover:text-accent-ink">
          Moderation
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold wrap-anywhere">
        Ban {name ?? "someone without a profile"}
      </h1>
      <p className="mt-4 mb-8 max-w-prose">
        They deleted their account. If they sign up again with the same login,
        the ban applies to the new account too.
      </p>
      {current && (
        <p className="mb-8 wrap-anywhere">
          <span className="font-semibold">
            {banName(current)} {banLength(current)}.
          </span>{" "}
          {current.reason}
        </p>
      )}
      <BanForm
        key={String(current?.until)}
        ban={ban}
        isBanned={current !== null && !current.isMute}
      />
    </>
  );
}
