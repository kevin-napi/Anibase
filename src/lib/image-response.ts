/** An uploaded picture, sent so that it can only ever be a picture. */
export const imageResponse = (
  { type, data }: { type: string; data: Uint8Array },
  isPublic: boolean,
) =>
  new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      // An hour at the host, so a removed picture is gone soon after.
      "Cache-Control": isPublic
        ? "public, max-age=3600, s-maxage=3600"
        : "private, no-store",
      // However a file is made, browsers may only ever show it as a picture.
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
