/**
 * What Stripe shows above the pay button, and what the session keeps in its metadata.
 * The buyer accepts the conditions, asks for the service to start at once (the withdrawal
 * clause relies on it), and says in which capacity they pay: as an adult for themselves, or
 * as the legal representative of the player. Stripe keeps the session with its date and the
 * payer's e-mail: that is the record of the agreement.
 */
export const CONSENT_VERSION = "2026-11-24";

export function checkoutTerms(site: string, payer: "self" | "parent" = "self", firstName = "") {
  // Nothing but a name reaches the text Stripe renders as Markdown.
  firstName = firstName.replace(/[^\p{L}\s'’-]/gu, "").trim();
  const who =
    payer === "parent"
      ? `En validant, vous confirmez être le représentant légal de ${firstName || "ce joueur"} et l’autorisez à utiliser NextMoov.`
      : "En validant, vous confirmez avoir 18 ans ou plus.";
  return {
    submit: {
      message: `${who} Vous acceptez les [conditions générales](${site}/conditions/) et la [politique de confidentialité](${site}/confidentialite/), et demandez l’accès immédiat au service. Vous gardez 14 jours pour vous rétracter ; un contact déjà débloqué ne peut plus être repris.`,
    },
  };
}

/** Added to the metadata of a session, so that the agreement can be read back later. */
export const consentRecord = (payer: "self" | "parent") => ({
  consent: payer === "parent" ? "representant-legal" : "majeur",
  consent_version: CONSENT_VERSION,
});
