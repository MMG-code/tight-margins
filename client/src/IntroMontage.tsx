import { useEffect, useRef } from "react";
import { ART } from "./art";
import "./intro.css";

const KEY = "tm-intro-v2";

export function introSeen(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function markIntroSeen() {
  try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode */ }
}

export function IntroMontage(props: { onDone: () => void }) {
  const done = useRef(props.onDone);
  done.current = props.onDone;

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => {
      markIntroSeen();
      done.current();
    };
    if (reduced) {
      finish();
      return;
    }
    const t = window.setTimeout(finish, 2600);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const skip = () => {
    markIntroSeen();
    props.onDone();
  };

  return (
    <div className="intro" role="dialog" aria-label="Tight Margins intro" onClick={skip}>
      <div className="intro-flash" aria-hidden />
      <article className="intro-card intro-bam1">
        <p className="intro-kicker">Sky Sports · Breaking News</p>
        <h2>Breaking News · £42M Deadline Day Shock</h2>
        <div className="intro-ticker"><span>LIVE · TRANSFER DESK · FEES MOVING · WINDOW CLOSING · </span></div>
      </article>
      <article className="intro-card intro-bam2">
        <p className="intro-kicker intro-kicker-em">Broadcast desk</p>
        <h2>Player of the Month · Unstoppable Form</h2>
      </article>
      <article className="intro-card intro-bam3">
        <p className="intro-kicker">Back page</p>
        <h2>90+4' Title Decider · Pure Drama</h2>
        <p className="intro-sub">Winning or sacked — fine margins</p>
      </article>
      <div
        className="intro-land"
        style={{
          backgroundImage: `radial-gradient(ellipse 78% 62% at 50% 50%, rgba(5,8,14,.82) 0%, rgba(5,8,14,.52) 58%, rgba(5,8,14,.70) 100%), url(${ART.hero})`,
        }}
      >
        <div className="intro-land-stack">
          <p className="intro-land-kicker">Football simulation</p>
          <h1>Tight Margins</h1>
          <p className="intro-land-sub">Buy low. Sell high. Don&rsquo;t blink.</p>
          <p className="intro-land-enter">Tap to enter</p>
        </div>
      </div>
      <div className="intro-wipe" aria-hidden />
      <button type="button" className="intro-skip" onClick={skip}>Skip intro</button>
    </div>
  );
}
