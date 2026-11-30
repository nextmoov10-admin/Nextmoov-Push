import "server-only";
import type { User } from "@supabase/supabase-js";
import {
  contentKinds,
  emptyOverlay,
  mergeCatalogue,
  type Catalogue,
  type ContentKind,
  type Overlay,
} from "@/lib/content";
import { everyRow, getAdmin } from "./admin";
import { requireUser } from "./auth";

export type ContentRow = {
  kind: ContentKind;
  id: string;
  data: Record<string, unknown>;
  hidden: boolean;
  updated_at: string;
};

// Tests run on the fixed fictional catalogue: nothing the team published applies.
const demo = process.env.NEXT_PUBLIC_CATALOGUE === "demo";
const FRESH_MS = 15_000;
const lists = {
  opportunity: "opportunities",
  club: "clubs",
  contact: "contacts",
  guide: "guides",
} as const;

let cached: { at: number; rows: ContentRow[] } | null = null;

/** Every stored row, without the private column. */
export async function contentRows(fresh = false): Promise<ContentRow[]> {
  if (demo) return [];
  if (!fresh && cached && Date.now() - cached.at < FRESH_MS) return cached.rows;
  let data: ContentRow[];
  try {
    data = await everyRow<ContentRow>((from, to) =>
      getAdmin()
        .from("content_items")
        .select("kind, id, data, hidden, updated_at")
        .order("updated_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
  } catch (error) {
    console.error(`content: ${(error as { code?: string }).code}`);
    // Better yesterday's content than none.
    if (cached) return cached.rows;
    throw new Error("content_unavailable");
  }
  cached = { at: Date.now(), rows: data };
  return cached.rows;
}
export const forgetContent = () => {
  cached = null;
};

function overlayOf(rows: ContentRow[]): Overlay {
  const overlay = emptyOverlay();
  for (const row of rows) {
    if (!contentKinds.includes(row.kind)) continue;
    if (row.hidden) overlay.hidden[row.kind].push(row.id);
    else (overlay[lists[row.kind]] as unknown[]).push({ ...row.data, id: row.id });
  }
  return overlay;
}

/** What the browser lays over its built-in catalogue. Built-in only when the base is down. */
export async function readOverlay(): Promise<Overlay> {
  try {
    return overlayOf(await contentRows());
  } catch {
    return emptyOverlay();
  }
}

/** The catalogue as players see it now, for prices and rights. */
export async function serverCatalogue(): Promise<Catalogue> {
  return mergeCatalogue(await readOverlay());
}

/** Private part of a stored item: contact coordinates or guide text. */
export async function contentPrivate(
  kind: ContentKind,
  id: string,
): Promise<Record<string, unknown> | null> {
  if (demo) return null;
  const { data, error } = await getAdmin()
    .from("content_items")
    .select("private")
    .eq("kind", kind)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`content_private: ${error.code}`);
  return (data?.private as Record<string, unknown> | null) ?? null;
}

const admins = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

/** Owners are the confirmed addresses listed in ADMIN_EMAILS: they alone give or take the access. */
export function isOwner(user: User) {
  return Boolean(
    user.email && user.email_confirmed_at && admins().includes(user.email.toLowerCase()),
  );
}

/** Admins are the owners, and the confirmed accounts an owner opened /admin to. */
export function isAdmin(user: User) {
  // app_metadata is written by the server only: a player cannot set it.
  return isOwner(user) || Boolean(user.email_confirmed_at && user.app_metadata?.admin === true);
}

/** The signed-in admin, or the Response that refuses the request. */
export async function requireAdmin(request: Request): Promise<User | Response> {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!isAdmin(user)) return Response.json({ error: "forbidden" }, { status: 403 });
  return user;
}

/** The signed-in owner, or the Response that refuses the request. */
export async function requireOwner(request: Request): Promise<User | Response> {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!isOwner(user)) return Response.json({ error: "forbidden" }, { status: 403 });
  return user;
}
