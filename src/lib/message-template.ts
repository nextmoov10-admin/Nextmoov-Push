// The first message a player sends to a contact: wording given by the founders (2026-11-28),
// filled with what the profile already knows. What is missing stays between brackets.
import type { Profile } from "./demo";

export type MessageKind = "sms" | "email";

const or = (value: string | undefined, placeholder: string) => value?.trim() || placeholder;

export function messageTemplate(
  kind: MessageKind,
  p: Profile,
  extra: { coach?: string; email?: string } = {},
): { subject: string; text: string } {
  const full = [p.firstName.trim(), p.lastName.trim().toUpperCase()].filter(Boolean).join(" ") || "[Prénom NOM]";
  // The contact's name is used as it is: nothing tells whether to write Monsieur or Madame.
  const hello = extra.coach?.trim() ? `Bonjour ${extra.coach.trim()},` : "Bonjour Monsieur [Nom du coach],";
  const where = [p.club.trim(), p.level.trim()].filter(Boolean).join(" – ") || "[Club – Niveau de compétition]";
  const who = `Je suis ${full}, j’ai ${or(p.age, "[X]")} ans et j’évolue actuellement au poste de ${or(p.position, "[Poste]")} au sein de ${where}.`;
  const figures = [
    p.matches && `${p.matches} match${Number(p.matches) > 1 ? "s" : ""}`,
    p.goals && `${p.goals} but${Number(p.goals) > 1 ? "s" : ""}`,
    p.assists && `${p.assists} passe${Number(p.assists) > 1 ? "s" : ""} décisive${Number(p.assists) > 1 ? "s" : ""}`,
  ].filter(Boolean);
  const proof = `Voici les éléments pour découvrir mon profil :

* CV sportif : [Insérer le lien]
* Vidéo highlights : ${or(p.video, "[Insérer le lien]")}
* Statistiques de la saison en cours : ${figures.join(", ") || "[Insérer les statistiques]"}`;
  const text =
    kind === "sms"
      ? `${hello}

Je me permets de vous contacter afin de vous présenter mon profil.

${who}

Je souhaiterais vous présenter mon profil pour la prochaine saison.

${proof}

Je serais ravi de pouvoir échanger avec vous et je suis disponible, si vous le souhaitez, pour venir effectuer un essai au sein de votre club.

Merci pour votre temps et bonne journée.

${full}`
      : `${hello}

Je me permets de vous contacter afin de vous présenter mon profil pour la prochaine saison.

${who}

${proof}

Je serais ravi de pouvoir échanger avec vous et reste disponible, si vous le souhaitez, pour venir effectuer un essai au sein de votre club.

Je vous remercie pour votre temps et l’attention portée à ma candidature.

Sportivement,

${full}
[Téléphone]
${or(extra.email, "[Adresse e-mail]")}`;
  return { subject: `Candidature – ${full}${p.position.trim() ? `, ${p.position.trim()}` : ""}`, text };
}
