"use client";
import { useEffect, useRef } from "react";

const CORNER = 28;

/** A polyline with rounded corners, as SVG path data. */
function rounded(points: [number, number][]) {
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [px, py] = points[i - 1];
    const [nx, ny] = points[i + 1];
    const before = Math.min(CORNER, Math.hypot(x - px, y - py) / 2);
    const after = Math.min(CORNER, Math.hypot(nx - x, ny - y) / 2);
    const inLength = Math.hypot(x - px, y - py) || 1;
    const outLength = Math.hypot(nx - x, ny - y) || 1;
    d += `L${x - ((x - px) / inLength) * before} ${y - ((y - py) / inLength) * before}`;
    d += `Q${x} ${y} ${x + ((nx - x) / outLength) * after} ${y + ((ny - y) / outLength) * after}`;
  }
  const last = points[points.length - 1];
  return `${d}L${last[0]} ${last[1]}`;
}

/**
 * The page's background: a pitch at night, and the player's move drawn across it as the
 * page scrolls, ending at the offers. It runs in the side margins and crosses only
 * between sections, so it never passes behind text.
 */
export function LandingPitch() {
  const root = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const base = useRef<SVGPathElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const head = useRef<SVGGElement>(null);

  useEffect(() => {
    const box = root.current;
    const canvas = svg.current;
    const line = base.current;
    const drawn = trail.current;
    const ball = head.current;
    if (!box || !canvas || !line || !drawn || !ball) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;

    const place = () => {
      frame = 0;
      const total = line.getTotalLength();
      if (!total) return;
      const top = box.getBoundingClientRect().top;
      // Follow a point below the middle of the window; the path only ever goes down.
      const target = window.innerHeight * 0.62 - top;
      let low = 0;
      let high = total;
      for (let i = 0; i < 16; i++) {
        const middle = (low + high) / 2;
        if (line.getPointAtLength(middle).y < target) low = middle;
        else high = middle;
      }
      const point = line.getPointAtLength(low);
      drawn.style.strokeDasharray = `${low} ${total}`;
      ball.setAttribute("transform", `translate(${point.x} ${point.y})`);
      ball.style.opacity = low > 1 ? "1" : "0";
      ball.classList.toggle("is-home", total - low < 2);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };

    const build = () => {
      const page = box.getBoundingClientRect();
      // Layout positions: a block still rising into view must not bend the route.
      const layoutTop = (el: HTMLElement) => {
        let top = 0;
        for (let at: HTMLElement | null = el; at; at = at.offsetParent as HTMLElement | null)
          top += at.offsetTop;
        return top;
      };
      const origin = layoutTop(box);
      const y = (el: HTMLElement, side: "top" | "bottom") =>
        layoutTop(el) - origin + (side === "bottom" ? el.offsetHeight : 0);
      const stats = document.querySelector<HTMLElement>(".lp-stats");
      const compare = document.querySelector<HTMLElement>(".lp-compare");
      const rows = [...document.querySelectorAll<HTMLElement>(".lp-row")];
      const offers = document.querySelector<HTMLElement>("#tarifs .lp-head");
      const wrap = document.querySelector(".lp-wrap");
      if (!stats || !compare || !offers || !wrap || rows.length < 3) return;
      const width = page.width;
      const left = Math.max(7, wrap.getBoundingClientRect().left - page.left - 44);
      const right = width - left;
      const center = width / 2;
      const between = (a: HTMLElement, b: HTMLElement) => (y(a, "bottom") + y(b, "top")) / 2;
      const start = y(stats, "bottom");
      const points: [number, number][] = [
        [center, start],
        [center, start + 26],
        [left, start + 26],
        [left, between(compare, rows[0])],
        [right, between(compare, rows[0])],
        [right, between(rows[0], rows[1])],
        [left, between(rows[0], rows[1])],
        [left, between(rows[1], rows[2])],
        [right, between(rows[1], rows[2])],
        [right, between(rows[2], offers)],
        [center, between(rows[2], offers)],
        [center, y(offers, "top") - 14],
      ];
      canvas.setAttribute("viewBox", `0 0 ${width} ${page.height}`);
      const d = rounded(points);
      line.setAttribute("d", d);
      drawn.setAttribute("d", d);
      if (still) {
        // Nothing moves: the whole route is simply there.
        drawn.style.strokeDasharray = "none";
        ball.style.opacity = "0";
      } else {
        place();
      }
    };

    build();
    const resized = new ResizeObserver(build);
    resized.observe(document.body);
    if (!still) window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="lp-pitch" ref={root} aria-hidden="true">
      <i className="lp-glow lp-glow-a" />
      <i className="lp-glow lp-glow-b" />
      <svg ref={svg} className="lp-move" preserveAspectRatio="none" fill="none">
        <path ref={base} className="lp-move-base" />
        <path ref={trail} className="lp-move-trail" />
        <g ref={head} className="lp-move-head" style={{ opacity: 0 }}>
          <circle r="16" className="lp-move-halo" />
          <circle r="5.5" className="lp-move-ball" />
        </g>
      </svg>
    </div>
  );
}
