/** The Moov as it is drawn on the sales page: the green 3D coin, wherever a count of Moovs is shown. */
export function MoveCoin({ size = 18, className = "" }: { size?: number; className?: string }) {
  const side = size + 4;
  return (
    <img
      className={`move-coin${className ? ` ${className}` : ""}`}
      src="/images/move-coin.webp"
      width={side}
      height={side}
      alt=""
      aria-hidden="true"
      style={{ flex: "none", display: "block", width: side, height: side }}
    />
  );
}
