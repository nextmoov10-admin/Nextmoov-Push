import "server-only";
import { getAdmin } from "./admin";

/**
 * What /admin asks of the search engine, and what the engine says back. All of
 * it lives in `scraper_settings`, which the engine reads through /api/ingest:
 * nobody needs the server to pause it, hurry it or see what it is doing.
 */
export type EngineControl = {
  paused: boolean;
  /** Seconds between two sites. */
  pauseSeconds: number;
  /** Clubs to visit before anything else, in order. */
  priority: string[];
  /** Ask the open sources again now, without waiting for the week to end. */
  discoverNow: boolean;
  /** Dollars the model readings may cost in a day. Every visit comes with its reading. */
  aiDailyUsd: number;
};
export type EngineBeat = {
  at: string;
  state: "visiting" | "idle" | "paused" | "discovering";
  club?: string;
  due?: number;
  /** Readings today: dollars spent, the day's ceiling, and why they stopped (key, credit, budget). */
  ai?: { usd: number; limit: number; blocked?: "key" | "credit" | "budget" };
  /** Per country: clubs read with the model out of the clubs that can be read. */
  progress?: Record<string, { read: number; total: number }>;
};
export type EngineEvent = {
  at: string;
  club?: string;
  status?: string;
  pages?: number;
  found?: number;
  added?: number;
  offers?: number;
  note?: string;
  discover?: string;
  known?: number;
  contacts?: number;
  error?: string;
};

export const defaultControl: EngineControl = { paused: false, pauseSeconds: 15, priority: [], discoverNow: false, aiDailyUsd: 10 };
export const AI_DAILY_MAX = 200;
const JOURNAL = 200;

async function read<T>(key: string, fallback: T): Promise<T> {
  const { data, error } = await getAdmin().from("scraper_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw error;
  return (data?.value as T | undefined) ?? fallback;
}
async function write(key: string, value: unknown) {
  const { error } = await getAdmin()
    .from("scraper_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
}

export async function engineControl(): Promise<EngineControl> {
  const stored = await read<Partial<EngineControl>>("control", {});
  const seconds = Number(stored.pauseSeconds);
  return {
    paused: stored.paused === true,
    pauseSeconds: Number.isFinite(seconds) ? Math.min(300, Math.max(5, Math.round(seconds))) : defaultControl.pauseSeconds,
    priority: Array.isArray(stored.priority) ? stored.priority.filter((k) => typeof k === "string").slice(0, 50) : [],
    discoverNow: stored.discoverNow === true,
    aiDailyUsd: Number.isFinite(Number(stored.aiDailyUsd)) && stored.aiDailyUsd !== null
      ? Math.min(AI_DAILY_MAX, Math.max(0, Number(stored.aiDailyUsd)))
      : defaultControl.aiDailyUsd,
  };
}
export async function setEngineControl(change: Partial<EngineControl>) {
  const next = { ...(await engineControl()), ...change };
  await write("control", next);
  return next;
}

export const engineBeat = () => read<EngineBeat | null>("heartbeat", null);
export const setEngineBeat = (beat: Omit<EngineBeat, "at">) => write("heartbeat", { ...beat, at: new Date().toISOString() });

export const engineJournal = () => read<EngineEvent[]>("journal", []);
/** Newest first, the last two hundred. No coordinate ever goes in: only what happened. */
export async function noteEngine(event: Omit<EngineEvent, "at">) {
  const list = await engineJournal().catch(() => [] as EngineEvent[]);
  await write("journal", [{ ...event, at: new Date().toISOString() }, ...list].slice(0, JOURNAL));
}
