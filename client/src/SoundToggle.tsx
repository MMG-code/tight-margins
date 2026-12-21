import { useEffect, useState } from "react";
import { isMuted, play, setMuted, subscribeMute } from "./sound";
import "./achievements.css";

/** Small speaker button. Mute is persisted by sound.ts. */
export function SoundToggle() {
  const [muted, setM] = useState(isMuted());
  useEffect(() => subscribeMute(setM), []);
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-label={muted ? "Unmute sound" : "Mute sound"}
      aria-pressed={muted}
      onClick={() => { const next = !muted; setMuted(next); if (!next) play("tap"); }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
        {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />}
      </svg>
    </button>
  );
}
