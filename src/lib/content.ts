// Content managed from /admin, laid over the catalogue built into the app.
import {
  agencies,
  catalogueState,
  clubs,
  isAgency,
  contacts,
  flatPrice,
  opportunities,
  type Club,
  type Contact,
  type Opportunity,
} from "./catalogue";
import { guideCategories, guides } from "./demo";
import { CONTACT_MOVES } from "./plans";

export type Guide = (typeof guides)[number];
export type ContentKind = "opportunity" | "club" | "contact" | "guide";
export const contentKinds: ContentKind[] = ["opportunity", "club", "contact", "guide"];

/** What the team added or changed, without anything private. */
export type Overlay = {
  opportunities: Opportunity[];
  clubs: Club[];
  contacts: Contact[];
  guides: Guide[];
  hidden: Record<ContentKind, string[]>;
};
export const emptyOverlay = (): Overlay => ({
  opportunities: [],
  clubs: [],
  contacts: [],
  guides: [],
  hidden: { opportunity: [], club: [], contact: [], guide: [] },
});

export type Catalogue = {
  opportunities: Opportunity[];
  clubs: Club[];
  contacts: Contact[];
  guides: Guide[];
};

// The lists as the build made them, before any overlay.
const builtIn: Catalogue = {
  opportunities: [...opportunities],
  clubs: [...clubs, ...agencies],
  contacts: [...contacts],
  guides: [...guides],
};
export const builtInCatalogue = (): Catalogue => builtIn;

function layer<T extends { id: string }>(
  base: T[],
  over: T[],
  hidden: string[],
  newFirst: boolean,
) {
  const changed = new Map(over.map((item) => [item.id, item]));
  const known = new Set(base.map((item) => item.id));
  const added = over.filter((item) => !known.has(item.id));
  const kept = base.map((item) => changed.get(item.id) ?? item);
  const gone = new Set(hidden);
  return (newFirst ? [...added, ...kept] : [...kept, ...added]).filter(
    (item) => !gone.has(item.id),
  );
}

/** The catalogue players see: built-in items, then what the team changed. */
export function mergeCatalogue(overlay: Overlay): Catalogue {
  const mergedClubs = layer(builtIn.clubs, overlay.clubs, overlay.hidden.club, false);
  const clubIds = new Set(mergedClubs.map((c) => c.id));
  return {
    opportunities: layer(
      builtIn.opportunities,
      overlay.opportunities,
      overlay.hidden.opportunity,
      true,
    ),
    clubs: mergedClubs,
    // A contact never outlives its club.
    contacts: layer(builtIn.contacts, overlay.contacts, overlay.hidden.contact, false)
      .filter((c) => clubIds.has(c.clubId))
      // Whatever price was typed in the admin, a contact costs one Moov.
      .map((c) => (flatPrice && c.cost !== CONTACT_MOVES ? { ...c, cost: CONTACT_MOVES } : c)),
    guides: layer(builtIn.guides, overlay.guides, overlay.hidden.guide, false),
  };
}

const replace = <T,>(target: T[], items: T[]) => {
  target.splice(0, target.length, ...items);
};

/** Browser only: puts the overlay into the lists every screen already reads. */
export function applyOverlay(overlay: Overlay) {
  const merged = mergeCatalogue(overlay);
  replace(opportunities, merged.opportunities);
  // One stored list, two on the screens: an agency is never counted or listed as a club.
  replace(clubs, merged.clubs.filter((c) => !isAgency(c)));
  replace(agencies, merged.clubs.filter(isAgency));
  replace(contacts, merged.contacts);
  replace(guides, merged.guides);
  catalogueState.version++;
}

const isList = (value: unknown): value is { id: string }[] =>
  Array.isArray(value) &&
  value.every((item) => item && typeof item === "object" && typeof item.id === "string");
const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((id) => typeof id === "string");

/** Reads /api/content. Null when the answer is not an overlay. */
export function parseOverlay(body: unknown): Overlay | null {
  const o = body as Partial<Overlay> | null;
  if (!o || typeof o !== "object" || !o.hidden) return null;
  if (
    !isList(o.opportunities) ||
    !isList(o.clubs) ||
    !isList(o.contacts) ||
    !isList(o.guides) ||
    !contentKinds.every((k) => isIds(o.hidden![k]))
  )
    return null;
  const categories = new Set<string>(guideCategories.map((c) => c.id));
  return {
    ...(o as Overlay),
    guides: o.guides.filter((g) => categories.has(g.category)),
  };
}

const LOAD_TIMEOUT_MS = 2_500;

/**
 * Loads what the team published and applies it. Resolves in every case: the
 * app then shows the built-in catalogue. Returns true when something changed.
 */
export async function loadContent(): Promise<boolean> {
  try {
    const res = await fetch("/api/content/", {
      signal: AbortSignal.timeout(LOAD_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const overlay = parseOverlay(await res.json());
    if (!overlay) return false;
    const touched =
      overlay.opportunities.length +
      overlay.clubs.length +
      overlay.contacts.length +
      overlay.guides.length +
      contentKinds.reduce((n, k) => n + overlay.hidden[k].length, 0);
    if (!touched) return false;
    applyOverlay(overlay);
    return true;
  } catch {
    return false;
  }
}
