/**
 * Where a visitor came from (UTM, Meta click id, PERFMASTER path id), kept from their first
 * visit to their payment so that a sale can be credited to its source.
 * Shared by the browser (capture) and the server (validation): no secret, no personal data.
 */

export const ATTRIB_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
  "pm_pid",
  "pm_src",
] as const;
export type AttribKey = (typeof ATTRIB_KEYS)[number];
export type Attrib = Partial<Record<AttribKey, string>> & { at: number; landing: string };

export const ATTRIB_STORE = "nm_attrib";
const COOKIE_DAYS = 90;
/** An older first touch is replaced by a newer one. */
const STALE_MS = 30 * 86_400_000;
const PID = /^[A-Za-z0-9_-]{8,64}$/;

const value = (key: AttribKey, raw: unknown): string | undefined => {
  if (typeof raw !== "string") return undefined;
  const v = raw.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 160);
  if (!v) return undefined;
  if (key === "pm_pid" && !PID.test(v)) return undefined;
  return v;
};

/** A clean attribution, or null when nothing in it is usable. */
export function cleanAttrib(raw: unknown): Attrib | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const out: Attrib = {
    at: typeof source.at === "number" && Number.isFinite(source.at) ? source.at : Date.now(),
    landing: typeof source.landing === "string" && source.landing.startsWith("/") ? source.landing.slice(0, 200) : "/",
  };
  let any = false;
  for (const key of ATTRIB_KEYS) {
    const v = value(key, source[key]);
    if (v) {
      out[key] = v;
      any = true;
    }
  }
  return any ? out : null;
}

/** The parameters of a landing URL, or null when it carries none. */
export function attribFromUrl(search: string, landing: string, now = Date.now()): Attrib | null {
  const params = new URLSearchParams(search);
  const raw: Record<string, unknown> = { at: now, landing };
  for (const key of ATTRIB_KEYS) raw[key] = params.get(key) ?? undefined;
  return cleanAttrib(raw);
}

/** First touch: the stored one stays, unless it is over 30 days old or a PERFMASTER id arrives where it had none. */
export function keepFirst(old: Attrib | null, fresh: Attrib | null, now = Date.now()): Attrib | null {
  if (!fresh) return old;
  if (!old) return fresh;
  if (now - old.at > STALE_MS) return fresh;
  if (fresh.pm_pid && !old.pm_pid) return fresh;
  return old;
}

/** True when the sale or the sign-up is to be reported to PERFMASTER. */
export const fromPerfmaster = (a: Partial<Record<AttribKey, string>> | null | undefined) =>
  Boolean(a?.pm_pid || a?.utm_source?.toLowerCase() === "perfmaster");

// ——— Browser side ———

function readCookie(): unknown {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${ATTRIB_STORE}=`));
  if (!hit) return null;
  try {
    return JSON.parse(decodeURIComponent(hit.slice(ATTRIB_STORE.length + 1)));
  } catch {
    return null;
  }
}

/** The visitor's attribution: the cookie first (it survives the Google round trip), then localStorage. */
export function readAttrib(): Attrib | null {
  if (typeof window === "undefined") return null;
  const fromCookie = cleanAttrib(readCookie());
  if (fromCookie) return fromCookie;
  try {
    return cleanAttrib(JSON.parse(window.localStorage.getItem(ATTRIB_STORE) ?? "null"));
  } catch {
    return null;
  }
}

function write(a: Attrib) {
  const json = JSON.stringify(a);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${ATTRIB_STORE}=${encodeURIComponent(json)}; Max-Age=${COOKIE_DAYS * 86_400}; Path=/; SameSite=Lax${secure}`;
  try {
    window.localStorage.setItem(ATTRIB_STORE, json);
  } catch {
    // Private mode: the cookie alone carries it.
  }
}

/** On arrival on any page: keeps the parameters of the URL, first touch wins. */
export function captureAttrib() {
  if (typeof window === "undefined") return;
  const fresh = attribFromUrl(window.location.search, window.location.pathname);
  const old = readAttrib();
  const kept = keepFirst(old, fresh);
  if (kept && kept !== old) write(kept);
  // The cookie may have expired while localStorage still holds it, or the reverse: both are kept in step.
  else if (kept && !cleanAttrib(readCookie())) write(kept);
}

// ——— Prefill (what PERFMASTER already knows), browser side ———

const PREFILL_STORE = "nm_prefill";
export type Prefill = { email?: string; prenom?: string };

/** The prefill already fetched in this session, if any. */
export function cachedPrefill(): Prefill | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PREFILL_STORE);
    return raw ? (JSON.parse(raw) as Prefill) : null;
  } catch {
    return null;
  }
}

let pending: Promise<Prefill> | null = null;

/** One call per session at most, and only for a visitor who came with a PERFMASTER path id. */
export function loadPrefill(): Promise<Prefill> {
  pending ??= fetchPrefill().finally(() => {
    pending = null;
  });
  return pending;
}

async function fetchPrefill(): Promise<Prefill> {
  const cached = cachedPrefill();
  if (cached) return cached;
  if (!readAttrib()?.pm_pid) return {};
  let found: Prefill = {};
  try {
    const res = await fetch("/api/path/prefill/", { credentials: "same-origin", signal: AbortSignal.timeout(4000) });
    const body = (await res.json()) as Prefill;
    found = {
      ...(typeof body.email === "string" ? { email: body.email } : {}),
      ...(typeof body.prenom === "string" ? { prenom: body.prenom } : {}),
    };
  } catch {
    found = {};
  }
  try {
    window.sessionStorage.setItem(PREFILL_STORE, JSON.stringify(found));
  } catch {
    // Private mode: it is asked again next time, still once per page.
  }
  return found;
}

/** A parent sent by the PERFMASTER parents page: the path then speaks to them (vous) about their son. */
export const isParentVisit = () => readAttrib()?.utm_campaign === "pont-nextmoov-parents";
