import { useId } from "react";
import type { ContactCharacter } from "@/lib/catalogue";

type PortraitRole = ContactCharacter | "player";

const wardrobe: Record<PortraitRole, { light: string; dark: string }> = {
  player: { light: "#3b4e42", dark: "#101d15" },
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
  avatar = false,
}: {
  role?: PortraitRole;
  className?: string;
  closeUp?: boolean;
  avatar?: boolean;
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
  const torso =
    "m162 188-49 17c-24 8-34 28-40 57L51 370h298l-22-108c-6-29-16-49-40-57l-49-17-38 29z";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={
        avatar ? "96 25 208 260" : closeUp ? "80 20 240 320" : "0 0 400 360"
      }
      preserveAspectRatio={avatar ? "xMidYMid slice" : "xMidYMid meet"}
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
          <stop offset=".42" stopColor={colors.light} stopOpacity=".88" />
          <stop offset=".82" stopColor={colors.dark} />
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
          <stop stopColor="#343d37" />
          <stop offset=".28" stopColor="#202923" />
          <stop offset=".65" stopColor="#0b100d" />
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
          <stop offset="1" stopColor="#63a975" stopOpacity=".22" />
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
        <clipPath id={`${id}-torso`}>
          <path d={torso} />
        </clipPath>
        <radialGradient
          id={`${id}-chest-light`}
          cx="0"
          cy="0"
          r="1"
          gradientTransform="translate(149 217) rotate(55) scale(144 90)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#d8e5db" stopOpacity=".16" />
          <stop offset=".6" stopColor="#b4c8ba" stopOpacity=".04" />
          <stop offset="1" stopColor="#b4c8ba" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={`${id}-fold`}
          x1="130"
          y1="235"
          x2="172"
          y2="251"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#050c07" stopOpacity="0" />
          <stop offset=".5" stopColor="#050c07" stopOpacity=".48" />
          <stop offset="1" stopColor="#050c07" stopOpacity="0" />
        </linearGradient>
        <linearGradient
          id={`${id}-collar`}
          x1="175"
          y1="180"
          x2="226"
          y2="230"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={shirt ? "#c2cdc4" : suit ? "#707b78" : "#89998c"} />
          <stop offset=".38" stopColor={shirt ? "#a7b5ab" : "#5a6b5e"} />
          <stop offset="1" stopColor={shirt ? "#728678" : "#25362c"} />
        </linearGradient>
        <linearGradient
          id={`${id}-lapel`}
          x1="159"
          y1="190"
          x2="234"
          y2="297"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#66716e" />
          <stop offset=".38" stopColor="#404b48" />
          <stop offset="1" stopColor="#1d2823" />
        </linearGradient>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d6dfd8" />
          <stop offset=".22" stopColor="#85998b" />
          <stop offset=".5" stopColor="#d0d9d2" />
          <stop offset="1" stopColor="#52675a" />
        </linearGradient>
        <linearGradient
          id={`${id}-accent`}
          x1="118"
          y1="210"
          x2="141"
          y2="266"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#6bff79" />
          <stop offset=".4" stopColor="#28f041" />
          <stop offset="1" stopColor="#159b31" />
        </linearGradient>
        <linearGradient id={`${id}-hardware`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#45584a" />
          <stop offset=".5" stopColor="#1e2d22" />
          <stop offset="1" stopColor="#0b140e" />
        </linearGradient>
        <pattern
          id={`${id}-weave`}
          width={suit ? 3 : 4}
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <path
            d={suit ? "m0 0 3 3m-1 0 1 1m-3-4 1 1" : "M0 .5h2M2 2.5h2"}
            stroke="#cdd9d0"
            strokeOpacity={shirt ? ".08" : ".055"}
            strokeWidth=".55"
          />
        </pattern>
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
          d={torso}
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

        {/* Shared tailoring: soft volume beneath crisp garment construction. */}
        <g clipPath={paint("torso")}>
          <path d={torso} fill={paint("chest-light")} />
          <path
            d="M138 223c-18 44-8 89-20 137h34c-21-49-2-93-14-137Z"
            fill={paint("fold")}
          />
          <path
            d="M263 222c-3 39 12 78 15 138h-25c13-46-4-95 10-138Z"
            fill="#050c08"
            opacity=".22"
          />
          <path
            d="M85 244q10-25 35-32l38-13"
            stroke="#d0dfd3"
            strokeOpacity=".2"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M83 253q17-14 30-10l-11 69-13 35-19 15 17-90Z"
            fill={paint("chest-light")}
          />
          <path
            d="m142 255 25 10-26-4m9 30 30 15-36-9m113-39-26 17 30-9"
            fill="#d2e2d5"
            opacity={shirt ? ".1" : ".055"}
          />
          <path
            d="m141 263 23 5m-22 31 25 9m94-39-20 7"
            stroke="#030a05"
            strokeOpacity=".2"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path d={torso} fill={paint("weave")} />
          <path
            d="M136 230q-12 31-12 63m140-63q12 31 12 63"
            stroke="#a8bcae"
            strokeOpacity=".25"
            strokeWidth=".7"
            strokeDasharray="1 3"
          />
          <path
            d="M168 194q32 43 64 0l-10 33q-22 25-44 0Z"
            fill="#000904"
            opacity=".28"
          />
        </g>

        {role === "player" && (
          <>
            <path
              d="m164 190 14-10q22 25 44 0l14 10q-36 48-72 0Z"
              fill={paint("collar")}
            />
            <path d="m178 182q22 24 44 0" stroke="#101c14" strokeWidth="5" />
            <path
              d="m166 192q34 43 68 0"
              stroke="#b9d2c0"
              strokeOpacity=".4"
              strokeWidth=".8"
            />
            <path
              d="m112 209 36 15m104 0 36-15"
              stroke={paint("accent")}
              strokeWidth="5"
            />
            <path
              d="m112 214 35 15m106 0 35-15"
              stroke="#b2e7bc"
              strokeOpacity=".35"
              strokeWidth=".8"
            />
            <path
              d="m128 245 72 32 72-32"
              stroke="#28f041"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <path
              d="m128 252 72 32 72-32"
              stroke="#9bbaa5"
              strokeOpacity=".35"
              strokeWidth=".8"
            />
            <path
              d="m79 266 47 11m148 0 47-11"
              stroke="#587663"
              strokeWidth="6"
            />
            <path
              d="m79 264 47 11m148 0 47-11"
              stroke="#9ab8a5"
              strokeOpacity=".5"
              strokeWidth=".8"
            />
            <path
              d="m113 217 24 31-9 30m159-61-24 31 9 30"
              stroke="#a1b8a9"
              strokeOpacity=".25"
              strokeWidth=".8"
              strokeDasharray="1 2"
            />
            <text
              x="200"
              y="306"
              fill="#cbd8ce"
              textAnchor="middle"
              fontFamily="Barlow Condensed, Arial Narrow, sans-serif"
              fontWeight="600"
              fontSize="13"
              letterSpacing="2"
            >
              NEXT MOVE
            </text>
            <path
              d="M183 314h34"
              stroke="#7a9785"
              strokeOpacity=".45"
              strokeWidth=".8"
            />
          </>
        )}

        {role === "coach" && (
          <>
            <path
              d="m162 188 10-19 28 13 28-13 10 19-38 38z"
              fill={paint("collar")}
              stroke="#66736a"
              strokeWidth="1"
            />
            <path d="m172 169 28 26 28-26-28 48z" fill="#101713" />
            <path d="M200 195v165" stroke="#707c73" strokeWidth="1.5" />
            <path d="M202 221v132" stroke="#090d0b" strokeWidth="2" />
            <rect x="197" y="216" width="6" height="12" rx="1" fill="#a3ada6" />
            <path
              d="m114 212 30 33h29m113-33-24 26h-29"
              stroke={paint("accent")}
              strokeWidth="2.6"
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
                fill={paint("hardware")}
                stroke="#6d7c71"
                strokeWidth="1.5"
              />
              <rect
                x="109"
                y="262"
                width="24"
                height="9"
                rx="2"
                fill={paint("metal")}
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
              fill={paint("collar")}
            />
            <path d="m177 177 23 23 23-23-23 13z" fill="#17201a" />
            <path d="M200 204v48" stroke="#8b9890" strokeWidth="1.5" />
            <circle cx="203" cy="220" r="1.7" fill="#bdc6c0" />
            <circle cx="203" cy="237" r="1.7" fill="#bdc6c0" />
            <path
              d="m79 266 48 11m146 0 48-11"
              stroke={paint("accent")}
              strokeWidth="2.6"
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
              fill={paint("collar")}
            />
            <path d="m178 183q22 26 44 0" stroke="#080f0b" strokeWidth="5" />
            <path
              d="m112 207-12 33 27 15 13-25zm176 0 12 33-27 15-13-25z"
              fill={paint("accent")}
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
              stroke={paint("metal")}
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
              fill={paint("collar")}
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
              fill={paint("lapel")}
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
              fill={paint("collar")}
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

        {/* Fine construction details follow the same top-left light source. */}
        {role === "coach" && (
          <g fill="none" strokeLinecap="round">
            <path
              d="m174 173 26 25 26-25m-61 18 29 30m42-30-29 30"
              stroke="#b4c2b7"
              strokeOpacity=".38"
              strokeWidth=".8"
            />
            <path
              d="M198 234v108m5-108v108"
              stroke="#9aab9f"
              strokeOpacity=".36"
              strokeDasharray="1 3"
              strokeWidth=".8"
            />
            <rect
              x="197.5"
              y="216"
              width="5"
              height="13"
              rx="1.2"
              fill={paint("metal")}
              stroke="#1d3022"
              strokeWidth=".8"
            />
            <path d="M200 220v4" stroke="#304c39" strokeWidth="1.3" />
            <path
              d="m230 294 24-8m-85 8-24-8"
              stroke="#b1c1b5"
              strokeOpacity=".4"
              strokeWidth=".7"
            />
            <g transform="rotate(-8 123 302)">
              <path
                d="M87 356v-85q0-2 2-2h14m30 0h20q2 0 2 3v82"
                stroke="#b8c8bd"
                strokeOpacity=".35"
                strokeWidth=".7"
              />
              <rect
                x="112"
                y="263"
                width="18"
                height="6"
                rx="1"
                stroke="#324e3b"
                strokeWidth=".9"
              />
              <circle cx="116" cy="266" r="1" fill="#d1dbd4" stroke="none" />
              <circle cx="126" cy="266" r="1" fill="#d1dbd4" stroke="none" />
            </g>
          </g>
        )}
        {polo && (
          <g fill="none" strokeLinecap="round">
            <path
              d="m166 189 20 27 12-15m36-12-20 27-12-15"
              stroke="#c4d0c7"
              strokeOpacity=".45"
              strokeWidth=".8"
            />
            <path
              d="m169 189 16 22m46-22-16 22"
              stroke="#d0dcd2"
              strokeOpacity=".2"
              strokeDasharray="1 2"
              strokeWidth="1.5"
            />
            <path
              d="M197 211v40h8m-8-40h8v40"
              stroke="#1b2f21"
              strokeOpacity=".55"
              strokeWidth=".8"
            />
            <path
              d="m79 270 48 11m146 0 48-11"
              stroke="#c6d4c9"
              strokeOpacity=".35"
              strokeDasharray="1 2"
              strokeWidth=".7"
            />
            <path
              d="m146 270q9-9 18-8m-20 12 13-4"
              stroke="#b7c9bc"
              strokeOpacity=".13"
            />
          </g>
        )}
        {trainer && (
          <g fill="none" strokeLinecap="round">
            <path
              d="m165 192q35 47 70 0m-56-5q21 24 42 0"
              stroke="#b6cbbb"
              strokeOpacity=".35"
              strokeWidth=".8"
            />
            <path
              d="m111 211-10 28 25 14m163-42 10 28-25 14"
              stroke="#b7ffc0"
              strokeOpacity=".48"
              strokeWidth=".8"
            />
            <path
              d="m142 254 10 15v65m106-80-10 15v65"
              stroke="#8aa994"
              strokeOpacity=".27"
              strokeWidth=".8"
              strokeDasharray="1 2"
            />
            <path
              d="m177 214 25 76 25-76"
              stroke="#000703"
              strokeWidth="3"
              opacity=".3"
            />
            <path d="m175 213 25 77 25-77" stroke="#a7b8ad" strokeWidth="1.2" />
            <path
              d="M187 298a14 14 0 0 1 19-6"
              stroke="#d0dfd5"
              strokeOpacity=".7"
              strokeWidth=".8"
            />
            <path
              d="M200 294v2m11 9h-2m-9 11v-2m-11-9h2"
              stroke="#b6cabe"
              strokeWidth="1"
            />
            <path d="m213 292 3-3" stroke={paint("metal")} strokeWidth="3" />
          </g>
        )}
        {coat && (
          <g fill="none" strokeLinecap="round">
            <path
              d="m165 190 17 28 16-19m38-9-18 28-16-19"
              stroke="#c0cbb6"
              strokeOpacity=".4"
              strokeWidth=".8"
            />
            <path
              d="M142 260v24h34v-24m48 0v24h34v-24"
              stroke="#c0cbb6"
              strokeOpacity=".32"
              strokeDasharray="1 2"
              strokeWidth=".7"
            />
            <path
              d="m140 250 19 12 19-12m44 0 19 12 19-12"
              stroke="#0b190c"
              strokeOpacity=".42"
              strokeWidth="2"
            />
            <path
              d="m138 245 21 12 21-12m40 0 21 12 21-12"
              stroke="#cbd6c0"
              strokeOpacity=".5"
              strokeWidth=".7"
            />
            <path
              d="M205 224v58m0 55v17"
              stroke="#b6c6ad"
              strokeOpacity=".22"
              strokeDasharray="1 4"
              strokeWidth="1"
            />
            <rect
              x="185"
              y="293"
              width="32"
              height="42"
              rx="2"
              fill="#000a03"
              opacity=".18"
              stroke="none"
            />
            <rect
              x="186"
              y="292"
              width="29"
              height="41"
              rx="2"
              stroke="#e1e8de"
              strokeOpacity=".7"
              strokeWidth=".6"
            />
            <path d="M196 296h9" stroke="#4a5d4a" strokeWidth="2" />
            <path d="M189 329h23" stroke="#e2e9dc" strokeWidth=".6" />
          </g>
        )}
        {suit && (
          <g fill="none" strokeLinecap="round">
            <path
              d="m165 191-22 38 22 9-15 16 45 57m40-120 22 38-22 9 15 16-45 57"
              stroke="#b3c0b8"
              strokeOpacity=".32"
              strokeWidth=".7"
            />
            <path
              d="m169 193-9 22m71-22 9 22"
              stroke="#c0cbc4"
              strokeOpacity=".4"
              strokeDasharray="1 2"
              strokeWidth=".7"
            />
            <path d="m184 218 6 6m26-6-6 6" stroke="#637e6b" strokeWidth=".8" />
            <path
              d="m200 223 2 61-2 12"
              stroke="#6c8875"
              strokeOpacity=".5"
              strokeWidth=".8"
            />
            <path
              d="M244 281h25m-60 49v6"
              stroke="#b4c2b8"
              strokeOpacity=".35"
              strokeWidth=".8"
            />
            <path
              d="m157 305 18 7m50 0 18-7"
              stroke="#0b140e"
              strokeOpacity=".7"
              strokeWidth="2"
            />
            <path
              d="m157 308 18 7m50 0 18-7"
              stroke="#a4b3a8"
              strokeOpacity=".2"
              strokeWidth=".8"
            />
          </g>
        )}
        {shirt && (
          <g fill="none" strokeLinecap="round">
            <path
              d="m169 190 14 31 15-20m33-11-14 31-15-20"
              stroke="#e0e9e1"
              strokeOpacity=".48"
              strokeWidth=".8"
            />
            <path
              d="m173 193 10 24m44-24-10 24"
              stroke="#506b57"
              strokeOpacity=".5"
              strokeDasharray="1 2"
              strokeWidth=".7"
            />
            <path
              d="M195 224v122m10-122v122"
              stroke="#c8d7cc"
              strokeOpacity=".3"
              strokeWidth=".7"
            />
            <path
              d="M165 245q-5 31 3 52m65-52q5 31-3 52"
              stroke="#dce6de"
              strokeOpacity=".13"
              strokeWidth="1.5"
            />
            <path
              d="m181 207 22 96 22-96"
              stroke="#102718"
              strokeOpacity=".3"
              strokeWidth="5"
            />
            <path
              d="m177 205 22 96m24-96-22 96"
              stroke="#87a58e"
              strokeOpacity=".45"
              strokeWidth=".7"
            />
            <rect
              x="182"
              y="299"
              width="36"
              height="46"
              rx="2"
              stroke="#e2e9e0"
              strokeOpacity=".7"
              strokeWidth=".7"
            />
            <path
              d="M197 300v5h6v-5"
              stroke={paint("metal")}
              strokeWidth="1.8"
            />
            <path d="M185 340h30" stroke="#8b9c89" strokeWidth=".8" />
          </g>
        )}
        {/* The signature sits on a restrained stitched patch / lapel pin. */}
        <g
          transform={`translate(${coat ? 246 : suit ? 241 : 248} ${suit ? 224 : 220}) scale(.7)`}
        >
          <rect
            x="-5"
            y="-5"
            width="34"
            height="27"
            rx={suit ? 4 : 2}
            fill="#102017"
            fillOpacity={shirt ? ".16" : ".5"}
            stroke="#b6cfbe"
            strokeOpacity=".16"
            strokeWidth=".8"
          />
          {!suit && (
            <rect
              x="-3"
              y="-3"
              width="30"
              height="23"
              rx="1"
              stroke="#9bbba4"
              strokeOpacity=".23"
              strokeWidth=".6"
              strokeDasharray="1 2"
            />
          )}
        </g>
        {/* The client N is a small garment signature, not a face or body. */}
        <g
          transform={`translate(${coat ? 246 : suit ? 241 : 248} ${suit ? 224 : 220}) scale(.7)`}
          stroke="#28f041"
          strokeWidth="2.4"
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
          strokeWidth="1.1"
        />
        <path
          d="M222 45c12 11 17 28 16 46l-2 29c-1 17-8 29-20 38"
          stroke="#7ba289"
          strokeOpacity=".1"
          strokeWidth="1"
          strokeLinecap="round"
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
          strokeWidth="3.3"
          strokeLinecap="round"
        >
          <path
            d="M188 85c0-8 5-13 13-13s13 5 13 12c0 6-4 9-9 13-4 3-5 5-5 11"
            stroke="#020704"
            strokeWidth="5"
            opacity=".6"
          />
          <path d="M188 84c0-8 5-13 13-13s13 5 13 12c0 6-4 9-9 13-4 3-5 5-5 11" />
          <circle cx="200" cy="122" r="2.5" fill="#c3cec7" stroke="none" />
        </g>
      </g>
    </svg>
  );
}
