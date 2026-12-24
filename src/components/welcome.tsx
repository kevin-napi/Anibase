import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { WELCOME_COOKIE } from "@/lib/welcome";
import { hideWelcome } from "@/lib/welcome-actions";
import { getStops, type Stops } from "@/lib/welcome-data";
import Link from "./quiet-link";
import { RefreshOnReturn } from "./refresh-on-return";
import { Shasho } from "./shasho";

export type Welcomed = { name: string; stops: Stops };

/** Who to welcome, if anyone. The home page works without it. */
export async function loadWelcome(now: Date): Promise<Welcomed | null> {
  try {
    const user = await getCurrentUser();
    if (!user) return null;
    if ((await cookies()).get(WELCOME_COOKIE)?.value === user.id) return null;
    const stops = await getStops(user.id, now);
    return stops && { name: user.name, stops };
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load the welcome", error);
    return null;
  }
}

const STOPS: {
  id: keyof Stops;
  title: string;
  about: string;
  href: string;
  action: string;
}[] = [
  {
    id: "list",
    title: "Bring your list",
    about: "From MyAnimeList or AniList, or start a new one",
    href: "/list/import",
    action: "Import it",
  },
  {
    id: "box",
    title: "Open your daily box",
    about: "Characters to collect, every day",
    href: "/box",
    action: "Open it",
  },
  {
    id: "passport",
    title: "Get your passport",
    about: "Your public profile, with stamps",
    href: "/account/profile",
    action: "Create it",
  },
];

/** Shasho shows new people around. */
export function Welcome({ name, stops }: Welcomed) {
  return (
    <section
      aria-labelledby="welcome"
      className="relative rounded-xl bg-panel p-5 paper-shadow max-md:mt-26 md:pt-6 md:pr-7 md:pb-6 md:pl-62"
    >
      <RefreshOnReturn />
      <Shasho
        mood="waving"
        className="absolute right-4 bottom-full w-28 md:right-auto md:bottom-0 md:left-4 md:w-52"
      />
      <h2
        id="welcome"
        className="font-display text-2xl leading-tight font-extrabold wrap-anywhere md:pr-24 md:text-3xl"
      >
        Welcome aboard, {name}!
      </h2>
      <p className="mt-1 text-muted">
        I&apos;m Shasho, the conductor here. Three stops and you&apos;re all
        set.
      </p>
      <ol className="mt-5 md:grid md:grid-cols-3">
        {STOPS.map(({ id, title, about, href, action }) => (
          <li
            key={id}
            // The line runs on to the next stop.
            className="relative pb-5 pl-11 not-last:before:absolute not-last:before:top-3 not-last:before:left-3 not-last:before:h-full not-last:before:w-1.5 not-last:before:bg-line md:pr-4 md:pb-0 md:pl-0 md:not-last:before:h-1.5 md:not-last:before:w-full"
          >
            <span
              className={`absolute top-0 left-0 grid size-7.5 place-items-center rounded-full border-6 md:relative md:mb-2.5 ${
                stops[id] ? "border-sun bg-sun" : "border-accent bg-panel"
              }`}
            >
              {stops[id] && (
                <svg
                  viewBox="0 0 12 12"
                  aria-hidden
                  className="size-3.5 fill-none stroke-ink stroke-2"
                >
                  <path d="M2 6.5l3 3 5-7" />
                </svg>
              )}
            </span>
            <h3 className="font-semibold">
              {title}
              {stops[id] && <span className="sr-only"> (done)</span>}
            </h3>
            <p className="text-sm text-muted">{about}</p>
            {!stops[id] && (
              <Link
                href={href}
                aria-label={`${title}: ${action.toLowerCase()}`}
                className="mt-1 inline-block py-1 text-sm font-semibold underline hover:text-accent-ink"
              >
                {action}
              </Link>
            )}
          </li>
        ))}
      </ol>
      <form action={hideWelcome} className="md:absolute md:top-3 md:right-5">
        <button className="cursor-pointer py-1 text-sm text-muted underline hover:text-fg">
          Hide this
        </button>
      </form>
    </section>
  );
}
