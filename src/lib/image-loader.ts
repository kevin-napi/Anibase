/**
 * Picks the size of a picture from AniList: its covers come 100, 230 and 460
 * pixels wide and its portraits 100 and 230. These widths are in next.config.ts
 * too. All other pictures only have one size.
 */
export default function imageLoader({
  src,
  width,
}: {
  src: string;
  width: number;
}): string {
  if (!src.startsWith("https://s4.anilist.co/")) return src;
  if (width <= 100) {
    return src
      .replace(/\/cover\/(large|medium)\//, "/cover/small/")
      .replace(/\/(character|staff)\/large\//, "/$1/medium/");
  }
  return width <= 230 ? src.replace("/cover/large/", "/cover/medium/") : src;
}
