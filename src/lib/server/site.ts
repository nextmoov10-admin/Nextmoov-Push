import "server-only";

/** The public site URL for Stripe return links. Throws rather than building "undefined/...". */
export function siteUrl(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (!url) throw new Error("NEXT_PUBLIC_SITE_URL is missing.");
  return url;
}
