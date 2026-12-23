import { useCallback, useEffect, useRef, useState } from "react";
import { BrandLogo } from "./BrandLogo";
import { TAGLINE } from "./lib";
import "./intro.css";

const KEY = "tm-intro-v3";
const SRC = `${import.meta.env.BASE_URL}media/intro-trailer-v6.mp4`;
const FADE_MS = 420;

export function introSeen(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function markIntroSeen() {
  try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode */ }
}

function isAutoplayBlock(err: unknown): boolean {
  return err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError");
}

export function IntroMontage(props: { onDone: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const done = useRef(props.onDone);
  done.current = props.onDone;
  const finished = useRef(false);
  const fadeTimer = useRef<number>(0);
  const [leaving, setLeaving] = useState(false);
  const [needsUnmute, setNeedsUnmute] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [endCard, setEndCard] = useState(false);
  const endTimer = useRef<number>(0);

  const finish = useCallback((immediate = false) => {
    if (finished.current) return;
    finished.current = true;
    markIntroSeen();
    const video = videoRef.current;
    if (video) video.pause();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (immediate || reduced) {
      done.current();
      return;
    }
    setLeaving(true);
    fadeTimer.current = window.setTimeout(() => done.current(), FADE_MS);
  }, []);

  const showEndCard = useCallback(() => {
    if (finished.current) return;
    const video = videoRef.current;
    if (video) video.pause();
    setEndCard(true);
    window.clearTimeout(endTimer.current);
    endTimer.current = window.setTimeout(() => finish(), 1600);
  }, [finish]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;

    let stallTimer = 0;
    const armStall = () => {
      window.clearTimeout(stallTimer);
      const seconds = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 12;
      stallTimer = window.setTimeout(() => finish(true), (seconds + 3) * 1000);
    };

    const start = async () => {
      video.muted = false;
      try {
        await video.play();
        if (!cancelled) {
          setNeedsUnmute(false);
          setNeedsTap(false);
          armStall();
        }
      } catch (err) {
        if (cancelled) return;
        if (!isAutoplayBlock(err)) {
          finish(true);
          return;
        }
        video.muted = true;
        try {
          await video.play();
          if (!cancelled) {
            setNeedsUnmute(true);
            setNeedsTap(false);
            armStall();
          }
        } catch (mutedErr) {
          if (cancelled) return;
          if (isAutoplayBlock(mutedErr)) setNeedsTap(true);
          else finish(true);
        }
      }
    };

    void start();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(stallTimer);
      window.clearTimeout(fadeTimer.current);
      window.clearTimeout(endTimer.current);
      video.pause();
    };
  }, [finish]);

  const enableSound = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    try {
      await video.play();
      setNeedsUnmute(false);
      setNeedsTap(false);
    } catch {
      video.muted = true;
      try { await video.play(); } catch { /* skip still works */ }
    }
  };

  return (
    <div
      className={`intro intro-video${leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Tight Margins intro"
    >
      <video
        ref={videoRef}
        className="intro-video-el"
        src={SRC}
        playsInline
        preload="auto"
        autoPlay
        onEnded={() => showEndCard()}
        onError={() => finish(true)}
      />
      {endCard && (
        <div className="intro-end" role="img" aria-label={`Tight Margins. ${TAGLINE}`}>
          <BrandLogo variant="end" />
          <p className="intro-end-tag">{TAGLINE}</p>
        </div>
      )}
      {(needsUnmute || needsTap) && !endCard && (
        <button type="button" className="intro-unmute" onClick={() => { void enableSound(); }}>
          {needsTap ? "Tap to play" : "Tap for sound"}
        </button>
      )}
      <button type="button" className="intro-skip" onClick={() => finish()}>
        Skip
      </button>
    </div>
  );
}
