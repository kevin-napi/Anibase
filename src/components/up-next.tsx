import { accentStyle } from "@/lib/accent";
import { smallCover } from "@/lib/image-sizes";
import type { UpNextItem } from "@/lib/up-next";
import { HomeSection } from "./home-section";
import Link from "./quiet-link";
import { SteadyList } from "./steady-list";
import { StubButton } from "./stub-button";
import { CutImage } from "./ticket";

type Props = {
  /** Comes later than the page. */
  items: Promise<UpNextItem[]>;
};

/** The next episodes of what the visitor is watching, to tear off. */
export async function UpNext({ items }: Props) {
  const shown = await items;
  if (shown.length === 0) return null;
  return (
    // Below the clouds, unless Shasho's welcome is there already.
    <div className="first:pt-10 sm:first:pt-13">
      <HomeSection title="Up next" href="/list?status=watching" more="My list">
        <SteadyList
          order={shown.map(({ id, episode }) => `${id}:${episode}`).join()}
          className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {shown.map((item) => (
            <Ticket key={item.id} item={item} />
          ))}
        </SteadyList>
      </HomeSection>
    </div>
  );
}

function Ticket({ item }: { item: UpNextItem }) {
  const { id, title, cover, episode, watched, isNew, label } = item;
  return (
    <li
      className="ticket-wide group relative flex h-21 max-sm:nth-[n+4]:hidden"
      style={accentStyle(cover.color)}
    >
      <div className="ticket-body relative flex min-w-0 flex-1 overflow-hidden rounded-l-lg bg-panel">
        <CutImage
          src={cover.extraLarge}
          color={cover.color}
          sizes={smallCover("72px")}
          className="w-17"
        />
        <div className="min-w-0 flex-1 self-center pr-3 pl-2">
          <h3>
            <Link
              href={`/anime/${id}`}
              title={title}
              className="line-clamp-2 font-display leading-tight font-bold wrap-anywhere group-hover:text-accent-ink after:absolute after:inset-0"
            >
              {title}
            </Link>
          </h3>
          {isNew ? (
            <p className="mt-1 w-fit rounded bg-sun px-1.5 text-xs leading-5 font-bold text-ink">
              New episode
            </p>
          ) : (
            <p className="truncate text-sm text-muted">{label}</p>
          )}
        </div>
        {watched !== null && watched > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-line">
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{ width: `${watched * 100}%` }}
            />
          </div>
        )}
      </div>
      <StubButton
        kind="anime"
        mediaId={id}
        title={title}
        action="next"
        from={episode - 1}
        label={`Episode ${episode} of ${title}: tear off when watched`}
      >
        Episode
        <span className="font-display text-xl leading-none font-extrabold">
          {episode}
        </span>
      </StubButton>
    </li>
  );
}
