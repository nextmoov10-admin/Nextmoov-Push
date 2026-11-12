import type { NextConfig } from "next";

const config: NextConfig = {
  // Tests build the fictional catalogue apart, without touching the live build.
  distDir: process.env.NEXT_PUBLIC_CATALOGUE === "demo" ? ".next-test" : ".next",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    // Images keep their name when replaced: a week of cache, refreshed in the background.
    const assets = [
      { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
    ];
    return [
      { source: "/images/:path*", headers: assets },
      { source: "/clubs/:path*", headers: assets },
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default config;
