// How a contact found for a club is named, sorted and priced. Shared by the
// import script and by the review queue of /admin, so both sort the same way.
import type { ContactCharacter, ContactTier } from "./catalogue";

export const plain = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "").replace(/^(0033|33)/, "0");
  if (!/^0[1-9]\d{8}$/.test(digits)) return null;
  return digits.replace(/(\d{2})(?=\d)/g, "$1 ");
}

export type Kind = {
  role: string;
  character: ContactCharacter;
  general?: boolean;
};
const OFF_TOPIC =
  // « hors sujet » is what the engine's second reading writes for a sponsor, a shop, a web agency.
  /hors sujet|tresor|partenar|communication|marketing|arbitre|emploi|billetterie|boutique|presse|benevol/;
/** Published roles may hold a name: only these fixed labels reach the browser. */
export function classifyRole(raw: string): Kind | null {
  const r = plain(raw);
  if (OFF_TOPIC.test(r)) return null;
  const u = /\bu ?(\d{1,2})(f?)\b/.exec(r);
  const category = u
    ? `U${u[1]}${u[2] ? " féminines" : ""}`
    : /senior/.test(r)
      ? `Seniors${/femin/.test(r) ? " féminines" : ""}`
      : null;
  // The staff around the head coach, each under its own name (order asked by the founders, 2026-11-29).
  if (/gardien/.test(r) && /coach|entraineur|educateur|specifique/.test(r))
    return { role: "Entraîneur des gardiens", character: "trainer" };
  if (/prepa(rateur|ratrice)? physique|preparation physique/.test(r))
    return { role: "Préparateur physique", character: "trainer" };
  if (/adjoint/.test(r) && /coach|entraineur|educateur/.test(r))
    return {
      role: category ? `Entraîneur adjoint ${category}` : "Entraîneur adjoint",
      character: "coach",
    };
  if (/coach|entraineur/.test(r))
    return {
      role: category ? `Entraîneur ${category}` : "Entraîneur",
      character: "coach",
    };
  if (/recrut|scout|detection/.test(r))
    return {
      role: category ? `Détection ${category}` : "Recrutement",
      character: "scout",
    };
  if (/directeur sportif/.test(r))
    return { role: "Directeur sportif", character: "director" };
  if (/(responsable|directeur|directrice) technique/.test(r))
    return {
      role: category ? `Responsable technique ${category}` : "Responsable technique",
      character: "coach",
    };
  if (/preformation|formation|academie|centre de/.test(r))
    return { role: "Responsable formation", character: "coach" };
  if (/jeune|ecole de foot|technique|rtj|section/.test(r))
    return { role: "Responsable des jeunes", character: "coach" };
  if (/coordinat|sportif|sportive|football/.test(r) && !/club/.test(r))
    return { role: "Coordination sportive", character: "staff" };
  if (/president/.test(r)) return { role: "Président", character: "director" };
  if (/directeur|direction/.test(r))
    return { role: "Direction du club", character: "director" };
  return {
    role: /secret/.test(r) ? "Secrétariat du club" : "Contact du club",
    character: "welcome",
    general: true,
  };
}

export const contactColors: Record<ContactCharacter, string> = {
  welcome: "violet",
  coach: "mint",
  staff: "blue",
  trainer: "mint",
  scout: "amber",
  director: "blue",
};

/** Access level and price: general or uncertain contacts are free, a direct line costs more. */
export function contactOffer(
  kind: Kind,
  channel: "phone" | "email",
  uncertain: boolean,
): { tier: ContactTier; cost: number } {
  if (kind.general || uncertain) return { tier: "freemium", cost: 0 };
  if (channel === "email") return { tier: "classic", cost: 2 };
  return { tier: "premium", cost: kind.character === "coach" ? 3 : 4 };
}

/** The team a role names, « Toutes catégories » without one. */
export function roleCategory(role: string) {
  return /(?:U\d{1,2}|Seniors)(?: féminines)?$/.exec(role)?.[0] ?? "Toutes catégories";
}

/** Initials of a role or a club name, as the cards show them. */
export function initials(name: string) {
  const words = name.split(/[\s-]+/).filter((w) => !/^(de|du|des|la|le|les|en|et)$/.test(w));
  const sigle = words.find((w) => /^[A-Z]{3,}$/.test(w));
  if (sigle) return sigle.slice(0, 4);
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export const slug = (v: string) =>
  plain(v)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * How much a role matters to a player, lowest first: the order the founders gave on
 * 2026-11-29. A seniors' team: coach, sporting director, president, assistant, scout, staff.
 * A youth team: coach, technical lead, assistant, scout, staff. Then everything else.
 */
export function rolePriority(role: string): number {
  const r = plain(role);
  const youth = /\bu ?\d{1,2}\b|jeune|formation|ecole de foot/.test(r);
  const adjoint = /adjoint/.test(r);
  const staff = /gardien|preparateur|physique|kine|medical|staff/.test(r);
  if (/entraineur|coach/.test(r) && !adjoint && !staff) return 0;
  if (youth) {
    if (/technique|responsable des jeunes|responsable formation/.test(r)) return 1;
    if (adjoint) return 2;
    if (/recrut|scout|detection/.test(r)) return 3;
    return staff ? 4 : 6;
  }
  if (/directeur sportif|directrice sportive/.test(r)) return 1;
  if (/president/.test(r)) return 2;
  if (adjoint) return 3;
  if (/recrut|scout|detection/.test(r)) return 4;
  if (staff || /technique|coordination/.test(r)) return 5;
  return 6;
}
