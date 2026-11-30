"use client";

import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { pathQuestions } from "@/lib/path-intent";

export type QuickAnswers = { position: string; level: string; goal: string };
const empty: QuickAnswers = { position: "", level: "", goal: "" };

/**
 * The onboarding of the public path for a player who signed up directly: the same three
 * questions, one at a time, without the choice of a club.
 */
export function QuickStart({ firstName, onDone }: { firstName: string; onDone: (answers: QuickAnswers) => void }) {
  const [answers, setAnswers] = useState<QuickAnswers>(empty);
  const asked = pathQuestions.find((q) => !answers[q.id]);
  return (
    <div className="modal-content quick-start">
      {asked ? (
        <>
          <p className="quick-start-step" aria-live="polite">
            Question {pathQuestions.indexOf(asked) + 1} sur {pathQuestions.length}
          </p>
          <h2 id="quick-start-title">{asked.title}</h2>
          <p className="quick-start-lead">
            {asked === pathQuestions[0] && (firstName ? `Bienvenue ${firstName} ! ` : "Bienvenue ! ")}
            Tes réponses servent à te proposer les bons clubs et à remplir ta carte joueur.
          </p>
          <div className="quick-start-options" role="group" aria-labelledby="quick-start-title" key={asked.id}>
            {asked.options.map((option) => (
              <button key={option} type="button" onClick={() => setAnswers({ ...answers, [asked.id]: option })}>
                {option}
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2 id="quick-start-title">C’est noté.</h2>
          <ul className="quick-start-recap">
            {pathQuestions.map((q) => (
              <li key={q.id}>
                <Check size={18} aria-hidden="true" />
                {answers[q.id]}
              </li>
            ))}
          </ul>
          <button type="button" className="button primary quick-start-cta" onClick={() => onDone(answers)}>
            Continuer
          </button>
          <button type="button" className="text-button quick-start-back" onClick={() => setAnswers(empty)}>
            Modifier mes réponses
          </button>
        </>
      )}
    </div>
  );
}
