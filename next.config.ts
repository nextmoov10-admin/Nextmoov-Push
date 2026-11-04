import type { NextConfig } from "next";

const config: NextConfig = {
  // Tests build the fictional catalogue apart, without touching the live build.
  distDir: process.env.NEXT_PUBLIC_CATALOGUE === "demo" ? ".next-test" : ".next",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  devIndicators: false,
};
export default config;
