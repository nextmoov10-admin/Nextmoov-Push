import { ArrowRight, Brain, CalendarCheck, Dumbbell, Globe2, HeartPulse, Search } from "lucide-react";
import { publisher } from "@/lib/legal";

const points = [
  { icon: CalendarCheck, label: "Suivi individuel 7 j/7" },
  { icon: Brain, label: "Intelligence de jeu" },
  { icon: HeartPulse, label: "Préparation mentale" },
  { icon: Dumbbell, label: "Préparation physique" },
  { icon: Search, label: "Détections" },
  { icon: Globe2, label: "Tournois internationaux" },
];

/** Home page: the Académie, with what it covers. The button writes to the team until it has its own page. */
export function AcademyCard() {
  const subject = encodeURIComponent("NextMoov Académie : je veux en savoir plus");
  return (
    <section className="academy-card" aria-labelledby="academy-title">
      <div className="academy-art" aria-hidden="true">
        <img src="/images/opportunity-camp.webp" width={1100} height={733} alt="" loading="lazy" />
      </div>
      <h2 id="academy-title">
        NextMoov <span>Académie</span>
      </h2>
      <ul>
        {points.map(({ icon: Icon, label }) => (
          <li key={label}>
            <Icon size={18} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <a className="button primary" href={`mailto:${publisher.email}?subject=${subject}`}>
        Découvrir l’Académie <ArrowRight size={17} aria-hidden="true" />
      </a>
    </section>
  );
}
