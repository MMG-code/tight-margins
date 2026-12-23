import { useEffect, useRef, useState } from "react";
import { subscribe } from "./achievementStore";
import type { Achievement, AchievementMode } from "./achievementStore";
import { play } from "./sound";
import "./achievements.css";

const MODE_COLOUR: Record<AchievementMode, string> = {
  duel: "#c8102e", cup: "#1d4e89", career: "#14613c", global: "#5b3a8e",
};
const MODE_GLYPH: Record<AchievementMode, string> = { duel: "V", cup: "C", career: "M", global: "A" };

/** Glass medal disc with a mode letter. Locked renders in slate. */
export function Medal(props: { mode: AchievementMode; size?: number; locked?: boolean; label?: string }) {
  const { mode, size = 48, locked } = props;
  const c = locked ? "#6b7384" : MODE_COLOUR[mode];
  return (
    <span
      className={`ach-medal ${locked ? "locked" : ""}`}
      style={{ width: size, height: size, ["--medal" as string]: c }}
      aria-hidden="true"
    >
      {locked ? "?" : MODE_GLYPH[mode]}
    </span>
  );
}

interface Toast { key: number; a: Achievement; out?: boolean }
const LIFE = 4000;
const MAX = 3;

/** Mount once at the app root. Shows a stack of toasts, each gone after 4s. */
export function AchievementToaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const off = subscribe((a) => {
      const key = ++seq.current;
      play("unlock");
      setToasts((t) => [...t.slice(-(MAX - 1)), { key, a }]);
      timers.current.push(window.setTimeout(() => setToasts((t) => t.map((x) => (x.key === key ? { ...x, out: true } : x))), LIFE - 220));
      timers.current.push(window.setTimeout(() => setToasts((t) => t.filter((x) => x.key !== key)), LIFE));
    });
    return () => { off(); timers.current.forEach(clearTimeout); timers.current = []; };
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="ach-toasts" role="status" aria-live="polite">
      {toasts.map(({ key, a, out }) => (
        <div key={key} className={`ach-toast${out ? " out" : ""}`} style={{ borderLeftColor: MODE_COLOUR[a.mode] }}>
          <Medal mode={a.mode} size={44} />
          <div style={{ minWidth: 0 }}>
            <div className="kicker">Achievement unlocked</div>
            <div className="t">{a.title}</div>
            <div className="b">{a.blurb}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
