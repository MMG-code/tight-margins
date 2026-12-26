// Pack-opening card reveal for Draft Cup. Tapping a footballer opens a pack,
// the card comes out with the real photo (or the club silhouette) and the
// season numbers the dataset actually has. Signing still needs a confirm.
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ClubBadge } from "./Badge";
import { PlayerPhoto } from "./PlayerPhoto";
import { CountUp } from "./Motion";
import { LEAGUE_LABEL, type League } from "./game";
import { cardRevealStats } from "./cardStats";
import { play } from "./sound";
import { BrandLogo } from "./BrandLogo";
import type { Card, Pos } from "./draftcup";
import "./cardreveal.css";

const TIER_LABEL = { common: "Common", rare: "Rare", star: "Star", icon: "Icon" } as const;
const POSL: Record<Pos, string> = { G: "GK", D: "DEF", M: "MID", F: "ATT" };
const POSFULL: Record<Pos, string> = { G: "goalkeeper", D: "defender", M: "midfielder", F: "forward" };
const seasonLabel = (n: number) => `${n}/${String((n + 1) % 100).padStart(2, "0")}`;
const PARTICLES = new Set(["de", "van", "von", "da", "di", "dos", "le", "el", "al", "ter", "ten", "der", "du", "la", "del"]);
function surname(n: string): string {
  const w = n.trim().split(/\s+/);
  if (w.length <= 1) return n;
  let i = w.length - 1;
  while (i > 0 && PARTICLES.has(w[i - 1]!.toLowerCase())) i--;
  return w.slice(i).join(" ");
}

const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Phase = "pack" | "open" | "card" | "settled";

export function CardReveal(props: {
  card: Card;
  chem?: number;
  onDismiss: () => void;
  onSign: () => void;
}) {
  const { card } = props;
  const titleId = useId();
  const signRef = useRef<HTMLButtonElement>(null);
  const skipRef = useRef(false);
  const [phase, setPhase] = useState<Phase>(() => (reducedMotion() ? "settled" : "pack"));
  const stats = useMemo(() => cardRevealStats(card), [card]);
  const league = LEAGUE_LABEL[card.league as League] ?? card.league;
  const settled = phase === "settled";

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    if (reducedMotion()) {
      setPhase("settled");
      return;
    }
    play("flip");
    const timers = [
      window.setTimeout(() => { if (!skipRef.current) setPhase("open"); }, 280),
      window.setTimeout(() => { if (!skipRef.current) setPhase("card"); }, 720),
      window.setTimeout(() => {
        if (!skipRef.current) {
          setPhase("settled");
          if (card.tier === "star" || card.tier === "icon") play("unlock");
        }
      }, 1280),
    ];
    return () => { for (const t of timers) window.clearTimeout(t); };
  }, [card.id, card.tier]);

  useEffect(() => {
    if (settled) signRef.current?.focus({ preventScroll: true });
  }, [settled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); props.onDismiss(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.onDismiss]);

  const skip = () => {
    if (settled) return;
    skipRef.current = true;
    setPhase("settled");
  };

  return createPortal(
    <div className={`cr-overlay phase-${phase}`} role="presentation">
      <button type="button" className="cr-backdrop" aria-label="Close card" onClick={props.onDismiss} />
      <div className="cr-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <p className="cr-kicker dc-condensed">Draft Cup pack</p>
        <div className="cr-stage" onClick={skip}>
          <div className="cr-pack" aria-hidden={phase !== "pack" && phase !== "open"}>
            <div className="cr-pack-lid">
              <span className="cr-pack-brand"><BrandLogo variant="mark" /></span>
              <span className="cr-pack-sub">DRAFT CUP</span>
            </div>
            <div className="cr-pack-body">
              <span className="cr-pack-foil" />
              <span className="cr-pack-mark dc-condensed">XI</span>
            </div>
          </div>
          <article className={`cr-card tier-${card.tier}`}>
            <div className="cr-card-front">
              <div className="cr-photo">
                <PlayerPhoto name={card.name} id={card.pid} pos={card.pos} club={card.club} size={120} />
              </div>
              <div className="cr-head">
                <b className="cr-rate dc-condensed">{settled ? <CountUp value={card.rating} ms={520} /> : card.rating}</b>
                <span className="cr-head-side">
                  <span className="cr-pos dc-condensed">{POSL[card.pos]}</span>
                  <span className="cr-tier">{TIER_LABEL[card.tier]}</span>
                </span>
              </div>
              <h2 id={titleId} className="cr-name dc-condensed">{card.name}</h2>
              <p className="cr-club"><ClubBadge club={card.club} size={18} /><span>{card.club}</span></p>
              <p className="cr-meta">{POSFULL[card.pos]} · {seasonLabel(card.season)} · Age {card.age} · {card.nat} · {league}</p>
              {props.chem != null && props.chem > 0 && <p className="cr-chem">+{props.chem.toFixed(1)} chemistry with this pick</p>}
              {stats.length > 0 ? (
                <div className="cr-stats-scroll">
                  <dl className="cr-stats">
                    {stats.map((s, i) => (
                      <div key={s.key} style={{ "--i": i } as CSSProperties}>
                        <dt>{s.label}</dt>
                        <dd className="dc-condensed">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <p className="cr-nostats">Season numbers are not on file for this card.</p>
              )}
            </div>
          </article>
        </div>
        {!settled && <p className="cr-skip">Tap to skip</p>}
        <div className={`cr-actions${settled ? " on" : ""}`}>
          <button ref={signRef} type="button" className="btn-hard btn-sign dc-btn" onClick={props.onSign}
            aria-label={`Sign ${card.name}`}>
            Sign {surname(card.name)}
          </button>
          <button type="button" className="btn-hard btn-ghost dc-btn" onClick={props.onDismiss} aria-label="Back to the pack">
            Back to pack
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
