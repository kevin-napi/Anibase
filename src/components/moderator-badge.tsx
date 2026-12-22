/** Only moderators get one, so nobody can pose as one by copying a name. */
export function ModeratorBadge() {
  return (
    <span className="inline-block rounded-sm bg-sun px-2 py-0.5 text-sm leading-tight font-semibold whitespace-nowrap text-ink">
      Moderator
    </span>
  );
}
