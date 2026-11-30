/**
 * What the member area sits on: a calm dark ground with two soft green lights, as on the
 * sales page. Nothing moves and nothing is drawn across it (founders' request, 2026-11-29).
 */
export function PitchBackdrop() {
  return (
    <div className="pitch-backdrop" aria-hidden="true">
      <i className="pb-glow pb-glow-a" />
      <i className="pb-glow pb-glow-b" />
    </div>
  );
}
