// The player card as a tall picture (1080 × 1920, the size of a story), drawn
// in the browser. Nothing is sent anywhere: the picture is made from the profile on this device.
import type { Profile } from "./demo";

const W = 1080;
const H = 1920;
const GREEN = "#28f041";

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

export function cardPosition(position: string) {
  return position.startsWith("Milieu")
    ? "MC"
    : position === "Gardien"
      ? "GB"
      : position === "Attaquant" || position === "Ailier"
        ? "AT"
        : position.startsWith("Défenseur") || position === "Latéral"
          ? "DF"
          : "JO";
}

/** Draws the card. Returns a PNG, or null when the browser cannot make one. */
export async function drawCard(profile: Profile): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) return null;
  await document.fonts?.ready;
  const font = (weight: number, size: number) => `${weight} ${size}px Manrope, Arial, sans-serif`;
  const [logo, photo] = await Promise.all([
    load("/images/brand-nextmoov.webp"),
    profile.photo ? load(profile.photo) : Promise.resolve(null),
  ]);

  c.fillStyle = "#0a0b0b";
  c.fillRect(0, 0, W, H);
  // The portrait fills the upper part, fading into the card.
  const top = 1120;
  if (photo) {
    const scale = Math.max(W / photo.naturalWidth, top / photo.naturalHeight);
    const w = photo.naturalWidth * scale;
    const h = photo.naturalHeight * scale;
    c.drawImage(photo, (W - w) / 2, Math.min(0, (top - h) / 3), w, h);
  } else {
    const light = c.createRadialGradient(W / 2, 520, 40, W / 2, 520, 760);
    light.addColorStop(0, "#1d2422");
    light.addColorStop(1, "#0a0b0b");
    c.fillStyle = light;
    c.fillRect(0, 0, W, top);
    c.fillStyle = "#f4f5f3";
    c.font = font(800, 300);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(`${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`.toUpperCase(), W / 2, 560);
  }
  const shade = c.createLinearGradient(0, 520, 0, top);
  shade.addColorStop(0, "rgba(10,11,11,0)");
  shade.addColorStop(1, "#0a0b0b");
  c.fillStyle = shade;
  c.fillRect(0, 520, W, top - 520 + 2);
  const head = c.createLinearGradient(0, 0, 0, 300);
  head.addColorStop(0, "rgba(10,11,11,0.75)");
  head.addColorStop(1, "rgba(10,11,11,0)");
  c.fillStyle = head;
  c.fillRect(0, 0, W, 300);

  c.textBaseline = "alphabetic";
  if (logo) c.drawImage(logo, 72, 84, (logo.naturalWidth / logo.naturalHeight) * 92, 92);
  c.textAlign = "right";
  c.fillStyle = "#f4f5f3";
  c.font = font(700, 34);
  c.fillText("SAISON 26/27", W - 72, 144);

  // Position, name, club.
  const code = cardPosition(profile.position);
  c.textAlign = "left";
  c.fillStyle = GREEN;
  c.font = font(800, 150);
  c.fillText(code, 72, 1080);
  c.fillStyle = "#d5d9d5";
  c.font = font(600, 34);
  c.fillText(profile.position.toUpperCase(), 72 + c.measureText("").width, 1130);

  const fit = (text: string, weight: number, size: number, max: number) => {
    let s = size;
    do c.font = font(weight, s);
    while (c.measureText(text).width > max && (s -= 4) > 40);
  };
  c.fillStyle = "#f4f5f3";
  c.font = font(500, 60);
  c.fillText(profile.firstName, 72, 1250);
  const last = (profile.lastName || "").toUpperCase();
  fit(last, 800, 132, W - 144);
  c.fillText(last, 72, 1380);
  c.fillStyle = "#b9beba";
  fit([profile.club, profile.level].filter(Boolean).join(" · "), 500, 40, W - 144);
  c.fillText([profile.club, profile.level].filter(Boolean).join(" · "), 72, 1446);

  // Six figures, as on the card of the app.
  const stats: [string, string][] = [
    [profile.matches || "—", "MATCHS"],
    [profile.goals || "—", "BUTS"],
    [profile.assists || "—", "PASSES D."],
    [profile.age || "—", "ÂGE"],
    [profile.height || "—", "TAILLE CM"],
    [profile.foot === "Droit" ? "D" : profile.foot === "Gauche" ? "G" : profile.foot ? "2" : "—", "PIED"],
  ];
  c.strokeStyle = "rgba(255,255,255,0.16)";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(72, 1500);
  c.lineTo(W - 72, 1500);
  c.stroke();
  const col = (W - 144) / 6;
  stats.forEach(([value, label], i) => {
    const x = 72 + col * i + col / 2;
    c.textAlign = "center";
    c.fillStyle = "#f4f5f3";
    c.font = font(800, 64);
    c.fillText(String(value), x, 1600);
    c.fillStyle = "#8d938f";
    c.font = font(700, 22);
    c.fillText(label, x, 1644);
  });
  c.beginPath();
  c.moveTo(72, 1690);
  c.lineTo(W - 72, 1690);
  c.stroke();

  c.textAlign = "left";
  c.fillStyle = "#8d938f";
  c.font = font(500, 26);
  c.fillText("Statistiques déclarées par le joueur", 72, 1760);
  c.textAlign = "right";
  c.fillStyle = "#f4f5f3";
  c.font = font(800, 40);
  c.fillText("nextmoov.fr", W - 72, 1830);
  c.textAlign = "left";
  c.fillStyle = GREEN;
  c.fillText("MAKE YOUR MOVE", 72, 1830);

  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

/** Shares the card where the phone allows it, saves it otherwise. False when nothing could be made. */
export async function exportCard(profile: Profile): Promise<boolean> {
  const blob = await drawCard(profile);
  if (!blob) return false;
  const name = `carte-${`${profile.firstName}-${profile.lastName}`.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "joueur"}.png`;
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      // Closing the share sheet is not a failure; anything else falls back to a download.
      if ((e as Error).name === "AbortError") return true;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
