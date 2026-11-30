import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { normalizePhone } from "@/lib/contact-rules";
import { everyRow, getAdmin } from "./admin";

export type ScrapedClub = {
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
  /** Where the site came from; « agence » marks an agents' agency. */
  origin?: string;
};
export type Finding = {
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
  status: "pending" | "approved" | "rejected";
  contact_id: string | null;
  first_seen: string;
  last_seen: string;
  missed: number;
};

/** The scraper signs its calls with SCRAPER_TOKEN. Null when the caller is not it. */
export function scraperRefusal(request: Request): Response | null {
  const expected = process.env.SCRAPER_TOKEN ?? "";
  const given = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  if (expected.length >= 32 && timingSafeEqual(a, b)) return null;
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

/** A phone as the catalogue writes it, or a lower-case e-mail. Null when neither. */
export function cleanValue(kind: unknown, raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 200) return null;
  if (kind === "phone") {
    const french = normalizePhone(raw);
    if (french) return french;
    // Abroad: the international form, digits only after the plus.
    const digits = raw.replace(/[\s().-]/g, "");
    return /^\+[1-9]\d{7,14}$/.test(digits) && !digits.startsWith("+33") ? digits : null;
  }
  if (kind === "email") {
    const email = raw.trim().toLowerCase();
    return /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-z]{2,}$/.test(email) && email.length <= 160
      ? email
      : null;
  }
  return null;
}

export const findingId = (clubKey: string, value: string) =>
  createHash("sha256").update(`${clubKey}|${value}`).digest("hex").slice(0, 20);

let known: { at: number; values: Set<string> } | null = null;

/** Every phone and e-mail already in the catalogue: the scraper must not propose them again. */
export async function publishedValues(): Promise<Set<string>> {
  if (known && Date.now() - known.at < 60_000) return known.values;
  const values = new Set<string>();
  const add = (v: unknown) => {
    if (typeof v !== "string" || !v) return;
    values.add(normalizePhone(v) ?? v.trim().toLowerCase());
  };
  try {
    const file = JSON.parse(
      readFileSync(path.join(process.cwd(), "data", "contact-secrets.json"), "utf8"),
    ) as Record<string, { email?: string; phone?: string }>;
    for (const s of Object.values(file)) add(s.email), add(s.phone);
  } catch {
    console.error("findings: contact-secrets unreadable");
  }
  const data = await everyRow<{ private: unknown }>((from, to) =>
    getAdmin()
      .from("content_items")
      .select("private")
      .eq("kind", "contact")
      .not("private", "is", null)
      .order("id")
      .range(from, to),
  );
  for (const row of data) {
    const p = row.private as { email?: string; phone?: string };
    add(p.email), add(p.phone);
  }
  known = { at: Date.now(), values };
  return values;
}
export const forgetPublished = () => {
  known = null;
};

/** A public web address, never one of this machine or its network. */
export function publicUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || raw.length > 500) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (
    !host.includes(".") ||
    /^(localhost|.*\.local|.*\.internal)$/.test(host) ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    host.startsWith("[")
  )
    return null;
  return url;
}

/** The site of a club without « www. », to tell two names of the same club apart. */
export const hostOf = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "");

/** An address of this machine or of a private network: never a place to fetch from. */
function privateAddress(ip: string) {
  const v = ip.toLowerCase();
  if (v.includes(":")) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v)?.[1];
    if (mapped) return privateAddress(mapped);
    return v === "::" || v === "::1" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  }
  const [a, b] = v.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/**
 * Fetches a file a page pointed to, as carefully as a stranger's link deserves. The address
 * comes from a site the engine visited, so it is not trusted: its name must resolve to a
 * public address, and so must every address it redirects to. A name that looks public but
 * points at this machine, or a redirect towards it, gets nothing.
 */
export async function fetchPublic(start: URL, init: { headers?: Record<string, string>; timeout?: number } = {}): Promise<Response | null> {
  const { lookup } = await import("node:dns/promises");
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const checked = publicUrl(url.href);
    if (!checked) return null;
    let addresses: { address: string }[];
    try {
      addresses = await lookup(checked.hostname, { all: true });
    } catch {
      return null;
    }
    if (!addresses.length || addresses.some((a) => privateAddress(a.address))) return null;
    const response = await fetch(checked, { signal: AbortSignal.timeout(init.timeout ?? 15_000), headers: init.headers, redirect: "manual" });
    if (response.status < 300 || response.status >= 400) return response;
    const next = response.headers.get("location");
    if (!next) return null;
    try {
      url = new URL(next, checked);
    } catch {
      return null;
    }
  }
  return null;
}
