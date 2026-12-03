import "server-only";
import { createHash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizePhone } from "@/lib/contact-rules";
import { CONTACT_MOVES } from "@/lib/plans";
import { everyRow, getAdmin } from "./admin";
import { forgetSecrets } from "./contact-secrets";
import { forgetContent } from "./content";
import { cleanValue, forgetPublished } from "./findings";

export type Coordinate = { kind: "phone" | "email"; value: string };

/** What someone typed in the removal form, as the base writes it. Null when it is neither. */
export function readCoordinate(raw: string): Coordinate | null {
  const kind = raw.includes("@") ? "email" : "phone";
  const value = cleanValue(kind, raw);
  return value ? { kind, value } : null;
}

const hashOf = (value: string) => createHash("sha256").update(`nextmoov-optout|${value}`).digest("hex");
const same = (a: unknown, value: string) =>
  typeof a === "string" && a !== "" && (normalizePhone(a) ?? a.trim().toLowerCase()) === value;

let listed: { at: number; hashes: Set<string> } | null = null;

/** True when the owner of this coordinate asked never to be listed. */
export async function optedOut(value: string): Promise<boolean> {
  if (!listed || Date.now() - listed.at > 60_000) {
    try {
      const rows = await everyRow<{ value_hash: string }>((from, to) =>
        getAdmin().from("contact_optouts").select("value_hash").order("value_hash").range(from, to),
      );
      listed = { at: Date.now(), hashes: new Set(rows.map((r) => r.value_hash)) };
    } catch (error) {
      // An unreadable list must not stop the crawler; nothing is published without the team anyway.
      console.error(`optouts: ${(error as { code?: string }).code}`);
      listed = { at: Date.now(), hashes: listed?.hashes ?? new Set() };
    }
  }
  return listed.hashes.has(hashOf(value));
}

/**
 * Takes a coordinate out of everything: the exclusion list first, then the review queue, the
 * published contacts and the accounts of the players who had unlocked it, who get their Moov back.
 * Returns how many published contacts were removed.
 */
export async function removeCoordinate(
  { kind, value }: Coordinate,
  origin: "form" | "link" | "admin",
  by: string | null,
): Promise<number> {
  const admin = getAdmin();
  const now = new Date().toISOString();

  // 1. Never again: the crawler checks this list before it proposes anything.
  const listing = await admin
    .from("contact_optouts")
    .upsert({ value_hash: hashOf(value), kind, origin }, { onConflict: "value_hash", ignoreDuplicates: true });
  if (listing.error) throw listing.error;
  listed = null;

  // 2. What the crawler found: the coordinate itself is erased from the queue.
  const found = await admin.from("contact_findings").delete().eq("value", value);
  if (found.error) throw found.error;

  // 3. Published contacts, typed in the admin or imported.
  const ids = new Set<string>();
  const managed = await everyRow<{ id: string; private: Record<string, unknown> | null }>((from, to) =>
    admin
      .from("content_items")
      .select("id, private")
      .eq("kind", "contact")
      .not("private", "is", null)
      .order("id")
      .range(from, to),
  );
  for (const row of managed)
    if (same(row.private?.email, value) || same(row.private?.phone, value)) ids.add(row.id);

  const file = path.join(process.cwd(), "data", "contact-secrets.json");
  try {
    const secrets = JSON.parse(readFileSync(file, "utf8")) as Record<string, { email?: string; phone?: string }>;
    let changed = false;
    for (const [id, s] of Object.entries(secrets))
      if (same(s.email, value) || same(s.phone, value)) {
        ids.add(id);
        delete secrets[id];
        changed = true;
      }
    if (changed) {
      writeFileSync(`${file}.tmp`, JSON.stringify(secrets));
      renameSync(`${file}.tmp`, file);
      forgetSecrets();
    }
  } catch {
    console.error("removals: contact-secrets unreadable");
  }

  for (const id of ids) {
    // Hidden for everyone, and nothing left to reveal.
    const hide = await admin.from("content_items").upsert({
      kind: "contact",
      id,
      data: {},
      private: null,
      hidden: true,
      updated_at: now,
      updated_by: by,
    });
    if (hide.error) throw hide.error;

    // 4. The players who had it get their Moov back.
    const owners = await everyRow<{ user_id: string; moves: number }>((from, to) =>
      admin
        .from("purchases")
        .select("user_id, moves")
        .eq("item_type", "contact")
        .eq("item_id", id)
        .order("user_id")
        .range(from, to),
    );
    for (const owner of owners) {
      const refund = await admin.rpc("refund_purchase", {
        p_user: owner.user_id,
        p_type: "contact",
        p_id: id,
        p_reference: `removal:${id}:${owner.user_id}`,
      });
      if (refund.error) throw refund.error;
      // A contact that came with the subscription cost nothing: the player still gets one Moov.
      if (owner.moves === 0) {
        const gift = await admin.rpc("credit_moves", {
          p_user: owner.user_id,
          p_amount: CONTACT_MOVES,
          p_kind: "refund",
          p_reference: `removal-gift:${id}:${owner.user_id}`,
          p_label: "Remboursement : contact retiré à la demande de la personne",
        });
        if (gift.error) throw gift.error;
      }
    }
    const reports = await admin.from("contact_reports").delete().eq("contact_id", id);
    if (reports.error) throw reports.error;
  }
  forgetContent();
  forgetPublished();
  return ids.size;
}
