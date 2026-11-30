import type { MetadataRoute } from "next";
import { legalPages } from "@/lib/legal";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/decouvrir/`, changeFrequency: "daily", priority: 0.8 },
    ...legalPages.filter((page) => !page.href.includes("#")).map((page) => ({ url: `${SITE_URL}${page.href}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
