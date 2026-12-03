import { ATTRIB_STORE, cleanAttrib } from "@/lib/attribution";
import { prefillFromPerfmaster } from "@/lib/server/attribution";
import { tooMany } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

const answer = (body: object) =>
  Response.json(body, { headers: { "cache-control": "no-store, private" } });

/**
 * The e-mail and first name PERFMASTER already has for this visitor, to fill the sign-up form.
 * The path id is read from the nm_attrib cookie only, never from a parameter. {} when unknown.
 */
export async function GET(request: Request) {
  if (tooMany(request, 20, "path-prefill")) return answer({});
  const raw = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((c) => c.startsWith(`${ATTRIB_STORE}=`))
    ?.slice(ATTRIB_STORE.length + 1);
  if (!raw) return answer({});
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(decodeURIComponent(raw));
  } catch {
    return answer({});
  }
  const pid = cleanAttrib(parsed)?.pm_pid;
  if (!pid) return answer({});
  return answer(await prefillFromPerfmaster(pid));
}
