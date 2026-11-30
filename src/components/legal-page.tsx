import { LEGAL_UPDATED, legalPages, publisher } from "@/lib/legal";

/** Links to the legal pages, for any footer of the site. */
export function LegalLinks() {
  return (
    <nav className="lg-links" aria-label="Informations légales">
      {legalPages.map((page) => (
        <a key={page.href} href={page.href}>
          {page.label}
        </a>
      ))}
      <a href={`mailto:${publisher.email}`}>Contact</a>
    </nav>
  );
}

/** One legal text: a plain, readable column with the same header and footer on each. */
export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="lp lg">
      <a className="lp-skip" href="#main-content">
        Aller au contenu
      </a>
      <header className="lg-top">
        <a href="/" aria-label="NextMoov, accueil">
          <img src="/images/brand-nextmoov.webp" alt="NextMoov" width={558} height={180} />
        </a>
        <a className="lg-back" href="/">
          Retour au site
        </a>
      </header>
      <main id="main-content" className="lg-main">
        <p className="lg-date">Dernière mise à jour : {LEGAL_UPDATED}</p>
        <h1>{title}</h1>
        {intro && <div className="lg-intro">{intro}</div>}
        {children}
      </main>
      <footer className="lg-foot">
        <LegalLinks />
        <p>
          {publisher.brand} est édité par {publisher.person}, {publisher.status}, sous le nom commercial{" "}
          {publisher.tradeName}. SIRET {publisher.siret}.
        </p>
      </footer>
    </div>
  );
}
