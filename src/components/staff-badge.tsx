import type { StaffRole } from "@/lib/staff";

const SHAPE =
  "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-sm leading-tight font-semibold whitespace-nowrap";

/** Only staff get one, so nobody can pose as them by copying a name. */
export function StaffBadge({ role }: { role: StaffRole }) {
  if (role === "moderator") {
    return <span className={`${SHAPE} bg-sun text-ink`}>Moderator</span>;
  }
  if (role === "admin") {
    // Not the accent, which can be an anime's own color.
    return <span className={`${SHAPE} bg-[#6fcbf6] text-ink`}>Admin</span>;
  }
  return (
    <span className={`${SHAPE} bg-ink text-sun ring-1 ring-sun ring-inset`}>
      <svg viewBox="0 0 20 16" aria-hidden className="h-3 fill-current">
        <path d="M2 13 0 3l5.500 4L10 0l4.500 7L20 3l-2 10zM2 14h16v2H2z" />
      </svg>
      Owner
    </span>
  );
}
