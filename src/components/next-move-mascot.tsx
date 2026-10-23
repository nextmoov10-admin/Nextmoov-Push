import React from "react";
import type { ContactCharacter } from "@/lib/catalogue";

/** Original NEXT MOVE vector character. The N silhouette is shared by every role. */
export function NextMoveMascot({
  role = "coach",
  className = "",
}: {
  role?: ContactCharacter;
  className?: string;
}) {
  const ink = "#101910";
  const cream = "#f0f0d9";
  const green = "#28f041";
  const body = "M119 224 151 107 237 211 273 99";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 400 360"
      fill="none"
      className={`nm-mascot mascot-${role} ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse
        className="mascot-ground"
        cx="207"
        cy="315"
        rx="119"
        ry="10"
        fill="#090e09"
      />
      <g
        className="mascot-character"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g className="mascot-legs">
          <path d="m139 240-9 44m105-47 9 43" stroke={cream} strokeWidth="15" />
          <path
            d="M114 278q16-8 29 0l3 16q-2 13-38 12l-15-1q-6-10 4-18z"
            fill={cream}
          />
          <path
            d="M232 277q14-6 25 1l12 11 19 7q4 11-10 12h-41q-14-5-5-31Z"
            fill={cream}
          />
          <path
            d="m100 299 36 1m103 1h38m-153-17 8 2m-10 3 9 2m116-5-6 4m13-1-6 4"
            strokeWidth="3"
          />
        </g>
        <g className="mascot-left-arm">
          {role === "welcome" ? (
            <>
              <path
                d="M112 178Q63 171 69 124"
                stroke={cream}
                strokeWidth="15"
              />
              <path
                d="m59 128-14-17q-8-11 1-14l12 12-8-27q-3-12 6-12 4 0 7 10l7 21 1-29q0-10 8-9 5 1 5 11l-1 27 8-18q5-9 12-4 4 3-1 12l-12 29q-4 13-16 15z"
                fill={cream}
              />
              <path d="m61 113 8 7 13-3" strokeWidth="3" />
            </>
          ) : (
            <>
              <path
                d="M114 176Q67 184 82 223"
                stroke={cream}
                strokeWidth="15"
              />
              <path
                d="M76 213q14-9 24 3l5 16q-3 13-16 11l-13-8q-9-9 0-22Z"
                fill={cream}
              />
              <path d="m86 218 2 9m6-7 2 9" strokeWidth="3" />
            </>
          )}
        </g>
        <g className="mascot-right-arm">
          <path d="M277 148q47 4 41 45" stroke={cream} strokeWidth="15" />
          <path
            d="M308 181q15-4 20 7l-1 15q-8 11-21 4l-6-9q-3-10 8-17Z"
            fill={cream}
          />
        </g>
        <g className="mascot-silhouette">
          <path d={body} stroke={ink} strokeWidth="84" />
          <path d={body} stroke={green} strokeWidth="73" />
          <path d="m126 220 27-98 77 94" stroke="#1fbb36" strokeWidth="11" />
          <circle cx="119" cy="224" r="35" fill={green} stroke="none" />
          <circle cx="273" cy="99" r="35" fill={green} stroke="none" />
          <path d="m262 81 5-5" stroke="#b7ffa1" strokeWidth="9" />
        </g>
        <g className="mascot-face">
          <g className="mascot-eyes">
            <ellipse
              cx="179"
              cy="145"
              rx="16"
              ry="24"
              transform="rotate(-25 179 145)"
              fill={cream}
              strokeWidth="4"
            />
            <ellipse
              cx="211"
              cy="163"
              rx="16"
              ry="24"
              transform="rotate(-25 211 163)"
              fill={cream}
              strokeWidth="4"
            />
            <ellipse
              cx="183"
              cy="147"
              rx="6"
              ry="11"
              transform="rotate(-20 183 147)"
              fill={ink}
              stroke="none"
            />
            <ellipse
              cx="215"
              cy="165"
              rx="6"
              ry="11"
              transform="rotate(-20 215 165)"
              fill={ink}
              stroke="none"
            />
            <circle cx="185" cy="143" r="2" fill={cream} stroke="none" />
            <circle cx="217" cy="161" r="2" fill={cream} stroke="none" />
          </g>
          <path d="m164 116 15 3m29 14 15 7" strokeWidth="5" />
          <path d="M173 181q6 26 30 21" strokeWidth="4" />
          <path d="m169 181 7-4" strokeWidth="3" />
        </g>
        {role === "coach" && (
          <g className="mascot-accessory">
            <g transform="rotate(-9 311 220)">
              <rect
                x="278"
                y="173"
                width="70"
                height="92"
                rx="8"
                fill="#203624"
              />
              <rect
                x="286"
                y="182"
                width="54"
                height="74"
                rx="3"
                stroke={cream}
                strokeWidth="2"
              />
              <path
                d="M286 219h54m-34-37v8h15v-8m-15 74v-9h15v9"
                stroke={cream}
                strokeWidth="2"
              />
              <circle cx="313" cy="219" r="9" stroke={cream} strokeWidth="2" />
              <path
                d="m295 201 6 6m0-6-6 6m28 26 6 6m0-6-6 6m-26 2 22-24-1 8m1-8-8 2"
                stroke={green}
                strokeWidth="3"
              />
            </g>
            <path d="m182 213 21 13 9-8" stroke={cream} strokeWidth="3" />
            <path
              d="m202 227 10-1 4 9-9 7-11-5z"
              fill={cream}
              strokeWidth="3"
            />
          </g>
        )}
        {role === "scout" && (
          <g className="mascot-accessory">
            <path d="m304 173 25 35" stroke={ink} strokeWidth="18" />
            <path d="m304 173 25 35" stroke={cream} strokeWidth="10" />
            <circle cx="288" cy="149" r="34" fill="#c3edb2" strokeWidth="6" />
            <circle
              cx="288"
              cy="149"
              r="25"
              fill="#253e25"
              stroke={green}
              strokeWidth="3"
            />
            <path
              d="m276 158 23-24m-12 28 17-18"
              stroke="#9cbe8b"
              strokeWidth="3"
            />
            <path
              d="m88 251 5 9 11 1-8 7 2 11-10-5-10 5 2-11-8-7 11-1z"
              fill={cream}
              strokeWidth="3"
            />
          </g>
        )}
        {role === "staff" && (
          <g className="mascot-accessory">
            <rect x="307" y="157" width="14" height="14" rx="3" fill={cream} />
            <path d="m336 173 5-5" stroke={cream} strokeWidth="9" />
            <circle cx="314" cy="200" r="33" fill={cream} />
            <circle cx="314" cy="200" r="24" fill="#213821" strokeWidth="3" />
            <path d="M314 183v17l13 8" stroke={green} strokeWidth="4" />
            <path
              d="M302 179h3m-9 20h2m16 20v-2m17-18h2"
              stroke={cream}
              strokeWidth="2"
            />
            <path d="m99 238 14 3m-16 3 14 4" stroke={cream} strokeWidth="4" />
          </g>
        )}
        {role === "director" && (
          <g className="mascot-accessory">
            <path
              d="M298 210v-14q0-5 6-5h17q6 0 6 5v14"
              stroke={cream}
              strokeWidth="7"
            />
            <rect
              x="273"
              y="208"
              width="82"
              height="58"
              rx="9"
              fill="#242e20"
              stroke={cream}
              strokeWidth="4"
            />
            <path d="M275 223q38 20 77 0" stroke={cream} strokeWidth="3" />
            <rect
              x="307"
              y="227"
              width="13"
              height="13"
              rx="3"
              fill="#dfcf96"
              strokeWidth="3"
            />
            <path
              d="m110 228 8 4 8-4v13l-8 6-8-6z"
              fill="#dfcf96"
              strokeWidth="3"
            />
          </g>
        )}
        {role === "welcome" && (
          <g className="mascot-accessory">
            <path
              d="M283 205h64q8 0 8 8v37q0 8-8 8h-64q-8 0-8-8v-37q0-8 8-8z"
              fill={cream}
              strokeWidth="4"
            />
            <path
              d="m280 212 34 25 36-25m-71 41 21-19m50 19-20-19"
              strokeWidth="3"
            />
            <path d="m303 221 5-8 8 12 5-8" stroke="#177d28" strokeWidth="4" />
          </g>
        )}
      </g>
      <g
        className="mascot-motion-marks"
        stroke="#9cbb88"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <path d="m55 267 12-5m-1 18 11-3m241-208 9-7m-3 22 13-3" />
      </g>
    </svg>
  );
}
