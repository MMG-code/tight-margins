import { type ReactNode } from "react";
import "./intro.css";

export type TransitionPhase = "idle" | "cover" | "reveal";

/** Cover the current screen, then uncover the next one. App swaps the view while covered. */
export function ModeTransition(props: { phase: TransitionPhase; accent: string; children: ReactNode }) {
  const busy = props.phase !== "idle";
  return (
    <div
      className={`mode-stage${busy ? " is-busy" : ""}${props.phase === "cover" ? " is-cover" : ""}${props.phase === "reveal" ? " is-reveal" : ""}`}
      style={{ ["--wipe" as string]: props.accent }}
    >
      {props.children}
      {busy && <div className="mode-wipe" aria-hidden />}
    </div>
  );
}

export const COVER_MS = 280;
export const REVEAL_MS = 280;
