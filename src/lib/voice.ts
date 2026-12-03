import { isParentVisit } from "./attribution";

/**
 * Who reads the path: the player (tu), or a parent sent by the PERFMASTER parents page
 * (vous, about their son). Same screens, same answers, same clubs: only the words change.
 */
export type Voice = "player" | "parent";
export const say = (voice: Voice, player: string, parent: string) => (voice === "parent" ? parent : player);
/** Read in the browser only (the origin cookie): the server and the first paint speak to the player. */
export const readVoice = (): Voice => (typeof window !== "undefined" && isParentVisit() ? "parent" : "player");
