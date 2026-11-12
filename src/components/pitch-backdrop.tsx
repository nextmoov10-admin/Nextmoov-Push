/** The whole space sits on a pitch at night: markings, stadium light and one run across it. */
export function PitchBackdrop() {
  return (
    <div className="pitch-backdrop" aria-hidden="true">
      <i className="pb-glow pb-glow-a" />
      <i className="pb-glow pb-glow-b" />
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none">
        <g className="pb-marks">
          <rect x="40" y="40" width="1360" height="820" rx="4" />
          <path d="M720 40V860" />
          <circle cx="720" cy="450" r="150" />
          <circle cx="720" cy="450" r="5" className="pb-spot" />
          <path d="M40 210H270V690H40M40 330H120V570H40" />
          <path d="M1400 210H1170V690H1400M1400 330H1320V570H1400" />
          <path d="M270 360A110 110 0 0 1 270 540" />
          <path d="M1170 360A110 110 0 0 0 1170 540" />
        </g>
        <path className="pb-run-base" pathLength="1" d="M150 760C420 760 470 560 720 450S1090 150 1310 150" />
        <path className="pb-run" pathLength="1" d="M150 760C420 760 470 560 720 450S1090 150 1310 150" />
      </svg>
    </div>
  );
}
