import { Clock3, LockKeyhole } from "lucide-react";
import { formatClosing, opportunityTiming } from "@/lib/opportunity-time";

export function OpportunityDeadline({
  closesAt,
  now,
}: {
  closesAt: string;
  now: number | null;
}) {
  const timing = now === null ? null : opportunityTiming(closesAt, now);
  const Icon = timing?.closed ? LockKeyhole : Clock3;
  return (
    <div
      className={`opportunity-deadline ${timing?.closed ? "closed" : timing?.urgent ? "urgent" : ""}`}
    >
      <span>
        <Icon size={14} />
        <strong>{timing?.label ?? "Clôture des candidatures"}</strong>
      </span>
      <time dateTime={closesAt}>
        Clôture le {formatClosing(closesAt)} · Paris
      </time>
    </div>
  );
}
