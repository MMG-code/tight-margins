import { ACHIEVEMENTS, MODE_LABELS, unlockedAt, unlockedIds } from "./achievementStore";
import type { AchievementMode } from "./achievementStore";
import { BOOSTS } from "./draftcup";
import { Medal } from "./AchievementToaster";
import { ART } from "./art";
import "./achievements.css";

const ORDER: AchievementMode[] = ["duel", "cup", "career", "global"];
const fmt = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

export function AchievementsScreen(props: { onBack: () => void }) {
  const have = new Set(unlockedIds());
  const total = ACHIEVEMENTS.length;
  const done = ACHIEVEMENTS.filter((a) => have.has(a.id)).length;
  const pct = Math.round((done / total) * 100);
  const byId = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
  return (
    <div className="ach-screen">
      <div className="ach-head">
        <button type="button" className="ach-back" onClick={props.onBack}>Back</button>
        <h1 className="ach-title">Achievements</h1>
      </div>
      <div className="ach-hero">
        <img src={ART.achievements} alt="" />
        <div className="ach-hero-scrim" />
        <p className="ach-hero-kicker">Trophy cabinet</p>
      </div>
      <div className="panel ach-prog">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span className="font-condensed" style={{ fontSize: 22, fontWeight: 800 }}>{done} of {total} unlocked</span>
          <span style={{ fontWeight: 700, color: "var(--dim)" }}>{pct}%</span>
        </div>
        <div className="ach-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}><i style={{ width: `${pct}%` }} /></div>
      </div>

      {ORDER.map((mode) => {
        const list = ACHIEVEMENTS.filter((a) => a.mode === mode);
        const n = list.filter((a) => have.has(a.id)).length;
        return (
          <section key={mode}>
            <div className="ach-mode">{MODE_LABELS[mode]}<span>{n}/{list.length}</span></div>
            <div className="ach-grid">
              {list.map((a) => {
                const on = have.has(a.id);
                const hidden = !on && a.secret;
                return (
                  <div key={a.id} className={`ach-card${on ? "" : " locked"}`}>
                    <Medal mode={a.mode} size={46} locked={!on} />
                    <div className="n">{hidden ? "???" : a.title}</div>
                    <div className="d">{hidden ? "A secret. Keep playing." : a.blurb}</div>
                    {on && <div className="when">{fmt(unlockedAt(a.id))}</div>}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="ach-mode">Boosts unlocked<span>Draft Cup</span></div>
      <div className="panel ach-boosts">
        {BOOSTS.filter((b) => b.unlock).map((b) => {
          const on = have.has(b.unlock!);
          const src = byId.get(b.unlock!);
          return (
            <div key={b.id} className={`ach-boost${on ? " on" : ""}`}>
              <div className="lock" aria-hidden="true">{on ? "\u2713" : "\u00d7"}</div>
              <div style={{ minWidth: 0 }}>
                <div className="bn">{b.label} <span style={{ fontWeight: 600, color: on ? "var(--profit)" : "var(--dim)" }}>{on ? "Unlocked" : "Locked"}</span></div>
                <div className="bd">{b.blurb} {on ? "" : `Earn "${src?.title ?? b.unlock}".`}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
