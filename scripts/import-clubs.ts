// Run: npm run import:clubs
// Turns the research file into the public catalogue, the private coordinates and
// the logos. Re-runnable: downloaded logos are kept, contact ids stay stable.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { Club, Contact } from "../src/lib/catalogue";
import { contactIdFor } from "../src/lib/contact-id";

// The ids of the contacts are keyed with a secret of the server: it is read from .env.local.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
import {
  classifyRole,
  contactColors as colors,
  contactOffer,
  initials,
  normalizePhone,
  plain,
  roleCategory,
  slug,
} from "../src/lib/contact-rules";
export { classifyRole, normalizePhone };

const SOURCE =
  process.env.CLUBS_DIR ??
  path.resolve("..", "Base de données", "Enrichissement clubs");
const MAX_LOGO_BYTES = 5_000_000;
const LOGO_SIZE = 192;

type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") rows.at(-1)!.push(field), (field = "");
    else if (ch === "\n") rows.at(-1)!.push(field), (field = ""), rows.push([]);
    else if (ch !== "\r") field += ch;
  }
  rows.at(-1)!.push(field);
  const [head, ...body] = rows;
  return body
    .filter((r) => r.length === head.length)
    .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i].trim()])));
}

const SIGLES =
  /^(AC|AF|AJ|AS|ASC|ASM|CA|CS|CSSM|ES|FA|FC|FCSR|GC|GJ|JA|JS|OGC|OM|PSG|RC|RCO|SA|SAG|SC|SCS|SMUC|SO|SP|ST|SU|UF|UJS|US|USSA|APM|AFC|USM|QRM|SAS|CAS|PF|II|III|VF|LOSC|FA|ASPTT|USL|RCS|GFA|SNAF)$/;
const SMALL = /^(AU|AUX|DE|DU|DES|LA|LE|LES|EN|ET|SUR|SOUS|LÈS)$/;
export function clubName(raw: string) {
  return raw
    .split(" ")
    .map((word, i) =>
      word
        .split("-")
        .map((part, j) => {
          if (!part) return part;
          if (/\d/.test(part) || SIGLES.test(part)) return part;
          if ((i > 0 || j > 0) && SMALL.test(part)) return part.toLowerCase();
          const m = /^([DL]['’])(.+)$/.exec(part);
          const cap = (w: string) => w[0] + w.slice(1).toLowerCase();
          return m ? `${m[1][0].toLowerCase()}’${cap(m[2])}` : cap(part);
        })
        .join("-"),
    )
    .join(" ");
}

export type Secret = {
  name: string;
  email: string;
  phone: string;
  mobile: boolean;
  source: string;
  reliability: string;
};

const UNSURE = /homonym|perime|non confirm|incertain/;
// Read behind a protection the site chose to set up: not taken.
const PROTECTED = /cloudflare|decodage|obfusqu/;

/** Clubs playing in a French league from another country. */
const COUNTRIES: Record<string, string> = { "AS MONACO": "Monaco" };


async function fetchLogo(url: string, target: string) {
  const parsed = new URL(url);
  if (!/^https?:$/.test(parsed.protocol)) return "bad-url";
  if (/^(localhost|\d+\.\d+\.\d+\.\d+|\[.*\])$/.test(parsed.hostname))
    return "bad-url";
  const response = await fetch(parsed, {
    signal: AbortSignal.timeout(15_000),
    headers: { "user-agent": "NextMoveCatalogue/1.0" },
  });
  // A refusal stays a refusal: the club keeps its initials.
  if (!response.ok) return `http-${response.status}`;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_LOGO_BYTES) return "too-large";
  const image = sharp(bytes, { limitInputPixels: 25_000_000 });
  const meta = await image.metadata();
  if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < 32)
    return "too-small";
  // Re-encoding drops scripts an SVG could carry and any metadata.
  await image
    .resize(LOGO_SIZE, LOGO_SIZE, {
      fit: "contain",
      background: { r: 255, g: 255, b: 255, alpha: 0 },
    })
    .webp({ quality: 82 })
    .toFile(target);
  return "ok";
}

