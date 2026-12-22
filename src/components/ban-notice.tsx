import { banMessage, type Ban } from "@/lib/ban";

/** Stands where someone who's banned would otherwise write. */
export function BanNotice({ ban }: { ban: Ban }) {
  return (
    <p className="max-w-prose rounded-lg border-l-4 border-sun bg-panel p-4 wrap-anywhere">
      {banMessage(ban)}
    </p>
  );
}
