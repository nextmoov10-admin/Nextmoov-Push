// Browser side of /admin: signed requests and the list an admin works on.
import { builtInCatalogue, type ContentKind } from "./content";
import { getSupabase } from "./supabase";

export type AdminRow = {
  kind: ContentKind;
  id: string;
  data: Record<string, unknown>;
  hidden: boolean;
  updated_at: string;
};
/** One line of an admin list: the item as players see it, and where it stands. */
export type AdminItem<T> = {
  item: T;
  /** Written by the team, not shipped with the app. */
  added: boolean;
  /** Built into the app, with changes made by the team. */
  edited: boolean;
  hidden: boolean;
};
export class AdminError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const lists = {
  opportunity: "opportunities",
  club: "clubs",
  contact: "contacts",
  guide: "guides",
} as const;

/** Built-in items and stored rows as one list, newest additions first. */
export function adminItems<T extends { id: string }>(
  kind: ContentKind,
  rows: AdminRow[],
): AdminItem<T>[] {
  const base = builtInCatalogue()[lists[kind]] as unknown as T[];
  const stored = new Map(rows.filter((r) => r.kind === kind).map((r) => [r.id, r]));
  const known = new Set(base.map((item) => item.id));
  return [
    ...[...stored.values()]
      .filter((r) => !known.has(r.id))
      .map((r) => ({
        item: { ...r.data, id: r.id } as unknown as T,
        added: true,
        edited: false,
        hidden: r.hidden,
      })),
    ...base.map((item) => {
      const row = stored.get(item.id);
      return {
        item: row ? ({ ...row.data, id: item.id } as unknown as T) : item,
        added: false,
        edited: Boolean(row),
        hidden: row?.hidden ?? false,
      };
    }),
  ];
}

async function token() {
  const { data } = (await getSupabase()?.auth.getSession()) ?? {};
  const value = data?.session?.access_token;
  if (!value) throw new AdminError(401, "Ta session a expiré. Reconnecte-toi.");
  return value;
}

const messages: Record<number, string> = {
  401: "Ta session a expiré. Reconnecte-toi.",
  403: "Ce compte n’a pas accès à l’administration.",
  404: "Cet élément n’existe plus. Recharge la page.",
  413: "Cette image est trop lourde (2 Mo au maximum).",
  415: "Ce fichier n’est pas une image JPG, PNG ou WebP.",
};

async function send<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${await token()}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (e instanceof AdminError) throw e;
    throw new AdminError(0, "Connexion impossible. Vérifie ton réseau et réessaie.");
  }
  const body = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!res.ok || !body)
    throw new AdminError(
      res.status,
      body?.message ??
        messages[res.status] ??
        "Le service ne répond pas. Réessaie dans un instant.",
    );
  return body;
}

export const readAccount = () => send<{ admin?: boolean }>("/api/account/");
export const readRows = () => send<{ rows: AdminRow[] }>("/api/admin/content/");
export const writeContent = (body: {
  action: "save" | "hide" | "show" | "delete";
  kind: ContentKind;
  id?: string;
  data?: unknown;
  secret?: unknown;
}) =>
  send<{ id: string; rows: AdminRow[] }>("/api/admin/content/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
export const readPrivate = <T,>(kind: "contact" | "guide", id: string) =>
  send<T>(`/api/admin/private/?kind=${kind}&id=${encodeURIComponent(id)}`);

/** Shrinks the picture in the browser, then stores it. Returns its address. */
export async function uploadImage(file: File, folder: "opportunites" | "clubs") {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new AdminError(415, messages[415]);
  const url = URL.createObjectURL(file);
  let blob: Blob | null = null;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const limit = folder === "clubs" ? 400 : 1600;
    const ratio = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.84));
  } catch {
    throw new AdminError(415, "Impossible de lire cette image. Essaie un autre fichier.");
  } finally {
    URL.revokeObjectURL(url);
  }
  if (!blob) throw new AdminError(415, "Impossible de préparer cette image.");
  const { url: stored } = await send<{ url: string }>(`/api/admin/upload/?dossier=${folder}`, {
    method: "POST",
    headers: { "content-type": blob.type },
    body: blob,
  });
  return stored;
}

