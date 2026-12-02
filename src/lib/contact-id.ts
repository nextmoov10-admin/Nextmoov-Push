// The public id of a contact. It is shown to every browser (catalogue, addresses of the app), so it
// must say nothing about the coordinates it stands for: a plain hash of « role|e-mail|phone » let
// anyone test a guessed address or narrow a mobile number down to a dozen candidates. The id is
// keyed with a secret only the server holds. Server and scripts only: never import it in a component.
import { createHmac } from "node:crypto";

export function contactIdFor(clubKey: string, role: string, email: string, phone: string): string {
  const secret = process.env.CONTACT_ID_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (secret.length < 16) throw new Error("contact id: CONTACT_ID_SECRET (ou SUPABASE_SERVICE_ROLE_KEY) manquant");
  const mark = createHmac("sha256", secret).update(`${role}|${email}|${phone}`).digest("hex").slice(0, 6);
  // The mark is kept whole whatever the length of the club's key.
  return `${clubKey.slice(0, 56)}--${mark}`;
}
