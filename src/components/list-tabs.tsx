import Link from "@/components/quiet-link";
import { humanize } from "@/lib/format";
import { LIST_STATUSES, STATUS_LABELS, type ListStatus } from "@/lib/list";
import { listHref, type ListView } from "@/lib/list-view";
import { MEDIA_KINDS } from "@/lib/types";

type Props = {
  view: ListView;
  /** The address of the list. Without it, it's the visitor's own. */
  base?: string;
};

/** Switches a list between anime and manga. */
export function KindTabs({
  view,
  base,
  className = "",
}: Props & { className?: string }) {
  return (
    <nav aria-label="Kind of list" className={`flex gap-2 ${className}`}>
      {MEDIA_KINDS.map((kind) => (
        <Link
          key={kind}
          href={listHref(
            { ...view, kind, status: undefined, q: "", page: 1 },
            base,
          )}
          aria-current={kind === view.kind ? "page" : undefined}
          className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink aria-[current]:border-accent aria-[current]:bg-accent aria-[current]:text-ink"
        >
          {humanize(kind)}
        </Link>
      ))}
    </nav>
  );
}

const SECTIONS = [...LIST_STATUSES, "all"] as const;

/** Watching, completed and so on, with how much is in each. */
export function SectionTabs({
  view,
  base,
  counts,
}: Props & { counts: Partial<Record<ListStatus, number>> }) {
  const all = LIST_STATUSES.reduce((sum, key) => sum + (counts[key] ?? 0), 0);
  return (
    <nav
      aria-label="List sections"
      className="mt-5 flex flex-wrap gap-x-5 border-b border-line sm:gap-x-6"
    >
      {SECTIONS.map((section) => (
        <Link
          key={section}
          href={listHref({ ...view, status: section, page: 1 }, base)}
          aria-current={section === view.status ? "page" : undefined}
          className="-mb-px border-b-2 border-transparent py-2 text-muted hover:text-fg aria-[current]:border-accent aria-[current]:font-semibold aria-[current]:text-fg"
        >
          {section === "all" ? "All" : STATUS_LABELS[view.kind][section]}{" "}
          {section === "all" ? all : (counts[section] ?? 0)}
        </Link>
      ))}
    </nav>
  );
}
