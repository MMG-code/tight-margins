// Content depth pack 2 rig: template copy must always describe real state,
// never leak undefined/NaN, stay idempotent per week, and respect caps.
import * as M from "../client/src/career";
import * as H from "../client/src/hub";
import * as X from "../client/src/complexity";
import * as C2 from "../client/src/content2";

let checks = 0, issues = 0;
const ok = (cond: boolean, label: string) => { checks++; if (!cond) { issues++; console.log("  ISSUE:", label); } };
const clean = (s: string) => s.length > 10 && !/undefined|NaN|\[object/.test(s);

let newsTotal = 0, discourseTotal = 0;
const headlines = new Set<string>();
for (const [club, season] of [["Leeds", 2000], ["Arsenal", 2010], ["Wrexham", 2020], ["Celtic", 2005]] as const) {
  const c = M.newCareer("Rig", club, season);
  if (c.phase === "preseason" || c.phase === "january") c.phase = "season";
  for (let w = 0; w < 40 && c.phase !== "review" && c.phase !== "sacked"; w++) {
    M.playWeek(c);
    H.generateNews(c); H.maybeDiscourse(c); X.boardAction(c); X.newsCycle(c); X.maybePress(c);
    const items = C2.contentNews(c);
    ok(items.length <= 2, `${club} w${c.week}: pack2 news cap (${items.length})`);
    ok(C2.contentNews(c).length === 0, `${club} w${c.week}: pack2 news idempotent`);
    for (const n of items) {
      newsTotal++; headlines.add(n.headline.replace(/[A-Z][a-z]+(?: [A-Z][a-z]+)+/g, "NAME"));
      ok(clean(n.headline) && clean(n.body), `${club} w${c.week}: clean copy "${n.headline}"`);
      ok(n.season === c.season && n.week === c.week, `${club}: news stamped with career week`);
    }
    const ev = C2.maybeDiscourse2(c);
    ok(C2.maybeDiscourse2(c) === null, `${club} w${c.week}: discourse2 idempotent`);
    if (ev) {
      discourseTotal++;
      ok(clean(ev.title) && clean(ev.body), `${club}: clean discourse "${ev.title}"`);
      ok(ev.choices.length >= 2 && ev.choices.every((ch) => clean(ch.label) && ch.effect.length > 2),
        `${club}: discourse choices labelled with effects`);
      const before = c.players[ev.playerId]?.morale ?? 0;
      const msg = H.resolveDiscourse(c, ev.id, 0);
      ok(clean(msg) && !!ev.resolved, `${club}: discourse resolves (${msg})`);
      ok(Number.isFinite(c.players[ev.playerId]?.morale ?? before), `${club}: morale finite after resolve`);
    }
    // Simulate the manager answering conversations, as the Hub UI allows.
    for (const d of H.hubOf(c).discourse ?? []) if (!d.resolved) H.resolveDiscourse(c, d.id, 0);
    const st = H.hubOf(c);
    ok((st.newsFeed?.length ?? 0) <= 60, `${club}: news feed capped`);
    ok((st.discourse?.length ?? 0) <= 40, `${club}: discourse capped`);
    ok((st.discourse ?? []).filter((d) => !d.resolved).length <= 1, `${club}: at most one open conversation`);
  }
  // Save round-trip keeps pack-2 state and stays loadable.
  const loaded = M.deserializeCareer(M.serializeCareer(c));
  ok(!!loaded && loaded.userClub === c.userClub, `${club}: save round-trip`);
}
ok(newsTotal > 20, `pack2 news actually fires (${newsTotal})`);
ok(headlines.size >= 8, `headline variety across careers (${headlines.size} shapes)`);

// Guess Who / Draft Cup beats: every branch, deterministic, clean.
for (let shown = 1; shown <= 10; shown++)
  for (const done of [false, true]) for (const won of [false, true]) {
    const b = C2.guessBeat({ shown, total: 10, done, won, gaveUp: done && !won && shown % 2 === 0, seed: "rig" });
    ok(clean(b.line) && b.kicker.length > 2, `guessBeat ${shown}/${done}/${won}`);
    ok(b.line === C2.guessBeat({ shown, total: 10, done, won, gaveUp: done && !won && shown % 2 === 0, seed: "rig" }).line,
      "guessBeat deterministic");
  }
for (const [won, played, gf, ga] of [[true, 4, 9, 2], [true, 4, 6, 0], [true, 3, 13, 4],
  [false, 4, 5, 6], [false, 3, 4, 5], [false, 1, 0, 2]] as const) {
  const b = C2.cupBeat({ won, played, totalRounds: 4, gf, ga, seed: "rig" });
  ok(clean(b.line) && b.kicker.length > 2, `cupBeat won=${won} played=${played}`);
}
console.log(`content2: ${JSON.stringify(C2.CONTENT2_COUNTS)} news=${newsTotal} discourse=${discourseTotal} headlineShapes=${headlines.size}`);
console.log(`content2_rig: ${checks} checks, ${issues} issues`);
if (issues) process.exit(1);
