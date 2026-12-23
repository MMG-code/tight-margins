import { useEffect, useRef, useState } from "react";
import {
  commentaryEnabled, crowdEnabled, isMuted, musicEnabled, play, setCommentaryEnabled, setCrowdEnabled, setMusicEnabled, setMuted, subscribeMute,
} from "./sound";
import "./achievements.css";

const PARTS: [label: string, get: () => boolean, set: (on: boolean) => void][] = [
  ["Music", musicEnabled, setMusicEnabled],
  ["Commentary", commentaryEnabled, setCommentaryEnabled],
  ["Crowd", crowdEnabled, setCrowdEnabled],
];

/** Small speaker button. Opens switches for all sound, music, commentary and crowd. sound.ts remembers them. */
export function SoundToggle() {
  const [muted, setM] = useState(isMuted());
  const [open, setOpen] = useState(false);
  const [, redraw] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => subscribeMute(setM), []);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const row = (label: string, on: boolean, flip: () => void, off = false) => (
    <button key={label} type="button" role="switch" aria-checked={on} disabled={off} className="sound-row" onClick={flip}>
      <span>{label}</span><i aria-hidden="true" />
    </button>
  );
  return (
    <div className="sound-box" ref={box}>
      <button type="button" className="sound-toggle" data-muted={muted} aria-label={muted ? "Sound settings, sound is off" : "Sound settings"}
        aria-expanded={open} onClick={() => { setOpen(!open); play("tap"); }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
          <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
          {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />}
        </svg>
      </button>
      {open && (
        <div className="sound-panel" role="group" aria-label="Sound settings">
          {row("All sound", !muted, () => { setMuted(!muted); if (muted) play("tap"); })}
          {PARTS.map(([label, get, set]) => row(label, get(), () => { set(!get()); redraw((n) => n + 1); }, muted))}
        </div>
      )}
    </div>
  );
}
