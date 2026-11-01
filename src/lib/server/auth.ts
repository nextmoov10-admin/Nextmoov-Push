import "server-only";
import type { User } from "@supabase/supabase-js";
import { getAdmin } from "./admin";

function unauthorized() {
  return Response.json({ error: "unauthorized" }, { status: 401 });
}

/** Validates the Bearer access token. Returns the user or a 401 Response. */
export async function requireUser(request: Request): Promise<User | Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1];
  if (!token) return unauthorized();
  const { data, error } = await getAdmin().auth.getUser(token);
  if (error || !data.user) return unauthorized();
  return data.user;
}
