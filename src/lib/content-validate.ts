// Checks what /admin sends before it is stored. Every field is rebuilt from
// scratch: nothing the form did not declare reaches the database.
import type {
  Club,
  Contact,
  ContactCharacter,
  ContactTier,
  Opportunity,
} from "./catalogue";
import type { ContentKind, Guide } from "./content";
import { guideCategories } from "./demo";
import { championshipIds } from "./championships";

export const opportunityTypes = ["Essai en club", "Stage", "Mise en relation"] as const;
export const cardColors = ["mint", "amber", "blue", "violet"] as const;
export const contactTierIds = ["freemium", "classic", "premium"] as const;
export const contactCharacters: { id: ContactCharacter; label: string }[] = [
  { id: "welcome", label: "Accueil, secrétariat" },
  { id: "coach", label: "Entraîneur, formation" },
  { id: "staff", label: "Staff" },
  { id: "trainer", label: "Préparateur physique" },
  { id: "scout", label: "Recruteur" },
  { id: "director", label: "Direction" },
];
const characterColor: Record<ContactCharacter, string> = {
  welcome: "violet",
  coach: "mint",
  staff: "blue",
  trainer: "blue",
  scout: "amber",
  director: "blue",
};

export type ContactPrivate = {
  name: string;
  email: string;
  phone: string;
  source: string;
};
export type GuidePrivate = { paragraphs: string[] };
export type Checked =
  | { ok: true; data: Record<string, unknown>; private: Record<string, unknown> | null }
  | { ok: false; error: string };

class Invalid extends Error {}
const fail = (message: string): never => {
  throw new Invalid(message);
};

function text(value: unknown, label: string, max: number, min = 1) {
  if (typeof value !== "string") return fail(`${label} : valeur attendue.`);
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length < min)
    return fail(min === 1 ? `${label} : champ obligatoire.` : `${label} : ${min} caractères au minimum.`);
  if (clean.length > max) return fail(`${label} : ${max} caractères au maximum.`);
  return clean;
}
const optional = (value: unknown, label: string, max: number) =>
  value === undefined || value === null ? "" : text(value, label, max, 0);
function whole(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    return fail(`${label} : un nombre entier entre ${min} et ${max}.`);
  return value;
}
function among<T extends string>(value: unknown, label: string, list: readonly T[]) {
  if (typeof value !== "string" || !list.includes(value as T))
    return fail(`${label} : choix inconnu.`);
  return value as T;
}
function lines(value: unknown, label: string, maxItems: number, maxLength: number, min = 0) {
  if (!Array.isArray(value)) return fail(`${label} : liste attendue.`);
  const clean = value
    .map((item) => (typeof item === "string" ? item.replace(/\s+/g, " ").trim() : fail(`${label} : texte attendu.`)))
    .filter(Boolean);
  if (clean.length < min) return fail(`${label} : au moins ${min} ligne${min > 1 ? "s" : ""}.`);
  if (clean.length > maxItems) return fail(`${label} : ${maxItems} lignes au maximum.`);
  if (clean.some((item) => item.length > maxLength))
    return fail(`${label} : ${maxLength} caractères au maximum par ligne.`);
  return clean;
}

