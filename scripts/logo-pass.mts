// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/logo-pass.mts [--apply] [--limit N] [--new]
// Logos of the clubs of the Réseau (2026-12-01). Two steps, no AI, no cost:
//  1. a club whose site already gave a logo address (scraped_clubs.logo_url): the logo is stored;
//  2. a club with a site and no logo yet: its home page is read once (robots.txt respected), then the same.
// Never overwrites a logo already set. Without --apply it only counts.
import { randomUUID } from "node:crypto";
import { crawlSite } from "../../scraper/src/crawl.mjs";
import { everyRow, getAdmin } from "../src/lib/server/admin";
import { fetchPublic, publicUrl } from "../src/lib/server/findings";

const apply = process.argv.includes("--apply");
const limit = Number(process.argv[process.argv.indexOf("--limit") + 1]) || Infinity;
const admin = getAdmin();

type Row = { club_key: string; name: string; site: string; host: string | null; logo_url: string | null; status: string; country: string };
const clubs = await everyRow<Row>((from, to) => admin.from("scraped_clubs").select("club_key,name,site,host,logo_url,status,country").order("club_key").range(from, to));
const content = await everyRow<{ id: string; data: Record<string, unknown> }>((from, to) => admin.from("content_items").select("id,data").eq("kind", "club").order("id").range(from, to));
const club = new Map(content.map((r) => [r.id, r.data]));
// --new: only the sites never read for a logo (status « queued ») and the logos already found, to skip the sites that gave none.
const onlyNew = process.argv.includes("--new");
const todo = clubs.filter((c) => club.has(c.club_key) && !club.get(c.club_key)?.logo && (c.logo_url || c.host) && (!onlyNew || c.logo_url || c.status === "queued")).slice(0, limit);
const known = todo.filter((c) => c.logo_url);
console.log(`sans logo, dans le Réseau : ${todo.length} (logo déjà trouvé : ${known.length}, à chercher sur l’accueil : ${todo.length - known.length})`);
if (!apply) process.exit(0);

async function storeLogo(url: URL, clubKey: string): Promise<string | null> {
  const response = await fetchPublic(url, { headers: { "user-agent": "NextMoveBot/1.0 (+https://nextmoov.fr)" } });
  if (!response?.ok || !/^image\//i.test(response.headers.get("content-type") ?? "")) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 5_000_000) return null;
  const { default: sharp } = await import("sharp");
  const image = sharp(bytes, { limitInputPixels: 25_000_000 });
  const meta = await image.metadata();
  if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < 32) return null;
  const webp = await image.resize(192, 192, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } }).webp({ quality: 82 }).toBuffer();
  const path = `clubs/${clubKey}-${randomUUID().slice(0, 8)}.webp`;
  const { error } = await admin.storage.from("content").upload(path, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw error;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/content/${path}`;
}

const stats = { stored: 0, noLogo: 0, unreadable: 0, failed: 0 };
let next = 0;
async function work() {
  while (next < todo.length) {
    const c = todo[next++];
    try {
      let address = c.logo_url;
      if (!address) {
        const site = publicUrl(c.site);
        if (!site) { stats.unreadable++; continue; }
        // One page: the home page. Robots.txt and the polite delay are the engine's own.
        const read = await Promise.race([
          crawlSite(site.href, { maxPages: 1, delay: 800 }),
          new Promise<{ logo_url: null }>((resolve) => setTimeout(() => resolve({ logo_url: null }), 45_000)),
        ]);
        address = read.logo_url;
        if (address) await admin.from("scraped_clubs").update({ logo_url: address }).eq("club_key", c.club_key);
      }
      const url = publicUrl(address);
      if (!url) { stats.noLogo++; continue; }
      const stored = await Promise.race([storeLogo(url, c.club_key).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 45_000))]);
      if (!stored) { stats.failed++; continue; }
      const { error } = await admin.from("content_items").update({ data: { ...club.get(c.club_key), logo: stored }, updated_at: new Date().toISOString() }).eq("kind", "club").eq("id", c.club_key);
      if (error) throw error;
      stats.stored++;
    } catch (e) {
      stats.failed++;
      console.error(`${c.club_key} : ${(e as Error).message}`);
    }
    if ((stats.stored + stats.noLogo + stats.unreadable + stats.failed) % 50 === 0) console.log(JSON.stringify(stats));
  }
}
await Promise.all(Array.from({ length: 5 }, work));
console.log("terminé", JSON.stringify(stats));
