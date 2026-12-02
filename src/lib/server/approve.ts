import "server-only";
// Publishing a finding of the engine as a contact of the Réseau. One place for the review queue of
// /admin and for the scripts that validate in bulk: both go through the same checks.
import type { Club } from "@/lib/catalogue";
import { builtInCatalogue } from "@/lib/content";
import { checkContent } from "@/lib/content-validate";
import { contactIdFor } from "@/lib/contact-id";
import { classifyRole, contactOffer, roleCategory } from "@/lib/contact-rules";
import { getAdmin } from "./admin";
import { contentRows } from "./content";
import type { Finding, ScrapedClub } from "./findings";

/** The club of the catalogue a scraped club stands for, created when it is new. */
export async function ensureClub(club: ScrapedClub, userId: string | null): Promise<Club | string> {
  const builtIn = builtInCatalogue().clubs.find((c) => c.id === club.club_key);
  const row = (await contentRows(true)).find((r) => r.kind === "club" && r.id === club.club_key);
  if (row) return { ...(row.data as unknown as Club), id: club.club_key };
  if (builtIn) return builtIn;
  const checked = checkContent(
    "club",
    club.club_key,
    {
      name: club.name,
      // Open sources do not always say the region: the country stands in until the team sets it.
      region: club.region || club.country || "France",
      city: club.city ?? "",
      country: club.country || "France",
      categories: [],
      logo: "",
      ...(club.origin === "agence" ? { kind: "agency", championships: [] } : {}),
    },
    undefined,
  );
  if (!checked.ok) return checked.error;
  const { error } = await getAdmin().from("content_items").insert({
    kind: "club",
    id: club.club_key,
    data: checked.data,
    updated_by: userId,
  });
  if (error) throw error;
  return checked.data as unknown as Club;
}

/**
 * Publishes one finding as a contact of its club. Returns why it cannot be, or null when done.
 * The club (or the agency) is created on the way when it is new.
 */
export async function approveFinding(
  finding: Finding & { scraped_clubs: ScrapedClub },
  role: string,
  name: string,
  userId: string | null,
  stamp: { reviewed_at: string; reviewed_by: string | null },
  /** Clubs already looked up by this request. */
  clubsSeen?: Map<string, Club | string>,
): Promise<string | null> {
  if (finding.status === "approved") return null;
  const admin = getAdmin();
  const scraped = finding.scraped_clubs;
  const agency = scraped.origin === "agence";
  // At an agency every contact is an agent: the rules that sort a club's staff do not apply.
  const kind = agency
    ? { role: role.slice(0, 80) || "Agent sportif", character: "director" as const, general: false }
    : classifyRole(role || "club");
  if (!kind) return "Cette fonction ne concerne pas le recrutement d’un joueur (trésorier, presse, partenariats…).";
  const club = clubsSeen?.get(scraped.club_key) ?? (await ensureClub(scraped, userId));
  clubsSeen?.set(scraped.club_key, club);
  if (typeof club === "string") return club;
  const f = finding;
  const offer = agency ? { tier: "classic" as const, cost: 1 } : contactOffer(kind, f.kind, false);
  const email = f.kind === "email" ? f.value : "";
  const phone = f.kind === "phone" ? f.value : "";
  const contactId = contactIdFor(f.club_key, kind.role, email, phone);
  const checked = checkContent(
    "contact",
    contactId,
    {
      clubId: f.club_key,
      role: kind.role,
      character: kind.character,
      tier: offer.tier,
      cost: offer.cost || 1,
      channel: f.kind,
      category: agency ? "" : roleCategory(kind.role),
      level: "",
      region: club.region,
    },
    { name, email, phone, source: f.source_url },
  );
  if (!checked.ok) return checked.error;
  const { error: saveError } = await admin.from("content_items").upsert({
    kind: "contact",
    id: contactId,
    data: checked.data,
    private: checked.private,
    updated_at: stamp.reviewed_at,
    updated_by: userId,
  });
  if (saveError) throw saveError;
  const { error } = await admin
    .from("contact_findings")
    .update({ status: "approved", contact_id: contactId, ...stamp })
    .eq("id", f.id);
  if (error) throw error;
  return null;
}

