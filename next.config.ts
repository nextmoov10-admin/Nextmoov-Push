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
    // What the pages may load and where they may send: the site itself, the Supabase project
    // (accounts, pictures of the catalogue) and nothing else. Inline scripts stay allowed, the
    // framework writes some; what this closes is a script or a request towards another host.
    // Pictures may come from any secure host: the admin previews logos found on clubs' sites.
    const supabase = (() => {
      try {
        return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
      } catch {
        return "";
      }
    })();
    const policy = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob:",
      "font-src 'self' data:",
      `connect-src 'self' ${supabase} ${supabase.replace(/^https/, "wss")}`.trim(),
      "frame-src 'none'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    return [
      { source: "/images/:path*", headers: assets },
      { source: "/clubs/:path*", headers: assets },
      // Answers about an account or a payment are never kept by a browser or a proxy.
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Enforced: the whole browser suite passes under it. CSP_ENFORCE=0 at build time goes
          // back to observing (a violation is then only written in the browser's console).
          { key: process.env.CSP_ENFORCE === "0" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", value: policy },
        ],
      },
    ];
  },
};
export default config;
