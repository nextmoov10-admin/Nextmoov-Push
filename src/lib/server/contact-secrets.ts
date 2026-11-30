import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

export type ContactSecret = {
  name: string;
  email: string;
  phone: string;
  mobile: boolean;
  source: string;
  reliability: string;
};

let secrets: Record<string, ContactSecret> | null = null;

/** After a removal rewrote the file. */
export const forgetSecrets = () => {
  secrets = null;
};

/** Written by npm run import:clubs, outside git and outside the browser bundle. */
export function contactSecret(id: string): ContactSecret | null {
  if (!secrets) {
    try {
      secrets = JSON.parse(
        readFileSync(
          path.join(process.cwd(), "data", "contact-secrets.json"),
          "utf8",
        ),
      ) as Record<string, ContactSecret>;
    } catch {
      console.error("contact-secrets: unreadable");
      return null;
    }
  }
  return Object.hasOwn(secrets, id) ? secrets[id] : null;
}
