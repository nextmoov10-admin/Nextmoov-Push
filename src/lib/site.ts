/** Public address of the site, used for canonical links, sharing and the sitemap. */
export const SITE_URL = "https://nextmoov.fr";

/**
 * The site stays out of search engines until the launch: set SITE_INDEXABLE=1 in the
 * environment and rebuild to open the public pages. Player and admin pages never open.
 */
export const INDEXABLE = process.env.SITE_INDEXABLE === "1";
export const publicRobots = INDEXABLE ? { index: true, follow: true } : { index: false, follow: false };
