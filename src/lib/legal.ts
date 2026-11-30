/** Who publishes the site. One place, read by every legal page and by the footer. */
export const publisher = {
  brand: "NextMoov",
  person: "Clément FRANCOIS",
  status: "entrepreneur individuel (EI)",
  tradeName: "CF Partners",
  siren: "934 843 210",
  siret: "934 843 210 00014",
  rcs: "R.C.S. Bastia 934 843 210",
  address: "50 Route de Canavaggia, Le Clos Palatino, 20290 Borgo, France",
  email: "contact@nextmoov.fr",
  vat: "TVA non applicable, article 293 B du Code général des impôts",
};

/** Date shown at the top of every legal page. Change it whenever a text changes. */
export const LEGAL_UPDATED = "29 novembre 2026";

export const legalPages = [
  { href: "/mentions-legales/", label: "Mentions légales" },
  { href: "/conditions/", label: "Conditions générales" },
  { href: "/confidentialite/", label: "Confidentialité" },
  { href: "/personnes-referencees/", label: "Vous êtes référencé ?" },
  { href: "/personnes-referencees/#retrait", label: "Retirer mes coordonnées" },
];
