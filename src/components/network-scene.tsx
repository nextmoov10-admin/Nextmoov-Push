import type { ContactCharacter } from "@/lib/catalogue";

export const networkRoleTitle = (role: ContactCharacter) =>
  ({
    coach: "COACH",
    scout: "SCOUT",
    staff: "STAFF",
    trainer: "PERFORMANCE",
    director: "DIRECTION",
    welcome: "CLUB",
  })[role];

/** Role-specific graphic scenery; decorative, never a real club identity. */
export function NetworkScene({ role }: { role: ContactCharacter }) {
  return (
    <svg
      className={`connection-scene scene-${role}`}
      viewBox="0 0 400 230"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {role === "coach" && (
        <g stroke="currentColor" strokeWidth="2">
          <path d="M-20 190 90 80h280l-110 110ZM130 80 20 190m210-110L120 190m190-110L200 190" />
          <ellipse
            cx="178"
            cy="135"
            rx="40"
            ry="19"
            transform="rotate(-26 178 135)"
          />
          <path d="m22 126 47 0-28 29h-47M320 116h-44l-28 29h44" />
        </g>
      )}
      {role === "scout" && (
        <g stroke="currentColor" strokeWidth="2">
          <circle cx="285" cy="130" r="100" />
          <circle cx="285" cy="130" r="65" />
          <circle cx="285" cy="130" r="30" />
          <path d="M285 5v225M160 130h250M285 130l70-72" />
          <circle cx="92" cy="176" r="6" fill="currentColor" />
          <circle cx="354" cy="61" r="6" fill="currentColor" />
        </g>
      )}
      {(role === "staff" || role === "trainer") && (
        <g stroke="currentColor" strokeWidth="3">
          <path d="M-10 167h53l27-42 31 66 40-92 30 68h35M310 167h100" />
          <path d="m303 201 25-25m10 25 25-25m10 25 25-25" strokeWidth="8" />
          <circle cx="75" cy="50" r="8" fill="currentColor" />
        </g>
      )}
      {role === "director" && (
        <g stroke="currentColor" strokeWidth="3">
          <path d="M-20 211h105v-44h65v-44h65V79h65V35h100" />
          <path d="m290 190 70-70m-70 0h70v70" strokeWidth="9" />
          <circle cx="85" cy="211" r="7" fill="currentColor" />
        </g>
      )}
      {role === "welcome" && (
        <g stroke="currentColor" strokeWidth="2">
          <path d="m-15 60 103-10 26 113-103 10Z" />
          <path d="m-15 60 69 45 34-55" />
          <path d="M290 81h89v65h-36l-30 24v-24h-23Z" />
          <circle cx="312" cy="112" r="3" fill="currentColor" />
          <circle cx="334" cy="112" r="3" fill="currentColor" />
          <circle cx="356" cy="112" r="3" fill="currentColor" />
        </g>
      )}
    </svg>
  );
}
