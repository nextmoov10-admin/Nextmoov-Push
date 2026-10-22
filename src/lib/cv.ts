import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Profile } from "./demo";

const safe = (text: string) =>
  text
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\u0020-\u007e\u00a0-\u00ff]/g, "")
    .trim();

export async function createCv(profile: Profile) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(
    `CV football - ${safe(profile.firstName)} ${safe(profile.lastName)}`,
  );
  pdf.setAuthor("NEXT MOVE");
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.04, 0.04, 0.04),
    gray = rgb(0.38, 0.38, 0.38),
    green = rgb(40 / 255, 240 / 255, 65 / 255);
  const text = (
    value: string,
    x: number,
    y: number,
    size = 11,
    weight = false,
    color = dark,
  ) =>
    page.drawText(safe(value), {
      x,
      y,
      size,
      font: weight ? bold : regular,
      color,
      maxWidth: 500,
    });
  page.drawRectangle({
    x: 0,
    y: 651.89,
    width: 595.28,
    height: 190,
    color: dark,
  });
  text("NEXT MOVE", 38, 798, 12, true, green);
  text("PROFIL DE DEMONSTRATION", 365, 798, 8, false, rgb(0.74, 0.74, 0.74));
  const fullName = `${profile.firstName} ${profile.lastName}`;
  let nameSize = 32;
  while (
    bold.widthOfTextAtSize(safe(fullName), nameSize) > 515 &&
    nameSize > 13
  )
    nameSize--;
  text(fullName, 38, 735, nameSize, true, rgb(1, 1, 1));
  text(
    `${profile.position}  |  ${profile.age} ans  |  ${profile.level}`,
    38,
    704,
    12,
    false,
    green,
  );
  text(
    `${profile.city || profile.region} - ${profile.region}`,
    38,
    680,
    10,
    false,
    rgb(0.82, 0.82, 0.82),
  );
  const section = (label: string, y: number) => {
    text(label, 38, y, 10, true, gray);
    page.drawLine({
      start: { x: 38, y: y - 10 },
      end: { x: 557, y: y - 10 },
      thickness: 0.6,
      color: rgb(0.81, 0.81, 0.81),
    });
  };
  section("SUR LE TERRAIN", 615);
  const facts = [
    ["CLUB ACTUEL", profile.club || "Non renseigne"],
    ["POSTE PRINCIPAL", profile.position],
    ["POSTE SECONDAIRE", profile.secondary || "Non renseigne"],
    ["PIED FORT", profile.foot],
    ["TAILLE", profile.height ? `${profile.height} cm` : "Non renseignee"],
    ["NIVEAU", profile.level],
  ];
  facts.forEach(([label, value], i) => {
    const x = 38 + (i % 2) * 265;
    const y = 573 - Math.floor(i / 2) * 50;
    text(label, x, y, 8, false, gray);
    text(value.slice(0, 42), x, y - 17, 11, true);
  });
  section("MA SAISON 2026 - 2027", 420);
  [
    [profile.matches || "-", "MATCHS"],
    [profile.goals || "-", "BUTS"],
    [profile.assists || "-", "PASSES DECISIVES"],
  ].forEach(([value, label], i) => {
    const x = 38 + i * 177;
    text(value, x, 370, 30, true);
    text(label, x, 349, 8, false, gray);
  });
  text(
    "Statistiques declarees par le joueur, non verifiees.",
    38,
    324,
    8,
    false,
    gray,
  );
  section("MON PROJET", 284);
  text(profile.goal, 38, 253, 13, true);
  const words = safe(
    profile.bio ||
      "Presentation personnelle a completer depuis le profil NEXT MOVE.",
  ).split(/\s+/);
  let line = "",
    y = 230;
  for (const word of words) {
    const candidate = `${line} ${word}`.trim();
    if (regular.widthOfTextAtSize(candidate, 11) > 510) {
      text(line, 38, y);
      y -= 17;
      line = word;
    } else line = candidate;
    if (y < 128) break;
  }
  if (line && y >= 128) text(line, 38, y);
  if (profile.video) {
    text("VIDEO", 38, 97, 8, true, gray);
    text(profile.video.slice(0, 95), 38, 80, 8);
  }
  page.drawLine({
    start: { x: 38, y: 56 },
    end: { x: 557, y: 56 },
    thickness: 0.5,
    color: rgb(0.81, 0.81, 0.81),
  });
  text("NEXT MOVE - MAKE YOUR MOVE", 38, 37, 8, true, gray);
  text(
    "CV genere depuis le prototype. Donnees de demonstration.",
    255,
    37,
    7,
    false,
    gray,
  );
  return pdf.save();
}

export async function downloadCv(profile: Profile) {
  const bytes = await createCv(profile);
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CV-NEXT-MOVE-${profile.firstName}-${profile.lastName}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
