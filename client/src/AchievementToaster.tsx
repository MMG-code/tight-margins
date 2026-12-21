import { useEffect, useRef, useState } from "react";
import { subscribe } from "./achievements";
import type { Achievement, AchievementMode } from "./achievements";
import { play } from "./sound";
import "./achievements.css";

const MODE_COLOUR: Record<AchievementMode, string> = {
  duel: "#c8102e", cup: "#1d4e89", career: "#14613c", global: "#5b3a8e",
};
const MODE_GLYPH: Record<AchievementMode, string> = { duel: "V", cup: "C", career: "M", global: "A" };

/** Medal icon: flat ribbon, ringed disc, mode letter. Locked renders in grey. */
export function Medal(props: { mode: AchievementMode; size?: number; locked?: boolean; label?: string }) {
  const { mode, size = 48, locked } = props;
  const c = locked ? "#9d9684" : MODE_COLOUR[mode];
  const gold = locked ? "#c9c3b0" : "#f2b705";
  return (
    <svg className="ach-medal" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M14 2h8l4 18h-8z" fill={c} stroke="#1a1d21" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M34 2h-8l-4 18h8z" fill={locked ? "#b8b29e" : "#fffdf4"} stroke="#1a1d21" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="24" cy="31" r="14" fill={gold} stroke="#1a1d21" strokeWidth="1.5" />
      <circle cx="24" cy="31" r="10" fill={c} stroke="#1a1d21" strokeWidth="1.5" />
      <text x="24" y="36.5" textAnchor="middle" fontFamily="Barlow Condensed, Barlow, sans-serif" fontWeight="800" fontSize="15" fill={locked ? "#fffdf4" : "#fffdf4"}>
        {locked ? "?" : MODE_GLYPH[mode]}
      </text>
    </svg>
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
