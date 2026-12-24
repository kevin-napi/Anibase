import type { FoundProfile } from "@/lib/friend-data";
import { pictureUrls } from "@/lib/profile-data";
import { Avatar } from "./avatar";
import Link from "./quiet-link";

/** People's public profiles, as links with their pictures. */
export async function UserTiles({ people }: { people: FoundProfile[] }) {
  const pictures = await pictureUrls(people).catch((error) => {
    console.error("Could not load people's pictures", error);
    return [];
  });
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {people.map(({ handle, name }, index) => (
        <li
          key={handle}
          className="group relative flex items-center gap-3 rounded-lg bg-panel p-4 shadow-[0_3px_0_var(--color-line)]"
        >
          <Avatar name={name} image={pictures[index] ?? null} size={48} />
          <div className="min-w-0">
            <h3 className="truncate font-semibold">
              <Link
                href={`/u/${handle}`}
                className="after:absolute after:inset-0 group-hover:text-accent-ink"
              >
                {name}
              </Link>
            </h3>
            <p className="truncate text-sm text-muted">@{handle}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
