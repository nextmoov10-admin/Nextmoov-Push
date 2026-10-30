"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { NextMoveMascot } from "./next-move-mascot";

/** Decode and resize locally. Never send a prototype portrait to a server. */
async function preparePortrait(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choisis une photo JPG, PNG ou WebP.");
  if (file.size > 8 * 1024 * 1024)
    throw new Error("Cette photo dépasse 8 Mo. Choisis un fichier plus léger.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    const ratio = Math.min(
      1,
      640 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "#141714";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.82);
    if (data.length > 400_000) throw new Error();
    return data;
  } catch {
    throw new Error(
      "Impossible de lire cette photo. Essaie une autre image JPG, PNG ou WebP.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoPicker({
  value,
  onChange,
  onBusyChange,
}: {
  value: string;
  onChange: (value: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="photo-picker">
      <div className="photo-picker-row">
        <div className="photo-picker-preview">
          {value ? (
            <img src={value} alt="Aperçu de ta photo" />
          ) : (
            <NextMoveMascot role="player" closeUp />
          )}
        </div>
        <div className="photo-picker-controls">
          <strong>Ta carte, ton visage.</strong>
          <input
            ref={input}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp"
            aria-label="Photo de profil"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setBusy(true);
              onBusyChange(true);
              setError("");
              try {
                onChange(await preparePortrait(file));
              } catch (error) {
                setError((error as Error).message);
              } finally {
                setBusy(false);
                onBusyChange(false);
              }
            }}
          />
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Camera size={14} />
            {busy
              ? "Préparation…"
              : value
                ? "Choisir une autre photo"
                : "Choisir ma photo"}
          </button>
          {value && (
            <button
              type="button"
              className="photo-remove"
              disabled={busy}
              onClick={() => {
                onChange("");
                setError("");
              }}
            >
              Retirer ma photo
            </button>
          )}
        </div>
      </div>
      <p>
        Facultatif · JPG, PNG ou WebP · 8 Mo maximum. Choisis un portrait
        centré. Dans cet aperçu, ta photo reste uniquement dans ce navigateur.
      </p>
      {busy && <p role="status">Préparation de ta photo…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
