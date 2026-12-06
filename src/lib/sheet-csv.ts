// The table of /admin as a file a spreadsheet opens, and back. Nothing here reads the base:
// the same code writes the file on the server and is tested without it.

export const SHEET_COLUMNS = {
  pending: ["Référence", "Club", "Pays", "Fonction", "Nom", "Contact", "Niveau", "Catégorie", "Source", "Avis", "Valider"],
  published: ["Référence", "Club", "Pays", "Fonction", "Nom", "Contact", "Niveau", "Catégorie", "Source", "En ligne"],
} as const;
export type SheetView = keyof typeof SHEET_COLUMNS;

/** One line of the table of /admin. */
export type Avis = "sure" | "check" | "off" | "hold" | "unread";
export type TableRow = {
  id: string;
  clubId: string;
  club: string;
  country: string;
  role: string;
  name: string;
  kind: "phone" | "email";
  value: string;
  level: string;
  /** Age category (U15, U17, Senior, etc.). */
  category: string;
  /** Pages or files the contact comes from. */
  sources: string[];
  /** The club's own site, when it has one. */
  site: string;
  /** Pending: what the sorting says. Published: empty. */
  avis: Avis | "";
  why: string;
  /** Published: shown to players. */
  online: boolean;
};

/** A spreadsheet runs a cell that starts with one of these as a formula. */
const RISKY = /^[=+\-@\t\r]/;
const guard = (v: string) => (RISKY.test(v) ? `'${v}` : v);
const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;

/**
 * A phone as a spreadsheet keeps it: with a space in it, the cell stays text and neither the
 * leading zero nor the plus is lost. « 06 12 34 56 78 » already has spaces.
 */
export const phoneCell = (v: string) => (/^\+\d+$/.test(v) ? `${v.slice(0, 3)} ${v.slice(3)}` : v);

/** Lines of cells as a file for Excel: semicolons, quotes everywhere, a mark that says UTF-8. */
export function toCsv(header: readonly string[], lines: string[][], phoneColumn = -1): string {
  const body = lines.map((l) => l.map((v, i) => quote(i === phoneColumn ? phoneCell(v) : guard(v))).join(";"));
  return `﻿${[header.map(quote).join(";"), ...body].join("\r\n")}\r\n`;
}

/** Cells of a file, whatever separates them (semicolon, comma or tab) and however it quotes. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const first = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => first.split(ch).length;
  const sep = count(";") >= count(",") && count(";") >= count("\t") ? ";" : count("\t") > count(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) row.push(cell), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const plainHead = (v: string) =>
  v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const FIELDS: Record<string, string> = {
  reference: "id", club: "club", pays: "country", fonction: "role", nom: "name", contact: "value",
  niveau: "level", categorie: "category", source: "source", valider: "answer", enligne: "answer",
};
export type SheetLine = { line: number; id: string; club?: string; country?: string; role?: string; name?: string; value?: string; level?: string; category?: string; source?: string; answer?: string };

/**
 * The lines of an edited file, each cell under the name of its column. A column the file does
 * not hold stays undefined: it then changes nothing. The first line must name the columns.
 */
export function readSheet(text: string): { lines: SheetLine[]; error?: string } {
  const rows = parseCsv(text);
  if (rows.length < 2) return { lines: [], error: "Ce fichier est vide." };
  const fields = rows[0].map((h) => FIELDS[plainHead(h)] ?? "");
  if (!fields.includes("id"))
    return { lines: [], error: "La colonne « Référence » manque : elle dit à quelle ligne du tableau chaque ligne du fichier correspond." };
  const lines = rows.slice(1).map((cells, i) => {
    const out: Record<string, string | number> = { line: i + 2 };
    fields.forEach((f, c) => {
      // The quote a cell was given on the way out (see `guard`) comes off on the way back.
      if (f) out[f] = (cells[c] ?? "").replace(/^'/, "").replace(/\s+/g, " ").trim();
    });
    return out as unknown as SheetLine;
  });
  return { lines };
}

/** « oui », « non », or nothing said. */
export function answerOf(raw: string | undefined): boolean | null {
  const v = plainHead(raw ?? "");
  if (["oui", "o", "x", "yes", "y", "vrai", "true"].includes(v) || raw?.trim() === "1") return true;
  if (["non", "n", "no", "faux", "false"].includes(v) || raw?.trim() === "0") return false;
  return null;
}

/** Two writings of one phone: a spreadsheet may drop the plus, the spaces or the leading zero. */
export const samePhone = (a: string, b: string) => {
  const digits = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").replace(/^33(?=\d{9}$)/, "");
  return digits(a) !== "" && digits(a) === digits(b);
};
