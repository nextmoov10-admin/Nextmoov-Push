import "server-only";
import type { User } from "@supabase/supabase-js";
import { getAdmin } from "./admin";

function unauthorized() {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

function unavailable() {
  return Response.json({ error: "service_unavailable" }, { status: 503 });
}

/** Validates the Bearer access token. Returns the user or a 401 Response. */
export async function requireUser(request: Request): Promise<User | Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1];
  if (!token) return unauthorized();
  try {
    const { data, error } = await getAdmin().auth.getUser(token);
    if (error) {
      // Network or server-side failure is not the caller's fault.
      if (error.status === undefined || error.status >= 500 || error.name === "AuthRetryableFetchError")
        return unavailable();
      return unauthorized();
    }
    if (!data.user) return unauthorized();
    return data.user;
  } catch {
    return unavailable();
  }
}
