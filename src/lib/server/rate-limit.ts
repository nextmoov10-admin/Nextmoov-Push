import "server-only";

/**
 * Calls per hour and per address, for the entries that work without a login. Each use has its
 * own count (`bucket`): a page that polls its order must not close the payment form of
 * everyone behind the same school or mobile network. In memory: a restart forgets, which
 * only ever errs on the visitor's side.
 */
const HOUR = 3_600_000;
const counts = new Map<string, number[]>();
let swept = Date.now();

/** The address the request came from. An IPv6 visitor owns a whole /64: it counts as one. */
function addressOf(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().toLowerCase() || "local";
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const groups = head.split(":").filter(Boolean);
  if (ip.includes("::")) groups.push(...Array(Math.max(0, 8 - groups.length - tail.split(":").filter(Boolean).length)).fill("0"));
  return groups.slice(0, 4).join(":");
}

export function tooMany(request: Request, max: number, bucket: string) {
  const now = Date.now();
  // Old entries leave by age, never all at once: a flood of addresses cannot wipe the counts.
  if (now - swept > 600_000) {
    swept = now;
    for (const [key, times] of counts) if (!times.length || now - times[times.length - 1] > HOUR) counts.delete(key);
  }
  const key = `${bucket}|${addressOf(request)}`;
  const recent = (counts.get(key) ?? []).filter((at) => now - at < HOUR);
  // Past the limit nothing is added: the list of one address never grows beyond it.
  if (recent.length >= max) {
    counts.set(key, recent);
    return true;
  }
  recent.push(now);
  counts.set(key, recent);
  return false;
}