/** Initials shown on a card when there is no picture. */
export function initialsOf(name: string, max = 3) {
  const words = name.split(/[\s'’-]+/).filter((w) => /^[\p{L}\d]/u.test(w));
  const big = words.filter((w) => w.length > 2 || w === w.toUpperCase());
  return (big.length ? big : words)
    .map((w) => w[0])
    .join("")
    .slice(0, max)
    .toUpperCase();
}

/** Pictures come from the site itself or from the storage bucket of /admin. */
export function imageUrlAllowed(url: string) {
  if (/^\/(images|clubs)\/[\w./-]+\.(webp|png|jpe?g|svg)$/i.test(url) && !url.includes(".."))
    return true;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return Boolean(
    base &&
      url.startsWith(`${base}/storage/v1/object/public/content/`) &&
      /^[\w./-]+\.(webp|png|jpe?g)$/i.test(url.slice(base.length + 34)),
  );
}
function image(value: unknown, label: string) {
  const url = text(value, label, 300);
  return imageUrlAllowed(url) ? url : fail(`${label} : image inconnue.`);
}

function opportunity(id: string, v: Record<string, unknown>): Opportunity {
  const club = text(v.club, "Club", 60, 2);
  const closes = new Date(typeof v.closesAt === "string" ? v.closesAt : "");
  if (Number.isNaN(closes.getTime())) fail("Clôture des candidatures : date attendue.");
  const country = optional(v.country, "Pays", 40);
  return {
    id,
    title: text(v.title, "Titre", 90, 3),
    club,
    initials: optional(v.initials, "Initiales", 4).toUpperCase() || initialsOf(club, 3),
    type: among(v.type, "Type", opportunityTypes),
    region: text(v.region, "Région", 60),
    city: text(v.city, "Ville", 60),
    ...(country && country !== "France" ? { country } : {}),
    level: text(v.level, "Niveau", 40),
    position: text(v.position, "Poste", 40),
    cost: whole(v.cost, "Prix en Moovs", 0, 30),
    spots: whole(v.spots, "Places", 1, 500),
    date: text(v.date, "Date affichée", 30),
    closesAt: closes.toISOString(),
    image: image(v.image, "Image"),
    color: among(v.color, "Couleur", cardColors),
    description: text(v.description, "Description", 900, 10),
    criteria: lines(v.criteria, "Critères", 8, 120),
  };
}

function club(id: string, v: Record<string, unknown>): Club {
  const name = text(v.name, "Nom du club", 80, 2);
  const country = optional(v.country, "Pays", 40);
  const logo = optional(v.logo, "Logo", 300);
  const categories = lines(v.categories ?? [], "Catégories", 30, 30);
  const tier = optional(v.tier, "Niveau visé", 12);
  const level = optional(v.level, "Niveau de l’équipe première", 40);
  if (tier && tier !== "regional" && tier !== "national") fail("Niveau visé : choisis Régional ou National.");
  if (v.kind === "agency") {
    const players = v.players === "" || v.players == null ? null : Number(v.players);
    if (players !== null && (!Number.isInteger(players) || players < 0 || players > 5000))
      fail("Nombre de joueurs : un nombre entier entre 0 et 5000.");
    const picked = lines(v.championships ?? [], "Championnats", 12, 30).filter((c) => championshipIds.includes(c));
    return {
      id,
      name,
      kind: "agency",
      initials: optional(v.initials, "Initiales", 4).toUpperCase() || initialsOf(name, 4),
      ...(country && country !== "France" ? { country } : {}),
      region: text(v.region, "Région", 60),
      city: optional(v.city, "Ville", 60),
      ...(logo ? { logo: image(logo, "Logo") } : {}),
      ...(players ? { players } : {}),
      ...(picked.length ? { championships: picked } : {}),
    };
  }
  return {
    id,
    name,
    ...(tier ? { tier } : {}),
    ...(level ? { level } : {}),
    initials: optional(v.initials, "Initiales", 4).toUpperCase() || initialsOf(name, 4),
    ...(country && country !== "France" ? { country } : {}),
    region: text(v.region, "Région", 60),
    city: optional(v.city, "Ville", 60),
    ...(logo ? { logo: image(logo, "Logo") } : {}),
    ...(categories.length ? { categories } : {}),
  };
}

function contact(id: string, v: Record<string, unknown>): Contact {
  const tier = among(v.tier, "Niveau d’accès", contactTierIds) as ContactTier;
  const character = among(
    v.character,
    "Type de contact",
    contactCharacters.map((c) => c.id),
  );
  const role = text(v.role, "Fonction", 80, 2);
  const cost = tier === "freemium" ? 0 : whole(v.cost, "Prix en Moovs", 1, 30);
  return {
    id,
    clubId: text(v.clubId, "Club", 64),
    tier,
    character,
    channel: among(v.channel, "Canal", ["phone", "email"] as const),
    role,
    region: text(v.region, "Région", 60),
    level: optional(v.level, "Niveau", 40),
    category: optional(v.category, "Catégorie", 40) || "Toutes catégories",
    cost,
    initials: initialsOf(role, 2) || "C",
    color: characterColor[character],
  };
}

function contactPrivate(v: Record<string, unknown>, channel: Contact["channel"]): ContactPrivate {
  const email = optional(v.email, "E-mail", 160);
  const phone = optional(v.phone, "Téléphone", 40);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("E-mail : adresse invalide.");
  if (phone && !/^[+\d][\d\s().-]{5,}$/.test(phone)) fail("Téléphone : numéro invalide.");
  if (channel === "email" && !email) fail("E-mail : obligatoire pour un contact par e-mail.");
  if (channel === "phone" && !phone) fail("Téléphone : obligatoire pour un contact par téléphone.");
  return {
    name: optional(v.name, "Nom de la personne", 120),
    email,
    phone,
    source: optional(v.source, "Source", 300),
  };
}

function guide(id: string, v: Record<string, unknown>): Guide {
  return {
    id,
    tag: text(v.tag, "Étiquette", 40).toUpperCase(),
    category: among(
      v.category,
      "Catégorie",
      guideCategories.map((c) => c.id),
    ),
    title: text(v.title, "Titre", 120, 3),
    duration: text(v.duration, "Durée de lecture", 12),
    color: among(v.color, "Couleur", cardColors),
    intro: text(v.intro, "Accroche", 220, 10),
  };
}

const record = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : fail("Formulaire illisible.");

/**
 * Validates one item. `secret` is required for a guide (its text); for a
 * contact it is optional when coordinates already exist (`keepsPrivate`).
 */
export function checkContent(
  kind: ContentKind,
  id: string,
  data: unknown,
  secret: unknown,
  keepsPrivate = false,
): Checked {
  try {
    const v = record(data);
    if (kind === "opportunity") return { ok: true, data: opportunity(id, v), private: null };
    if (kind === "club") return { ok: true, data: club(id, v), private: null };
    if (kind === "contact") {
      const item = contact(id, v);
      return {
        ok: true,
        data: item,
        private:
          secret === undefined && keepsPrivate
            ? null
            : contactPrivate(record(secret), item.channel),
      };
    }
    const item = guide(id, v);
    return {
      ok: true,
      data: item,
      private:
        secret === undefined && keepsPrivate
          ? null
          : { paragraphs: lines(record(secret).paragraphs, "Texte du guide", 12, 1200, 1) },
    };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    throw e;
  }
}

/** A readable id from a name, with a short random end to stay unique. */
export function newContentId(kind: ContentKind, name: string, random: string) {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  const prefix = { opportunity: "opp", club: "club", contact: "contact", guide: "guide" }[kind];
  return `${prefix}-${slug || "item"}-${random}`.slice(0, 64);
}
