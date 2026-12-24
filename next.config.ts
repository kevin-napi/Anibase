import type { NextConfig } from "next";
import { OLD_SEARCHES } from "./src/lib/search.ts";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Room for one uploaded picture: see MAX_IMAGE_BYTES in lib/image-file.ts.
    serverActions: { bodySizeLimit: "3mb" },
  },
  redirects: async () => OLD_SEARCHES,
  headers: async () => [
    {
      // The images route sets its own.
      source: "/((?!api/images/).*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // No other site may show ours in a frame.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      ],
    },
  ],
  images: {
    // AniList's CDN already serves sized images, and re-encoding every poster
    // would burn through a host's image optimization quota.
    // Without "custom", /_next/image would still serve copies of any picture on
    // the site, which would stay after a moderator removes it.
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    imageSizes: [100, 230],
    deviceSizes: [460],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
