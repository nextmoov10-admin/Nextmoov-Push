"use client";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  LockKeyhole,
  Video,
} from "lucide-react";
import { PhotoPicker } from "./photo-picker";
import { positions, regions, type Profile } from "@/lib/demo";
export function ProfileWizard({
  profile,
  onSave,
}: {
  profile: Profile;
  onSave: (p: Profile) => void;
}) {
  const [draft, setDraft] = useState(profile);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const change = (key: keyof Profile, value: string) =>
    setDraft((p) => ({ ...p, [key]: value }));
  const field = (
    key: keyof Profile,
    label: string,
    placeholder = "",
    type = "text",
  ) => (
    <label className="form-field" key={key}>
      <span>{label}</span>
      <input
        type={type}
        value={draft[key]}
        placeholder={placeholder}
        onChange={(e) => change(key, e.target.value)}
        maxLength={key === "bio" ? 500 : 100}
        min={key === "age" ? 9 : key === "height" ? 100 : 0}
        max={key === "age" ? 80 : key === "height" ? 230 : 999}
      />
    </label>
  );
  const select = (key: keyof Profile, label: string, options: string[]) => (
    <label className="form-field" key={key}>
      <span>{label}</span>
      <select value={draft[key]} onChange={(e) => change(key, e.target.value)}>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const next = () => {
    if (
      step === 0 &&
      (!draft.firstName.trim() ||
        !draft.lastName.trim() ||
        !draft.age ||
        Number(draft.age) < 9 ||
        Number(draft.age) > 80)
    ) {
      setError(
        "Renseigne un prénom, un nom et un âge compris entre 9 et 80 ans.",
      );
      return;
    }
    if (step === 2 && draft.video) {
      try {
        const url = new URL(draft.video);
        if (
          url.protocol !== "https:" ||
          ![
            "youtube.com",
            "www.youtube.com",
            "youtu.be",
            "vimeo.com",
            "www.vimeo.com",
          ].includes(url.hostname)
        )
          throw new Error();
      } catch {
        setError("Utilise un lien HTTPS YouTube ou Vimeo valide.");
        return;
      }
    }
    setError("");
    if (step < 2) setStep(step + 1);
    else
      onSave({
        ...draft,
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
      });
  };
  return (
    <div className="wizard">
      <div className="wizard-header">
        <span className="eyebrow">TON HISTOIRE COMMENCE ICI</span>
        <h2>
          {
            [
              "Faisons connaissance.",
              "Parlons football.",
              "Fais la différence.",
            ][step]
          }
        </h2>
        <p>
          {
            [
              "Quelques informations pour donner vie à ta carte joueur.",
              "Ton poste, ton parcours et les chiffres de ta saison.",
              "Tes ambitions et ta personnalité comptent aussi.",
            ][step]
          }
        </p>
        <div className="wizard-steps">
          {["Toi", "Ton football", "Ton projet"].map((s, i) => (
            <span key={s} className={i <= step ? "current" : ""}>
              <i>{i < step ? <Check size={12} /> : i + 1}</i>
              {s}
            </span>
          ))}
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        <div className="wizard-body">
          {step === 0 && (
            <>
              <PhotoPicker
                onBusyChange={setPhotoBusy}
                value={draft.photo}
                onChange={(photo) => change("photo", photo)}
              />
              <div className="form-grid">
                {field("firstName", "Prénom *", "Ton prénom")}
                {field("lastName", "Nom *", "Ton nom")}
                {field("age", "Âge *", "19", "number")}
                {select("region", "Région", regions)}
                {field("city", "Ville", "Ta ville")}
              </div>
              <div className="form-note">
                <LockKeyhole size={16} />
                <span>
                  Profil de démonstration : aucun compte n’est créé. Utilise des
                  informations fictives pour explorer le parcours.
                </span>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <div className="form-grid">
                {select("position", "Poste principal", positions)}
                {select("secondary", "Poste secondaire", ["", ...positions])}
                {field("club", "Club actuel", "Ton club ou Sans club")}
                {select("level", "Niveau actuel", [
                  "Départemental",
                  "Régional 3",
                  "Régional 2",
                  "Régional 1",
                  "National U17",
                  "National U19",
                  "National 3",
                  "National 2",
                  "Sans club",
                ])}
                {select("foot", "Pied fort", ["Droit", "Gauche", "Les deux"])}
                {field("height", "Taille (cm)", "178", "number")}
              </div>
              <span className="form-section-title">
                TA SAISON EN QUELQUES CHIFFRES
              </span>
              <div className="form-grid thirds">
                {field("matches", "Matchs joués", "18", "number")}
                {field("goals", "Buts", "4", "number")}
                {field("assists", "Passes décisives", "7", "number")}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              {select("goal", "Ton prochain objectif", [
                "Passer au niveau supérieur",
                "Trouver un nouveau club",
                "Reprendre la compétition",
                "Découvrir un championnat étranger",
              ])}
              <label className="form-field">
                <span>Présente-toi en quelques mots</span>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={draft.bio}
                  onChange={(e) => change("bio", e.target.value)}
                  placeholder="Mon parcours, mes qualités sur le terrain et ce que je recherche…"
                />
                <small>{draft.bio.length}/500 caractères</small>
              </label>
              {field(
                "video",
                "Lien de ta vidéo (facultatif)",
                "https://www.youtube.com/watch?v=…",
                "url",
              )}
              <p className="form-note">
                <Video size={16} />
                Un lien YouTube ou Vimeo. Aucun traitement vidéo par IA.
              </p>
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="wizard-footer">
          {step > 0 ? (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStep(step - 1);
                setError("");
              }}
            >
              <ChevronLeft size={16} />
              Retour
            </button>
          ) : (
            <span>ÉTAPE 1 SUR 3</span>
          )}
          <button className="button primary" type="submit" disabled={photoBusy}>
            {step === 2 ? "Enregistrer mon profil" : "Continuer"}
            {step === 2 ? <Check size={17} /> : <ArrowRight size={17} />}
          </button>
        </div>
      </form>
    </div>
  );
}