export type QueueClub = {
  club_key: string;
  name: string;
  region: string;
  site: string;
  logo_url: string | null;
  platform: string | null;
  status: "queued" | "ok" | "empty" | "blocked" | "error" | "listed";
  pages: number;
  note: string;
  last_crawl: string | null;
  country: string;
  city: string;
  origin: string;
  inCatalogue: boolean;
  /** Logo the club already has in the app. */
  logo: string | null;
};
export type QueueFinding = {
  id: string;
  club_key: string;
  kind: "phone" | "email";
  value: string;
  mobile: boolean;
  person_name: string;
  role_raw: string;
  source_url: string;
  methods: string[];
  score: number;
};
export type QueueOffer = {
  id: string;
  club_key: string;
  title: string;
  excerpt: string;
  date_text: string;
  source_url: string;
};
export type Queue = {
  /** What the sorting says of each finding shown, and why. */
  sorted?: Record<string, { bucket: "sure" | "check" | "off" | "hold"; why: string }>;
  /** How many findings of each kind wait, among the best of the queue. */
  counts?: { all: number; sure: number; check: number; aside: number; unread: number };
  /** Clubs that match what the reviewer asked for; `findings` holds the first of them only. */
  groupTotal?: number;
  /** For a club with more findings than the page shows at once: how many wait behind. */
  hidden?: Record<string, number>;
  /** The page works on the best of the queue: how many were read, out of how many. */
  slice?: { read: number; of: number };
  /** What a batch did: validated or rejected, and left aside. */
  batch?: { done: number; skipped: number };
  /** Totals over every site the search follows; `clubs` only holds the ones the page shows. */
  sites?: { total: number; followed: number; visited: number; blocked: number; agencies: number };
  clubs: QueueClub[];
  findings: QueueFinding[];
  offers: QueueOffer[];
  /** Published contacts their site no longer shows. */
  gone: (QueueFinding & { last_seen: string; missed: number })[];
  /** Unlocked contacts players say no longer answer, with what was sold. */
  removals: { id: string; name: string; club: string; value: string; reply_email: string; message: string; created_at: string }[];
  removed?: number;
  players?: { total: number } & Record<"position" | "level" | "region" | "age" | "goal", { label: string; n: number }[]> | null;
  notices?: {
    ready: boolean;
    phoneOnly: number;
    rows: {
      id: string;
      club: string;
      role: string;
      email: string;
      clubAddress: boolean;
      status: "todo" | "sent" | "failed" | "removed";
      sentAt: string | null;
    }[];
  };
  noticed?: { sent: number; failed: number };
  reports: { id: string; note: string; created_at: string; role: string; club: string; value: string; source: string }[];
  /** Countries the scraper looks for clubs in, among all it can handle. */
  countries: string[];
  allCountries: string[];
  totals: { pending: number; approved: number; rejected: number; month: number };
};
export type QueueView = { bucket: "all" | "sure" | "check" | "aside" | "unread"; q: string; limit: number };
export const readQueue = (view?: QueueView) =>
  send<Queue>(
    `/api/admin/findings/${view ? `?bucket=${view.bucket}&limit=${view.limit}&q=${encodeURIComponent(view.q)}` : ""}`,
    {},
    // The first read after a quiet moment gathers thousands of findings.
    60_000,
  );
export const writeQueue = (body: Record<string, unknown>) =>
  send<Queue>(
    "/api/admin/findings/",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    // A batch publishes dozens of contacts one after the other.
    typeof body.action === "string" && body.action.endsWith("-many") ? 120_000 : 20_000,
  );

// ---- Piloting: dashboard, players, promotion codes, search engine ----
import type { AdminStats, PlayerRow } from "./server/stats";
import type { EngineBeat, EngineControl, EngineEvent } from "./server/engine";
import type { PromoRow } from "@/app/api/admin/promos/route";
export type { AdminStats, PlayerRow, PromoRow, EngineBeat, EngineControl, EngineEvent };

