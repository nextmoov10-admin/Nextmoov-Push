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
  // The guides below are first drafts, to be reviewed by the NextMoov team.
  [
    "kit",
    [
      "Choisis un maillot et un short à ta taille : ni serrés, ni flottants. Tu dois pouvoir lever les bras, sprinter et tacler sans rien réajuster.",
      "Adapte-toi à la météo. Par temps froid, ajoute une première couche fine sous le maillot plutôt qu’un vêtement épais. Sous la pluie, prévois une tenue de rechange pour l’après-match.",
      "Ne découvre jamais un équipement le jour d’un essai. Porte ta tenue au moins deux fois à l’entraînement avant, chaussettes et protège-tibias compris.",
      "Le jour J, viens avec une tenue propre et sobre. Le staff regarde ton jeu, mais il remarque aussi le sérieux de ta préparation.",
    ],
  ],
  [
    "mindset",
    [
      "Un club qui ne répond pas ne juge pas ton niveau : la plupart des messages arrivent au mauvais moment de la saison. Note la date de ton envoi et prévois une seule relance, polie, deux semaines plus tard.",
      "Fixe-toi des objectifs que tu contrôles : trois contacts par semaine, une vidéo à jour, un profil complet. Tu ne décides pas des réponses, tu décides de ta régularité.",
      "Après un refus, demande simplement ce qui a manqué. Une phrase de retour d’un coach vaut plus que dix candidatures de plus.",
      "Garde un équilibre : sommeil, études ou travail, amis. Un joueur reposé et entouré est plus constant qu’un joueur qui ne pense qu’à sa prochaine réponse.",
    ],
  ],
  [
    "fuel",
    [
      "Prends ton dernier vrai repas environ trois heures avant le match : des féculents (pâtes, riz, semoule), une portion de protéines légères et peu de gras. Choisis des aliments que tu connais déjà.",
      "Bois de l’eau régulièrement dans la journée, par petites quantités, plutôt qu’une grande bouteille juste avant le coup d’envoi. Garde une gourde avec toi dans le vestiaire.",
      "Évite les nouveautés le jour J : pas de plat inhabituel, pas de boisson énergisante. Si tu as faim une heure avant, une banane ou une compote suffit.",
      "Après l’effort, bois et mange dans l’heure pour récupérer. Si tu as une allergie ou un besoin de santé particulier, demande conseil à ton médecin : ces repères sont généraux.",
    ],
  ],
  [
    "freedom",
    [
      "Les premières minutes d’un essai servent à te mettre en confiance. Joue simple : un contrôle propre, une passe juste, un replacement rapide. La prise de risque vient ensuite.",
      "Montre ce que tu fais le mieux à ton poste plutôt que tout ce que tu sais faire. Un coach retient une qualité nette, pas une liste de gestes.",
      "Une erreur n’arrête pas ton essai. Ce que le staff observe, c’est ta réaction : tu te replaces, tu redemandes le ballon, tu continues de parler à tes partenaires.",
      "Parle sur le terrain. Annoncer « seul », « ça vient » ou « je prends » montre que tu lis le jeu, même quand tu n’as pas le ballon.",
    ],
  ],
  [
    "boots",
    [
      "Sur terrain sec ou synthétique, choisis des crampons moulés ou une semelle pour synthétique : ils répartissent mieux les appuis. Garde les crampons vissés pour les pelouses grasses.",
      "Renseigne-toi sur la surface avant un essai et, dans le doute, apporte deux paires. Arriver avec la mauvaise semelle te coûte des appuis dès l’échauffement.",
      "N’étrenne jamais une paire neuve en match. Porte-la d’abord sur plusieurs entraînements pour l’assouplir et éviter les ampoules.",
      "Après chaque séance, retire la terre, laisse sécher à l’air libre, loin d’un radiateur, et vérifie le serrage des crampons vissés.",
    ],
  ],
]);

export function guideParagraphs(id: string): string[] | null {
  return paragraphs.get(id) ?? null;
}
