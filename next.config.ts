import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Room for one uploaded picture: see MAX_IMAGE_BYTES in lib/image-file.ts.
    serverActions: { bodySizeLimit: "3mb" },
  },
  images: {
    // AniList's CDN already serves sized images, and re-encoding every poster
    // would burn through a host's image optimization quota.
    unoptimized: true,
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
