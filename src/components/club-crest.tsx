import type { Club } from "@/lib/catalogue";

/** A stable colour for a club without a logo: the same club always wears the same one. */
function hueOf(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

/**
 * The club's emblem: its logo, cut out on the page, or a shield drawn with its initials
 * when no logo is known yet. Every club has a picture.
 */
export function ClubCrest({ club }: { club: Club }) {
  if (club.logo)
    return (
      <span className="club-crest has-logo">
        <img src={club.logo} width={96} height={96} loading="lazy" alt="" />
      </span>
    );
  return (
    <span className="club-crest is-drawn" style={{ "--crest-hue": hueOf(club.id) } as React.CSSProperties}>
      <span>{club.initials}</span>
    </span>
  );
}
