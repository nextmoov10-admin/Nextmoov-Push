const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** A fixed editorial deadline, never a timer reset on page load. */
export function opportunityTiming(closesAt: string, now: number) {
  const deadline = Date.parse(closesAt);
  const remaining = deadline - now;
  const closed = !Number.isFinite(deadline) || remaining <= 0;
  if (closed)
    return { closed: true, urgent: false, label: "Candidatures closes" };
  const days = Math.floor(remaining / DAY);
  const hours = Math.floor((remaining % DAY) / HOUR);
  const minutes = Math.floor((remaining % HOUR) / 60_000);
  const label =
    days > 0
      ? `${days} j ${hours} h restantes`
      : hours > 0
        ? `${hours} h ${minutes} min restantes`
        : minutes > 0
          ? `${minutes} min restantes`
          : "Moins d’une minute restante";
  return { closed: false, urgent: remaining <= 2 * DAY, label };
}

/** Offers a player can still apply to. Before the clock is known, keep them all. */
export function openOpportunities<T extends { closesAt: string }>(
  items: T[],
  now: number | null,
) {
  return now === null
    ? items
    : items.filter((item) => !opportunityTiming(item.closesAt, now).closed);
}

export function formatClosing(closesAt: string) {
  if (!Number.isFinite(Date.parse(closesAt))) return "Date à confirmer";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  }).format(new Date(closesAt));
}
