"use client";
import { useEffect } from "react";

/**
 * Scroll reveals, count-up numbers and the header's state. The page is complete without
 * this file: nothing is hidden until it has run, and reduced motion skips it.
 */
export function LandingMotion() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".lp");
    if (!page) return;
    const onScroll = () => page.classList.toggle("is-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const stop = () => window.removeEventListener("scroll", onScroll);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return stop;

    // The film of the hero starts once the page is drawn and the browser has a quiet moment:
    // fetched earlier, it competes with everything the first screen needs.
    const film = page.querySelector<HTMLVideoElement>("video[data-film]");
    let filmTimer = 0;
    const startFilm = () => {
      filmTimer = window.setTimeout(() => {
        if (!film?.dataset.film || film.src) return;
        film.src = film.dataset.film;
        film.play().catch(() => {});
      }, 1200);
    };
    if (film) {
      if (document.readyState === "complete") startFilm();
      else window.addEventListener("load", startFilm, { once: true });
    }

    page.classList.add("lp-motion");
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          reveal.unobserve(entry.target);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
    );
    page.querySelectorAll("[data-reveal], [data-draw]").forEach((el) => reveal.observe(el));

    const frames = new Set<number>();
    const timers = new Set<number>();
    const stats = [...page.querySelectorAll<HTMLElement>("[data-count]")];
    const count = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          count.unobserve(entry.target);
          const el = entry.target as HTMLElement;
          const end = Number(el.dataset.count);
          // One after the other, in step with their appearance.
          const delay = stats.indexOf(el) * 120;
          timers.add(
            window.setTimeout(() => {
              const start = performance.now();
              const tick = (now: number) => {
                const p = Math.min(1, (now - start) / 1400);
                el.textContent = String(Math.round(end * (1 - (1 - p) ** 3)));
                if (p < 1) frames.add(requestAnimationFrame(tick));
              };
              frames.add(requestAnimationFrame(tick));
            }, delay),
          );
        }
      },
      { threshold: 0.6 },
    );
    // The real figure stays on screen until the count starts: it never shows 0, even when the
    // animation does not run (fast scroll, tab in the background, full-page capture).
    stats.forEach((el) => count.observe(el));

    return () => {
      stop();
      window.removeEventListener("load", startFilm);
      clearTimeout(filmTimer);
      reveal.disconnect();
      count.disconnect();
      frames.forEach(cancelAnimationFrame);
      timers.forEach(clearTimeout);
      page.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        el.textContent = el.dataset.count ?? el.textContent;
      });
      page.classList.remove("lp-motion");
    };
  }, []);
  return null;
}
