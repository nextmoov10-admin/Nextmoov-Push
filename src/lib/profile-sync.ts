import type { Profile } from "./demo";
import { getSupabase } from "./supabase";

type Answers = { position?: string; level?: string; goal?: string };

async function call(method: "GET" | "PUT", body?: unknown): Promise<Response | null> {
  try {
    const token = (await getSupabase()?.auth.getSession())?.data.session?.access_token;
    if (!token) return null;
    return await fetch("/api/profile/", {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return null;
  }
}

export type ServerCareer = { xp: number; guidesRead: string[]; cardStyle: string };
type Kept = Partial<Profile> & { career?: ServerCareer };

/**
 * The profile kept on the server, with the portrait and the Vestiaire. `undefined` when it
 * could not be read (offline, server down): the device keeps what it has. `null` when the
 * player has saved none yet.
 */
export async function readServerProfile(): Promise<{ profile: Kept | null; answers: Answers } | undefined> {
  const res = await call("GET");
  if (!res?.ok) return undefined;
  const body = (await res.json().catch(() => null)) as { profile?: Kept | null; answers?: Answers } | null;
  if (body?.profile?.photo !== undefined) sentPhoto = body.profile.photo;
  return body ? { profile: body.profile ?? null, answers: body.answers ?? {} } : undefined;
}

// The portrait weighs as much as everything else a hundred times over: sent only when it changes.
let sentPhoto: string | null = null;

/** Sends the profile and the Vestiaire. Failures are silent: the next change tries again. */
export async function saveServerProfile(profile: Profile, answers?: Answers, career?: ServerCareer) {
  const { photo, ...rest } = profile;
  const changed = photo !== (sentPhoto ?? "");
  const res = await call("PUT", { profile: changed ? { ...rest, photo } : rest, answers, career });
  if (res?.ok && changed) sentPhoto = photo;
}
