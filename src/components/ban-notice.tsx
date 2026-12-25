import { banMessage, type CurrentBan } from "@/lib/ban";

/** Stands where someone who's banned or muted would otherwise write. */
export function BanNotice({ ban }: { ban: CurrentBan }) {
  return (
    <p className="max-w-prose rounded-lg border-l-4 border-sun bg-panel p-4 wrap-anywhere">
      {banMessage(ban)}
    </p>
  );
}