async function main() {
  const directory = parseCsv(
    readFileSync(path.join(SOURCE, "clubs-annuaire-officiel.csv"), "utf8"),
  );
  const research = parseCsv(
    readFileSync(path.join(SOURCE, "clubs-contacts-fusion.csv"), "utf8"),
  );
  mkdirSync("data", { recursive: true });
  mkdirSync("public/clubs", { recursive: true });
  const refused = new Set(
    existsSync("scripts/logos-refuses.txt")
      ? readFileSync("scripts/logos-refuses.txt", "utf8").split(/\s+/)
      : [],
  );

  const secrets: Record<string, Secret> = {};
  const contacts: Contact[] = [];
  const clubs: Club[] = [];
  const held: Row[] = [];
  const logoReport: Record<string, number> = {};
  const usedSlugs = new Set<string>();

  for (const entry of directory) {
    const rows = research.filter((r) => r.club === entry.club);
    if (!rows.length) continue;
    const name = clubName(entry.club);
    let id = slug(entry.club);
    while (usedSlugs.has(id)) id += "-2";
    const own: Contact[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const email = /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(row.email)
        ? row.email.toLowerCase()
        : "";
      const phone = normalizePhone(row.telephone) ?? "";
      if (!email && !phone) continue;
      const kind = classifyRole(row.personne_role);
      if (!kind || PROTECTED.test(plain(row.notes))) continue;
      const mobile = /^0[67]/.test(phone);
      const unsure = UNSURE.test(plain(row.notes));
      const reliability =
        unsure || row.type_source === "non_trouve" ? "basse" : row.fiabilite;
      // A personal number from a weak source could reach the wrong person.
      if (mobile && reliability === "basse") {
        held.push(row);
        continue;
      }
      const key = `${kind.role}|${email}|${phone}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const channel = phone ? "phone" : "email";
      const offer = contactOffer(kind, channel, reliability === "basse");
      // Keyed with a server secret: the public id says nothing about the coordinates (src/lib/contact-id.ts).
      const contactId = contactIdFor(id, kind.role, email, phone);
      own.push({
        id: contactId,
        clubId: id,
        tier: offer.tier,
        character: kind.character,
        channel,
        role: kind.role,
        region: entry.region,
        level: "",
        category: roleCategory(kind.role),
        cost: offer.cost,
        initials: initials(kind.role),
        color: colors[kind.character],
      });
      secrets[contactId] = {
        name: row.personne_nom,
        email,
        phone,
        mobile,
        source: row.source_url.split(/\s*;\s*/)[0] ?? "",
        reliability,
      };
    }
    // A club without any way to reach it has nothing to offer yet.
    if (!own.length) continue;
    usedSlugs.add(id);

    let logo: string | undefined;
    const target = `public/clubs/${id}.webp`;
    const url = rows.map((r) => r.logo_url).find((u) => /^https?:\/\//.test(u));
    if (url && !refused.has(id) && !existsSync(target)) {
      let status: string;
      try {
        status = await fetchLogo(url, target);
      } catch {
        status = "error";
      }
      logoReport[status] = (logoReport[status] ?? 0) + 1;
    }
    if (!refused.has(id) && existsSync(target)) logo = `/clubs/${id}.webp`;

    clubs.push({
      id,
      name,
      initials: initials(name),
      ...(COUNTRIES[entry.club] ? { country: COUNTRIES[entry.club] } : {}),
      region: entry.region,
      city: entry.verdict === "fiable" ? clubName(entry.ville ?? "") : "",
      categories: entry.categories.split(/,\s*/).filter(Boolean),
      ...(logo ? { logo } : {}),
    });
    contacts.push(...own.sort((a, b) => a.cost - b.cost));
  }

  const value = (club: Club) =>
    contacts.filter((c) => c.clubId === club.id && c.cost > 0).length * 2 +
    (club.logo ? 1 : 0);
  clubs.sort(
    (a, b) => value(b) - value(a) || a.name.localeCompare(b.name, "fr"),
  );

  writeFileSync(
    "src/lib/catalogue.generated.json",
    `${JSON.stringify({ clubs, contacts }, null, 1)}\n`,
  );
  writeFileSync("data/contact-secrets.json", JSON.stringify(secrets));
  writeFileSync(
    "data/contacts-en-attente.json",
    JSON.stringify(held, null, 1),
  );
  console.log({
    clubs: clubs.length,
    logos: clubs.filter((c) => c.logo).length,
    contacts: contacts.length,
    paying: contacts.filter((c) => c.cost > 0).length,
    held: held.length,
    logoReport,
  });
}

if (process.argv[1]?.endsWith("import-clubs.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
