import { useEffect, useState, type ReactNode } from "react";
import "./intro.css";

export function ModeTransition(props: { token: number; accent: string; children: ReactNode }) {
  const [phase, setPhase] = useState<"idle" | "turn">("idle");

  useEffect(() => {
    if (props.token === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPhase("turn");
    const t = window.setTimeout(() => setPhase("idle"), 320);
    return () => window.clearTimeout(t);
  }, [props.token]);

  return (
    <div className={`mode-stage ${phase === "turn" ? "is-turning" : ""}`} style={{ ["--wipe" as string]: props.accent }}>
      {props.children}
      {phase === "turn" && <div className="mode-wipe" aria-hidden />}
    </div>
  );
}
