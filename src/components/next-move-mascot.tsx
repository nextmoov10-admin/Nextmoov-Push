import { useId } from "react";
import type { ContactCharacter } from "@/lib/catalogue";

const wardrobe: Record<ContactCharacter, { light: string; dark: string }> = {
  coach: { light: "#404946", dark: "#141a18" },
  staff: { light: "#535d58", dark: "#252c29" },
  trainer: { light: "#303c36", dark: "#101a14" },
  scout: { light: "#50594c", dark: "#222a22" },
  director: { light: "#3e4248", dark: "#131519" },
  welcome: { light: "#89938e", dark: "#47524c" },
};

/** Original vector busts: clothing identifies the role; no real person's likeness. */
export function NextMoveMascot({
  role = "coach",
  className = "",
  closeUp = false,
}: {
  role?: ContactCharacter;
  className?: string;
  closeUp?: boolean;
}) {
  // Every card owns its paint servers, including repeated roles and open dialogs.
  const id = useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${id}-${name})`;
  const colors = wardrobe[role];
  const suit = role === "director";
  const shirt = role === "welcome";
  const polo = role === "staff";
  const trainer = role === "trainer";
  const coat = role === "scout";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={closeUp ? "80 20 240 320" : "0 0 400 360"}
      fill="none"
      className={`nm-mascot nm-contact-portrait mascot-${role} ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}-fabric`}
          x1="112"
          y1="190"
          x2="290"
          y2="365"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={colors.light} />
          <stop offset=".6" stopColor={colors.dark} />
          <stop offset="1" stopColor="#101413" />
        </linearGradient>
        <linearGradient
          id={`${id}-sleeve`}
          x1="85"
          y1="206"
          x2="147"
          y2="360"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={colors.light} />
          <stop offset="1" stopColor={colors.dark} />
        </linearGradient>
        <radialGradient
          id={`${id}-face`}
          cx="0"
          cy="0"
          r="1"
          gradientTransform="translate(166 54) rotate(65) scale(108 67)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#292e2b" />
          <stop offset=".55" stopColor="#0d100f" />
          <stop offset="1" stopColor="#030605" />
        </radialGradient>
        <linearGradient
          id={`${id}-rim`}
          x1="156"
          y1="38"
          x2="244"
          y2="151"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#929e96" stopOpacity=".55" />
          <stop offset=".6" stopColor="#53675b" stopOpacity=".2" />
          <stop offset="1" stopColor="#28f041" stopOpacity=".3" />
        </linearGradient>
        <linearGradient
          id={`${id}-fade`}
          x1="200"
          y1="316"
          x2="200"
          y2="360"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="white" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <mask id={`${id}-crop`}>
          <path fill="white" d="M0 0h400v316H0z" />
          <path fill={paint("fade")} d="M0 316h400v44H0z" />
        </mask>
      </defs>
      <g mask={paint("crop")} className="contact-portrait-figure">
        {/* The neck and head remain deliberately featureless. */}
        <path d="M177 145v38l-17 13 40 40 40-40-17-13v-38" fill="#090d0b" />
        <path d="m178 167 22 15 22-15v18l-22 27-22-27z" fill="#1a211d" />
        <path
          d="m162 188-49 17c-24 8-34 28-40 57L51 370h298l-22-108c-6-29-16-49-40-57l-49-17-38 29z"
          fill={paint("fabric")}
          stroke="#657169"
          strokeOpacity=".35"
          strokeWidth="1.3"
        />
        <path
          d="M113 205c-21 8-33 30-39 57L52 360h71l16-133z"
          fill={paint("sleeve")}
        />
        <path
          d="m287 205-26 22 16 133h71l-22-98c-6-27-18-49-39-57z"
          fill={colors.dark}
        />
        <path
          d="m135 229-12 83m141-83 13 83"
          stroke="#c6d5cb"
          strokeOpacity=".16"
          strokeWidth="1.2"
        />
        <path
          d="m128 291 13 17m-19 5 15 21m132-45-12 20m20 8-16 14"
          stroke="#080e0a"
          strokeOpacity=".4"
          strokeWidth="2"
        />

        {role === "coach" && (
          <>
            <path
              d="m162 188 10-19 28 13 28-13 10 19-38 38z"
              fill="#303b34"
              stroke="#66736a"
              strokeWidth="1"
            />
            <path d="m172 169 28 26 28-26-28 48z" fill="#101713" />
            <path d="M200 195v165" stroke="#707c73" strokeWidth="1.5" />
            <path d="M202 221v132" stroke="#090d0b" strokeWidth="2" />
            <rect x="197" y="216" width="6" height="12" rx="1" fill="#a3ada6" />
            <path
              d="m114 212 30 33h29m113-33-24 26h-29"
              stroke="#28f041"
              strokeWidth="3"
            />
            <path d="m111 219 29 32h33" stroke="#92a599" strokeOpacity=".4" />
            <path
              d="m229 292 24-8m-84 8-24-8"
              stroke="#67756b"
              strokeWidth="2"
            />
            <g transform="rotate(-8 123 302)">
              <rect
                x="84"
                y="266"
                width="74"
                height="94"
                rx="3"
                fill="#19211c"
                stroke="#6d7c71"
                strokeWidth="1.5"
              />
              <rect
                x="109"
                y="262"
                width="24"
                height="9"
                rx="2"
                fill="#7c8880"
              />
              <path
                d="M93 279h56v68H93zm0 34h56m-35-34v9h14v-9m-14 68v-9h14v9"
                stroke="#819487"
                strokeWidth="1"
              />
              <circle cx="121" cy="313" r="9" stroke="#819487" />
              <path
                d="m101 301 5 5m0-5-5 5m33 23 5 5m0-5-5 5m-29 7 25-31-1 6m1-6-6 2"
                stroke="#28f041"
                strokeWidth="1.5"
              />
            </g>
          </>
        )}

        {polo && (
          <>
            <path
              d="m163 188 14-11 23 23 23-23 14 11-23 31-14-19-14 19z"
              fill="#7a8780"
            />
            <path d="m177 177 23 23 23-23-23 13z" fill="#17201a" />
            <path d="M200 204v48" stroke="#8b9890" strokeWidth="1.5" />
            <circle cx="203" cy="220" r="1.7" fill="#bdc6c0" />
            <circle cx="203" cy="237" r="1.7" fill="#bdc6c0" />
            <path
              d="m79 266 48 11m146 0 48-11"
              stroke="#28f041"
              strokeWidth="3"
            />
            <path
              d="m120 211 14 19m146-19-14 19"
              stroke="#8c9b91"
              strokeOpacity=".5"
            />
          </>
        )}

        {trainer && (
          <>
            <path
              d="m164 190 15-8q21 27 42 0l15 8q-36 55-72 0z"
              fill="#59685f"
            />
            <path d="m178 183q22 26 44 0" stroke="#080f0b" strokeWidth="5" />
            <path
              d="m112 207-12 33 27 15 13-25zm176 0 12 33-27 15-13-25z"
              fill="#28f041"
            />
            <path
              d="m85 260 43 13m144 0 43-13"
              stroke="#6d8174"
              strokeWidth="2"
            />
            <path d="m175 213 25 77 25-77" stroke="#819388" strokeWidth="2" />
            <rect x="195" y="285" width="10" height="5" rx="1" fill="#a1afa6" />
            <circle
              cx="200"
              cy="305"
              r="17"
              fill="#101713"
              stroke="#8a9b90"
              strokeWidth="2"
            />
            <circle cx="200" cy="305" r="12" stroke="#3c4f42" />
            <path d="M200 296v9l6 4" stroke="#28f041" strokeWidth="2" />
            <path
              d="M146 274v61m108-61v61"
              stroke="#405449"
              strokeDasharray="1 5"
              strokeWidth="3"
            />
          </>
        )}

        {coat && (
          <>
            <path
              d="m161 188 14-16 25 22 25-22 14 16-21 34-18-22-18 22z"
              fill="#717b69"
            />
            <path d="m175 172 25 22 25-22-25 12z" fill="#121b13" />
            <path
              d="M200 202v158"
              stroke="#87917f"
              strokeOpacity=".65"
              strokeWidth="2"
            />
            <path
              d="M138 246h42v42h-42zm82 0h42v42h-42z"
              fill="#35402f"
              stroke="#7c8873"
              strokeWidth="1"
            />
            <path
              d="m138 246 21 13 21-13m40 0 21 13 21-13"
              stroke="#a2ac98"
              strokeWidth="1"
            />
            <circle cx="159" cy="260" r="2" fill="#abb69f" />
            <circle cx="241" cy="260" r="2" fill="#abb69f" />
            <path d="m183 199 17 96 20-96" stroke="#111b13" strokeWidth="4" />
            <rect
              x="186"
              y="292"
              width="29"
              height="41"
              rx="2"
              fill="#b6c2b5"
            />
            <path
              d="M192 304h17m-17 5h17m-17 5h10"
              stroke="#405247"
              strokeWidth="2"
            />
            <path d="M191 324h19" stroke="#405247" strokeWidth="4" />
          </>
        )}

        {suit && (
          <>
            <path d="m174 182 26 23 26-23-5 79-21 63-21-63z" fill="#b6beb9" />
            <path
              d="m174 182 26 23-15 22-12-25m53-20-26 23 15 22 12-25"
              fill="#d5d9d5"
            />
            <path
              d="m193 206 7-3 7 3-3 14 7 65-11 18-11-18 7-65z"
              fill="#202923"
            />
            <path
              d="m162 188 12-6 13 80 13 61-54-69 14-15-21-8zm76 0-12-6-13 80-13 61 54-69-14-15 21-8z"
              fill="#474e51"
              stroke="#727c79"
              strokeWidth="1"
            />
            <path d="m200 323-5 37" stroke="#68726d" />
            <circle cx="209" cy="333" r="3" fill="#121916" stroke="#828c85" />
            <path d="M244 279h25" stroke="#7c8781" strokeWidth="2" />
            <path d="m247 277 5-9 5 9 5-6 4 6" fill="#8d9d91" />
          </>
        )}

        {shirt && (
          <>
            <path
              d="m165 187 12-11 23 24 23-24 12 11-17 38-18-25-18 25z"
              fill="#b8c2ba"
              stroke="#65776b"
              strokeWidth="1"
            />
            <path d="M200 201v159" stroke="#a7b5aa" strokeWidth="5" />
            <path d="M202 202v158" stroke="#3e5145" strokeWidth="1" />
            {[231, 260, 289, 318, 347].map((y) => (
              <circle key={y} cx="200" cy={y} r="2" fill="#d2d9d2" />
            ))}
            <path d="m178 204 22 99 22-99" stroke="#1f3426" strokeWidth="5" />
            <rect
              x="182"
              y="299"
              width="36"
              height="46"
              rx="2"
              fill="#c3cec3"
              stroke="#687f6c"
            />
            <path d="M188 307h24" stroke="#28f041" strokeWidth="4" />
            <path
              d="M188 319h18m-18 5h24m-24 5h12"
              stroke="#536b59"
              strokeWidth="2"
            />
          </>
        )}

        {/* The client N is a small garment signature, not a face or body. */}
        <g
          transform={`translate(${coat ? 246 : suit ? 241 : 248} ${suit ? 224 : 220}) scale(.7)`}
          stroke="#28f041"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M0 17 5 0l14 17L24 0" />
          <circle cx="0" cy="17" r="2" fill="#28f041" />
          <circle cx="24" cy="0" r="2" fill="#28f041" />
        </g>
        <path
          d="M200 34c-29 0-44 22-43 56l3 33c2 22 19 42 40 48 21-6 38-26 40-48l3-33c1-34-14-56-43-56Z"
          fill={paint("face")}
          stroke={paint("rim")}
          strokeWidth="1.5"
        />
        <path
          d="M164 91c-1-25 8-43 24-49"
          stroke="#87988b"
          strokeOpacity=".14"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <g
          className="contact-portrait-question"
          stroke="#c3cec7"
          strokeWidth="4"
          strokeLinecap="round"
        >
          <path d="M188 84c0-8 5-13 13-13s13 5 13 12c0 6-4 9-9 13-4 3-5 5-5 11" />
          <circle cx="200" cy="122" r="2.5" fill="#c3cec7" stroke="none" />
        </g>
      </g>
    </svg>
  );
}