const post = <T,>(path: string, body: unknown) =>
  send<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// The first read of the day asks Stripe for every payment: it can take a while.
export const readStats = (fresh = false) => send<AdminStats>(`/api/admin/stats/${fresh ? "?fresh=1" : ""}`, {}, 90_000);
export const readPlayers = (fresh = false) =>
  send<{ players: PlayerRow[]; owner?: boolean }>(`/api/admin/players/${fresh ? "?fresh=1" : ""}`, {}, 90_000);
export const giftMoves = (userId: string, moves: number, reason: string) =>
  post<{ ok: true }>("/api/admin/players/", { action: "gift", userId, moves, reason });

export const writeTeam = (action: "grant" | "revoke" | "delete", userId: string) =>
  post<{ ok: true }>("/api/admin/players/", { action, userId });

export const readPromos = () => send<{ promos: PromoRow[] }>("/api/admin/promos/");
export const writePromo = (
  body:
    | { action: "stop" | "resume"; id: string }
    | {
        action: "create";
        code: string;
        kind: "percent" | "amount";
        value: number;
        duration: "once" | "repeating" | "forever";
        months?: number;
        max?: number | null;
        expires?: string;
        firstPurchaseOnly?: boolean;
      },
) => post<{ promo: PromoRow }>("/api/admin/promos/", body);

export type EngineState = {
  control: EngineControl;
  beat: EngineBeat | null;
  journal: EngineEvent[];
  sites: Record<"queued" | "ok" | "empty" | "blocked" | "error" | "listed", number>;
  found: { day: number; week: number };
  visitedDay: number;
};
export const readEngine = () => send<EngineState>("/api/admin/engine/");
export const writeEngine = (
  body:
    | { action: "pause" | "resume" | "discover" }
    | { action: "pace"; seconds: number }
    | { action: "budget"; dollars: number }
    | { action: "visit" | "unvisit"; club: string }
    | { action: "scraping" | "readingAi"; value: boolean }
    | { action: "countries" | "positions" | "ageCategories"; value: string[] },
) => post<{ control: EngineControl }>("/api/admin/engine/", body);

// ---- Traffic: where visitors come from ----
import type { TrafficDay } from "./server/traffic";
export type { TrafficDay };
export const readTraffic = () => send<{ days: TrafficDay[] }>("/api/admin/traffic/");

// ---- The table: contacts as lines, to validate or to correct ----
import type { SheetView, TableRow } from "./sheet-csv";
export type { TableRow };
export type TableFilter = { view: SheetView; q: string; avis: string; country: string; online: string };
export type TablePage = {
  rows: TableRow[];
  total: number;
  counts: { pending: number; sure: number; check: number; off: number; hold: number; unread: number; published: number; online: number };
  countries: string[];
};
const tableQuery = (f: TableFilter) =>
  `view=${f.view}&avis=${f.avis}&online=${f.online}&country=${encodeURIComponent(f.country)}&q=${encodeURIComponent(f.q)}`;
export const readTable = (f: TableFilter, offset: number, fresh = false) =>
  send<TablePage>(`/api/admin/table/?${tableQuery(f)}&offset=${offset}&limit=100${fresh ? "&fresh=1" : ""}`, {}, 60_000);
export type TableRefusal = { id: string; message: string };
export const writeTable = <T,>(body: Record<string, unknown>) =>
  send<T>("/api/admin/table/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, 120_000);
export type TableImport = {
  changes: Record<string, unknown>[];
  preview: { line: number; club: string; what: string[] }[];
  unknown: number;
  untouched: number;
  lines: number;
};
/** The selection as a file for a spreadsheet. */
export async function downloadTable(f: TableFilter): Promise<Blob> {
  const res = await fetch(`/api/admin/table/?${tableQuery(f)}&format=csv`, {
    headers: { authorization: `Bearer ${await token()}` },
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!res?.ok) throw new AdminError(res?.status ?? 0, "Le fichier n’a pas pu être préparé. Réessaie.");
  return res.blob();
}
