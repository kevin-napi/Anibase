import type { MetadataRoute } from "next";

/**
 * What search engines may visit. AniList answers 30 requests a minute for the
 * whole site, so they stay out of pages that come in endless variations.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: [
        // Only of use to whoever is signed in, or not a page.
        "/account",
        "/api/",
        "/box",
        "/discord/",
        "/friends",
        "/list",
        "/messages",
        "/moderation",
        "/notifications",
        "/sign-in",
        // Every search and filter asks AniList something else.
        "/find",
        "/lineup",
        "/forum/search",
        "/users",
        "/search?",
        "/anime?",
        "/manga?",
        "/anime/*?",
        "/manga/*?",
        "/top?",
        "/top/*?",
        // Each page and way to sort of everyone's list.
        "/u/*/list",
        // A different anime or manga every time.
        "/anime/surprise",
        "/manga/surprise",
        // Tens of thousands of these, that all link to each other.
        "/character/",
        "/characters",
        "/voice-actor/",
        "/voice-actors",
        "/company/",
        "/companies",
      ],
      // In seconds. Google ignores this, others don't.
      crawlDelay: 10,
    },
  };
}
