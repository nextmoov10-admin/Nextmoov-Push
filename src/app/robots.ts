import type { MetadataRoute } from "next";
import { INDEXABLE, SITE_URL } from "@/lib/site";

/** Closed to every crawler before the launch; afterwards only the public pages are open. */
export default function robots(): MetadataRoute.Robots {
  if (!INDEXABLE) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/app/", "/admin/", "/api/", "/avant/", "/retrait/", "/parent/", "/bienvenue/", "/connexion/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
