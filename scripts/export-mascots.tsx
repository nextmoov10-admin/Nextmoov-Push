import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextMoveMascot } from "../src/components/next-move-mascot";

const directory = resolve(process.cwd(), "public/images/network-mascots");
mkdirSync(directory, { recursive: true });
for (const role of [
  "welcome",
  "coach",
  "staff",
  "scout",
  "director",
] as const) {
  writeFileSync(
    resolve(directory, `${role}.svg`),
    renderToStaticMarkup(<NextMoveMascot role={role} />) + "\n",
  );
}
console.log("Five editable NEXT MOVE mascot SVGs exported.");
