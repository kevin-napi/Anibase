import type { Metadata } from "next";

const DEFAULT = {
  url: "/share.png",
  width: 1200,
  height: 630,
  alt: "Anistub: track your anime and manga, and collect the characters",
};

/**
 * What a link to a page looks like in chats and on social media. The title and
 * description are the page's own.
 */
export const sharedAs = (
  picture?: string | null,
): Pick<Metadata, "openGraph" | "twitter"> => ({
  openGraph: {
    siteName: "Anistub",
    type: "website",
    images: picture ?? DEFAULT,
  },
  // Covers and faces are small and upright, ours is wide.
  twitter: { card: picture ? "summary" : "summary_large_image" },
});
