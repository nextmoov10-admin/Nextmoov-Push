"use client";

/** Replaces the whole document: it cannot count on any stylesheet. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body
        style={{
          display: "grid",
          placeItems: "center",
          minHeight: "100dvh",
          margin: 0,
          padding: 16,
          background: "#0a0b0b",
          color: "#f4f5f3",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <main>
          <title>Erreur — NEXT MOVE</title>
          <h1 style={{ fontSize: 26 }}>Le site n’a pas pu s’afficher</h1>
          <p style={{ color: "#a9aeaa" }}>Ton compte et tes Moves ne sont pas touchés.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 46,
              padding: "0 20px",
              border: 0,
              borderRadius: 8,
              background: "#28f041",
              color: "#071009",
              font: "700 15px system-ui, sans-serif",
              cursor: "pointer",
            }}
          >
            Réessayer
          </button>
        </main>
      </body>
    </html>
  );
}
