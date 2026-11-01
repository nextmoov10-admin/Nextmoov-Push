import "server-only";

/** Guide text. It stays on the server and is sent only to Medium and Premium players. */
const paragraphs = new Map<string, string[]>([
  [
    "message",
    [
      "Commence par une présentation courte : ton prénom, ton âge, ton poste et ton niveau actuel. Explique ensuite pourquoi tu contactes cet interlocuteur en particulier.",
      "Ajoute un lien vers ton CV et, si tu en as une, une vidéo courte dans laquelle tu es clairement identifiable. Reste factuel : décris ton expérience et ta disponibilité.",
      "Termine par une question simple : « Seriez-vous disponible pour échanger sur les besoins de votre équipe pour la prochaine saison ? » Un message précis est plus facile à traiter qu’une demande générale.",
      "Exemple à adapter : Bonjour, je m’appelle Alex, j’ai 19 ans et j’évolue au poste de milieu central en Régional 2. Je recherche un projet pour progresser. Puis-je vous transmettre mon profil pour votre prochain recrutement ?",
    ],
  ],
  [
    "cv",
    [
      "Présente ton poste, ton pied fort, ta catégorie, ton club actuel et ta disponibilité. Place ces informations en haut de la page.",
      "Pour chaque saison, indique le club, le niveau et les statistiques que tu peux justifier. Une information fiable vaut mieux qu’un chiffre flatteur.",
      "Ajoute un lien vers tes séquences de match et une manière de te joindre. Relis ton document sur téléphone avant de l’envoyer.",
    ],
  ],
  [
    "trial",
    [
      "Confirme le lieu, l’horaire et le matériel attendu avec l’organisateur. Prévois ton trajet et une marge pour arriver à l’heure.",
      "Prépare une présentation simple de ton parcours. Écoute les consignes du staff et concentre-toi sur ce que tu sais faire dans ton poste.",
      "Après l’essai, remercie ton interlocuteur et demande quelle sera la prochaine étape. Note la date de retour annoncée dans ton suivi de démarches.",
    ],
  ],
]);

export function guideParagraphs(id: string): string[] | null {
  return paragraphs.get(id) ?? null;
}
