import type { Club } from "@/lib/catalogue";

export function ClubCrest({ club }: { club: Club }) {
  return (
    <span className={`club-crest ${club.logo ? "has-logo" : ""}`}>
      {club.logo ? (
        <img src={club.logo} width={96} height={96} loading="lazy" alt="" />
      ) : (
        club.initials
      )}
    </span>
  );
}
