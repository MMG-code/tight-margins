// Who Am I? headless rig. Run: npx tsx scripts/guesswho_rig.ts
import { PLAYERS, allPlayers, loadExtraLeagues, extraReady, type League, type PlayerRec } from "../client/src/game";
import * as W from "../client/src/guesswho";
import { loadProfiles, profilesReady, profileOf } from "../client/src/profiles";

let tests = 0, fails = 0;
const failMsgs: string[] = [];
function ok(cond: boolean, msg: string) {
  tests++;
  if (!cond) { fails++; if (failMsgs.length < 40) failMsgs.push(msg); }
}
const POS_WORD: Record<string, string> = { G: "goalkeeper", D: "defender", M: "midfielder", F: "forward" };

/** Is every clue in the round true to the player's record? */
function checkTruth(round: W.Round, tag: string) {
  const p = PLAYERS.get(round.id);
  ok(!!p, `${tag} player exists ${round.id}`);
  if (!p) return;
  const rows = Object.entries(p.s).filter(([, r]) => !!r[1]).map(([s, r]) => [Number(s), r] as const).sort((a, b) => a[0] - b[0]);
  const clubs = new Set(rows.map(([, r]) => r[1]));
  ok(round.name === p.n && round.key === W.norm(p.n), `${tag} name/key`);
  ok(round.clues.length >= 3, `${tag} at least 3 clues (${round.clues.length})`);
  ok(round.clues.length <= 10, `${tag} at most 10 clues`);
  const kinds = round.clues.map((c) => c.kind);
  if (round.kind === "ladder") ok(new Set(kinds).size === kinds.length, `${tag} no repeated clue kind`);
  ok(kinds[kinds.length - 1] === "initials", `${tag} initials last`);
  for (const c of round.clues) {
    const all = c.text + " " + (c.clubs ?? []).join(" ") + " " + (c.stints ?? []).map((s) => s.club).join(" ");
    ok(c.kind === "initials" || !W.leaks(p.n, all), `${tag} no name leak in "${c.text}" for ${p.n}`);
    ok(!/\u2014|;/.test(c.text) && c.text.length > 0, `${tag} copy rules "${c.text}"`);
    switch (c.kind) {
      case "role": {
        ok(c.text.includes(POS_WORD[p.p]!), `${tag} role pos`);
        const decs = [...c.text.matchAll(/(\d{4})s/g)].map((m) => Number(m[1]));
        const a = Math.floor(rows[0]![0] / 10) * 10, b = Math.floor(rows[rows.length - 1]![0] / 10) * 10;
        ok(decs[0] === a && decs[decs.length - 1] === b, `${tag} role era ${c.text} vs ${a}-${b}`);
        break;
      }
      case "build": {
        const pr = profileOf(p.i);
        const h = c.text.match(/(\d+) cm/);
        if (h) ok(pr?.h === Number(h[1]), `${tag} height true`);
        if (/left-footed/.test(c.text)) ok(pr?.foot === "L", `${tag} foot L`);
        if (/right-footed/.test(c.text)) ok(pr?.foot === "R", `${tag} foot R`);
        break;
      }
      case "detail": ok(profileOf(p.i)?.sp?.toLowerCase() === c.text.replace(/^Best known as an? /, "").replace(/\.$/, ""), `${tag} detail true`); break;
      case "caps": ok(c.text.startsWith(`${profileOf(p.i)?.caps} cap`), `${tag} caps true`); break;
      case "nation": ok(c.text.includes(p.c), `${tag} nation`); break;
      case "born": {
        const m = c.text.match(/(\d{4})s/);
        ok(!!m && Math.floor(Number(p.d.slice(0, 4)) / 10) * 10 === Number(m![1]), `${tag} born decade`);
        break;
      }
      case "club": case "other":
        ok((c.clubs ?? []).every((x) => clubs.has(x)), `${tag} club in rows`); break;
      case "stat": {
        const m = c.text.match(/^In (\d{4})\/\d\d at (.+?): /);
        const r = m ? p.s[m[1]!] : undefined;
        ok(!!r && r[1] === m![2], `${tag} stat season and club match`);
        if (r) {
          const g = (re: RegExp) => Number(c.text.match(re)?.[1] ?? 0);
          ok(g(/(\d+) games?/) === r[2], `${tag} stat apps`);
          if (p.p !== "G") ok(g(/(\d+) goals?/) === r[3] && (r[4] == null ? !/assists?/.test(c.text) : g(/(\d+) assists?/) === r[4]), `${tag} stat g/a`);
          if (p.p === "G") ok(r[5] == null ? !/clean sheets?/.test(c.text) : g(/(\d+) clean sheets?/) === r[5], `${tag} stat clean sheets`);
        }
        break;
      }
      case "peak": {
        const m = c.text.match(/\((\d{4})\)/);
        ok(!!m && typeof p.v[m![1]!] === "number" && p.v[m![1]!] === Math.max(...Object.values(p.v)), `${tag} peak year is the max`);
        break;
      }
      case "europe": {
        const m = c.text.match(/^In (\d{4})\/\d\d he played (\d+)/);
        ok(!!m && Number(p.s[m![1]!]?.[21]) === Number(m![2]), `${tag} europe apps`);
        break;
      }
      case "totals": {
        const apps = rows.reduce((a, [, r]) => a + (r[2] || 0), 0);
        ok(c.text.includes(`${apps} game`), `${tag} totals apps ${apps} in "${c.text}"`);
        break;
      }
      case "path": {
        for (const s of c.stints ?? []) {
          if (s.from !== undefined && s.to !== undefined) {
            ok(p.s[String(s.from)]?.[1] === s.club && p.s[String(s.to)]?.[1] === s.club, `${tag} stint years ${s.club} ${s.from}-${s.to}`);
          }
        }
        break;
      }
      case "initials": {
        const letters = W.norm(p.n).replace(/ /g, "").length;
        ok(c.text.includes(`${letters} letters`), `${tag} letters count`);
        break;
      }
      default: break;
    }
  }
  // answer accepted, also with accents stripped, shouty and extra spaces
  for (const variant of [p.n, p.n.toUpperCase(), p.n.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), `  ${p.n}  `]) {
    const rs = W.startRound(round);
    ok(W.guessName(rs, variant).result === "correct", `${tag} accepts "${variant}"`);
  }
  ok(W.guessName(W.startRound(round), "Definitely Not A Player").result === "wrong", `${tag} rejects wrong`);
  // duplicate names: any other record with the same normalised name also counts
  for (const q of allPlayers()) {
    if (q.i !== p.i && W.norm(q.n) === round.key) { ok(W.guessName(W.startRound(round), q.n).result === "correct", `${tag} duplicate name accepted`); break; }
  }
  // path clues grow monotonically
  if (round.kind === "career") {
    const paths = round.clues.filter((c) => c.kind === "path");
    ok(paths.length >= 2, `${tag} career has stages`);
    for (let i = 1; i < paths.length; i++) ok(paths[i]!.stints!.length > paths[i - 1]!.stints!.length, `${tag} path grows`);
    ok(paths[paths.length - 1]!.hidden === 0, `${tag} full path at the end`);
  }
}

const dist = new Map<number, number>();
let totalRounds = 0, shortRounds = 0;
function runConfig(label: string, cfg: W.PoolCfg, kind: W.RoundKind, games: number, rounds = 5) {
  let n = 0;
  for (let g = 0; g < games; g++) {
    const seed = W.seedFromString(`${label}-${kind}-${g}`);
    const game = W.buildGame({ kind, cfg, seed, rounds });
    ok(game.length === rounds, `${label} ${kind} game ${g} has ${rounds} rounds (${game.length})`);
    const keys = new Set(game.map((r) => r.key));
    ok(keys.size === game.length, `${label} no repeated players in a game`);
    const again = W.buildGame({ kind, cfg, seed, rounds });
    ok(JSON.stringify(again) === JSON.stringify(game), `${label} deterministic for seed`);
    for (const r of game) {
      checkTruth(r, `${label}/${kind}`);
      n++;
      if (kind === "ladder") {
        totalRounds++;
        dist.set(r.clues.length, (dist.get(r.clues.length) ?? 0) + 1);
        if (r.clues.length < 5) shortRounds++;
      }
    }
  }
  return n;
}

async function main() {
  await loadProfiles();
  console.log("Profiles loaded:", profilesReady());
  console.log("Players in core file:", allPlayers().length);
  // ---------------------------------------------------------------- scoring
  let prev = 99;
  for (let s = 1; s <= 14; s++) { const p = W.pointsFor(s); ok(p <= prev && p >= 1, `points monotone at ${s}`); prev = p; }
  ok(W.pointsFor(1) === 10 && W.pointsFor(10) === 1 && W.pointsFor(0) === 10, "points anchors");

  // ---------------------------------------------------------------- names and search
  ok(W.norm("Özil") === "ozil" && W.norm("N'Golo Kanté") === "n golo kante" && W.norm("Mbappé") === "mbappe" && W.norm("Ødegaard") === "odegaard" && W.norm("Łukasz") === "lukasz", "norm accents");
  const poolAll = W.poolOf({ leagues: ["PL", "ES", "DE", "IT", "FR"], eras: W.ALL_ERAS });
  const index = W.buildIndex(poolAll);
  const top = (q: string) => W.search(index, q).map((e) => e.name);
  ok(top("ozil").includes("Mesut Özil"), "search ozil");
  ok(top("OZIL").includes("Mesut Özil"), "search OZIL");
  ok(top("Özil").includes("Mesut Özil"), "search Özil");
  ok(top("kante").includes("N'Golo Kanté"), "search kante");
  ok(top("n golo").includes("N'Golo Kanté"), "search n golo");
  ok(top("ngolo").includes("N'Golo Kanté") || top("golo kan").includes("N'Golo Kanté"), "search golo kan");
  ok(top("mbappe")[0] === "Kylian Mbappé", `search mbappe first (${top("mbappe")[0]})`);
  ok(top("kylian mb").includes("Kylian Mbappé"), "search kylian mb");
  ok(top("mbape").includes("Kylian Mbappé"), "fuzzy mbape");
  ok(top("haland").includes("Erling Haaland"), "fuzzy haland");
  ok(top("a").length === 0, "one letter gives nothing");
  ok(W.search(index, "an", 6).length <= 6, "cap list");
  ok(W.search(index, "zzzzqq").length === 0, "no match gives nothing");
  ok(W.sameName("Mesut Özil", "mesut ozil") && !W.sameName("", ""), "sameName");
  const seenKeys = new Set<string>();
  for (const e of index.entries) { ok(!seenKeys.has(e.key), "index deduped"); seenKeys.add(e.key); if (seenKeys.size > 300) break; }

  // ---------------------------------------------------------------- fame
  const easy = W.candidatesOf({ leagues: ["PL", "ES", "DE", "IT", "FR"], eras: W.ALL_ERAS, difficulty: "easy" });
  const med = W.candidatesOf({ leagues: ["PL", "ES", "DE", "IT", "FR"], eras: W.ALL_ERAS, difficulty: "medium" });
  const hard = W.candidatesOf({ leagues: ["PL", "ES", "DE", "IT", "FR"], eras: W.ALL_ERAS, difficulty: "hard" });
  ok(easy.length < med.length && med.length < hard.length, `pool sizes ${easy.length}/${med.length}/${hard.length}`);
  const avg = (l: PlayerRec[]) => l.reduce((a, p) => a + W.fameOf(p), 0) / l.length;
  ok(avg(easy) > avg(med) && avg(med) > avg(hard), "fame orders difficulty");
  console.log(`Pools (core, all eras): easy ${easy.length}, medium ${med.length}, hard ${hard.length}`);
  console.log("Easy sample:", easy.slice(0, 400).sort((a, b) => W.fameOf(b) - W.fameOf(a)).slice(0, 12).map((p) => p.n).join(", "));

  // ---------------------------------------------------------------- sparse players
  let sparse = 0, nullLadder = 0, nullCareer = 0;
  for (const p of allPlayers()) {
    if (Object.keys(p.s).length > 1 && p.i.charCodeAt(0) % 5) continue;
    sparse++;
    let r: W.Round | null = null;
    try { r = W.buildRound(p, "ladder", 7); } catch (e) { ok(false, `crash ladder ${p.i}: ${e}`); }
    if (!r) nullLadder++; else { ok(r.clues.length >= 3, "sparse ladder has 3+ clues"); }
    let c: W.Round | null = null;
    try { c = W.buildRound(p, "career", 7); } catch (e) { ok(false, `crash career ${p.i}: ${e}`); }
    if (!c) nullCareer++;
    ok(true, "sparse no crash");
  }
  // raw clue counts for every pool player, no selection bias
  const raw = new Map<number, number>(); let rawN = 0, rawShort = 0;
  for (const p of poolAll) { const r = W.buildRound(p, "ladder", 11); if (!r) continue; rawN++; raw.set(r.clues.length, (raw.get(r.clues.length) ?? 0) + 1); if (r.clues.length < 5) rawShort++; }
  console.log("Raw ladder clue counts for the whole core pool:", [...raw].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join(" "), `| under 5 clues: ${rawShort}/${rawN} (${((rawShort / rawN) * 100).toFixed(2)}%)`);
  console.log(`Sparse-ish sample ${sparse}: ladder null ${nullLadder}, career null ${nullCareer}`);
  // a hand-made player with one row, no value and a nameless record
  const bare: PlayerRec = { i: "x1", n: "Test Bare", c: "", d: "2000-01-01", p: "M", lv: 2020, v: {}, s: { "2020": ["M", "Nowhere FC", 1, 0, 0, 0, 0, 0, null, null, "PL"] } };
  const br = W.buildRound(bare, "ladder", 1);
  ok(!!br && br.clues.length >= 3, "bare player still gets clues");
  ok(W.buildRound({ ...bare, n: "" }, "ladder", 1) === null, "nameless player rejected");
  ok(W.buildRound({ ...bare, s: {} }, "ladder", 1) === null, "rowless player rejected");

  // ---------------------------------------------------------------- core pools, every difficulty, eras, leagues
  const core: League[] = ["PL", "ES", "DE", "IT", "FR"];
  const settings: [string, W.PoolCfg][] = [];
  for (const d of ["easy", "medium", "hard"] as W.Difficulty[]) {
    settings.push([`core-all-${d}`, { leagues: core, eras: W.ALL_ERAS, difficulty: d }]);
    settings.push([`core-p90-${d}`, { leagues: core, eras: ["p90"], difficulty: d }]);
    settings.push([`core-p20-${d}`, { leagues: core, eras: ["p20"], difficulty: d }]);
    settings.push([`PL-p00p10-${d}`, { leagues: ["PL"], eras: ["p00", "p10"], difficulty: d }]);
    settings.push([`DE-all-${d}`, { leagues: ["DE"], eras: W.ALL_ERAS, difficulty: d }]);
  }
  for (const [label, cfg] of settings) {
    const a = runConfig(label, cfg, "ladder", 20);
    const b = runConfig(label, cfg, "career", 10);
    ok(a + b >= 150, `${label} generated ${a + b} rounds`);
  }

  // ---------------------------------------------------------------- profiles: stub and fake data
  try { await loadProfiles(); ok(profilesReady(), "profiles stub loads"); } catch { ok(false, "profiles load"); }
  const sample = easy.slice(0, 120);
  let profileClues = 0;
  for (const p of sample) {
    const prof = { h: 183, foot: "L" as const, bc: "Wales", bp: "Cardiff", caps: 40, ig: 7, career: ["Youthville", "Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta"], shirt: 9 };
    const r = W.buildRound(p, "ladder", 3, { profile: prof });
    ok(!!r, "profile ladder builds");
    if (!r) continue;
    profileClues += r.clues.filter((c) => c.kind === "build" || c.kind === "origin" || c.kind === "caps").length;
    const plain = W.buildRound(p, "ladder", 3, { profiles: false });
    ok(!!plain && plain.id === r.id, "profile does not change player");
    const c = W.buildRound(p, "career", 3, { profile: prof });
    if (c) {
      const paths = c.clues.filter((x) => x.kind === "path");
      ok(paths[paths.length - 1]!.stints!.length >= 8, "profile career longer path used");
    }
  }
  ok(profileClues > 0, "profile fields produce clues");
  // adversarial: birthplace equals a name token
  const kane = allPlayers().find((p) => /^Harry Kane$/.test(p.n)) ?? easy[0]!;
  const tok = W.norm(kane.n).split(" ").pop()!;
  const adv = W.buildRound(kane, "ladder", 5, { profile: { bp: tok.charAt(0).toUpperCase() + tok.slice(1), bc: "England", career: [tok, "x", "y", "z", "q", "w"] } });
  ok(!!adv && adv.clues.every((c) => c.kind === "initials" || !W.leaks(kane.n, c.text + " " + (c.stints ?? []).map((s) => s.club).join(" "))), "adversarial birthplace not leaked");

  // ---------------------------------------------------------------- round state machine
  const demo = W.buildGame({ kind: "ladder", cfg: { leagues: core, eras: W.ALL_ERAS, difficulty: "medium" }, seed: 99, rounds: 40 });
  for (const r of demo) {
    let rs = W.startRound(r);
    ok(rs.shown === 1 && !rs.done, "start state");
    const total = r.clues.length;
    let last = W.pointsFor(1) + 1;
    for (let i = 1; i < total; i++) {
      const before = rs.shown;
      const g = W.guessName(rs, `Wrong Name ${i}`);
      rs = g.rs;
      ok(g.result === "wrong" && rs.shown === before + 1 && !rs.done, "wrong guess unlocks a clue");
      ok(W.pointsFor(rs.shown) < last, "points fall as clues unlock");
      last = W.pointsFor(rs.shown);
    }
    ok(W.guessName(rs, "Wrong Name 1").result === "repeat", "repeat guess free");
    const g1 = W.guessName(rs, "Another Wrong");
    ok(g1.rs.done && !g1.rs.won && g1.rs.points === 0, "wrong on last clue ends round");
    const g2 = W.guessName(rs, r.name);
    ok(g2.result === "correct" && g2.rs.points === W.pointsFor(total) && g2.rs.points >= 1, "correct on last clue scores at least 1");
    ok(W.guessName(g2.rs, r.name).result === "closed", "closed after done");
    ok(W.revealNext(W.startRound(r)).shown === 2, "reveal next");
    ok(W.giveUp(W.startRound(r)).done, "give up");
    ok(W.guessName(W.startRound(r), r.name).rs.points === 10, "first clue is 10 points");
    ok(W.guessName(W.startRound(r), "  ").result === "empty", "empty guess ignored");
  }

  // ---------------------------------------------------------------- two players
  for (let g = 0; g < 30; g++) {
    const rounds = W.buildGame({ kind: "ladder", cfg: { leagues: core, eras: W.ALL_ERAS, difficulty: "medium" }, seed: 500 + g, rounds: 3 });
    let t = W.twoStart(rounds);
    let guard = 0;
    while (!t.finished && guard++ < 400) {
      const roll = (g * 7 + guard) % 5;
      if (t.rs.done) { t = W.twoNext(t); continue; }
      if (roll === 0) { const turn = t.turn; const r = W.twoGuess(t, t.rs.round.name); t = r.t; ok(r.result === "correct" && t.scores[turn] > 0 && t.turn === turn, "two correct scores for the guesser"); }
      else if (roll === 1) { const turn = t.turn; t = W.twoPass(t); ok(t.turn !== turn || t.rs.done, "pass flips turn"); }
      else { const turn = t.turn; const r = W.twoGuess(t, `Nobody ${guard}`); t = r.t; ok(r.result === "wrong" && t.turn !== turn, "wrong flips turn"); }
    }
    ok(t.finished && t.log.length === 3, `two game finished (${t.log.length})`);
    ok(t.scores[0] + t.scores[1] === t.log.reduce((a, l) => a + l.points, 0), "two scores add up");
    ok(W.shareTwo(t).includes("Player 1"), "two share text");
  }
  // last clue: both players get a shot
  {
    const rounds = W.buildGame({ kind: "ladder", cfg: { leagues: core, eras: W.ALL_ERAS, difficulty: "medium" }, seed: 5, rounds: 3 });
    let t = W.twoStart(rounds);
    const total = t.rs.round.clues.length;
    for (let i = 1; i < total; i++) t = W.twoGuess(t, `x${i}`).t;
    ok(!t.rs.done && t.rs.shown === total, "at last clue still open");
    t = W.twoGuess(t, "y1").t;
    ok(!t.rs.done, "second player still has a last guess");
    t = W.twoGuess(t, "y2").t;
    ok(t.rs.done && !t.rs.won, "round ends after both miss the last clue");
  }

  // ---------------------------------------------------------------- daily
  const dates: string[] = [];
  for (let d = 0; d < 366; d++) dates.push(new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10));
  const picked = new Map<string, number>();
  for (const date of dates) {
    const a = W.dailyRound(date), b = W.dailyRound(date), c = W.dailyRound(date, false);
    ok(JSON.stringify(a) === JSON.stringify(b), `daily deterministic ${date}`);
    ok(a.id === c.id, `daily player independent of profiles ${date}`);
    ok(a.clues.length >= 5, `daily has 5+ clues ${date}`);
    if (date < "2026-04-01") checkTruth(a, `daily ${date}`);
    picked.set(a.id, (picked.get(a.id) ?? 0) + 1);
  }
  ok(picked.size > 250, `daily variety: ${picked.size} distinct players in ${dates.length} days`);
  ok(W.dailySeed("2026-05-05") === W.dailySeed("2026-05-05") && W.dailySeed("2026-05-05") !== W.dailySeed("2026-05-06"), "daily seed");
  ok(W.shareDaily("2026-05-05", W.guessName(W.startRound(W.dailyRound("2026-05-05")), W.dailyRound("2026-05-05").name).rs).includes("solved in 1 clue"), "daily share");
  // daily bookkeeping
  let ds = W.addDaily({ days: {}, streak: 0, best: 0, last: "" }, { date: "2026-05-05", won: true, shown: 2, points: 9, name: "x" });
  ds = W.addDaily(ds, { date: "2026-05-06", won: true, shown: 2, points: 9, name: "x" });
  ok(ds.streak === 2 && ds.best === 2, "daily streak");
  ds = W.addDaily(ds, { date: "2026-05-06", won: false, shown: 9, points: 0, name: "x" });
  ok(ds.streak === 2, "daily one attempt per date");
  ds = W.addDaily(ds, { date: "2026-05-08", won: true, shown: 2, points: 9, name: "x" });
  ok(ds.streak === 1 && ds.best === 2, "daily streak resets after a gap");
  let st = W.addRound(W.loadStats(), true, 1);
  for (let i = 0; i < 4; i++) st = W.addRound(st, true, 3);
  ok(st.streak === 5 && st.bestStreak === 5 && st.firstClue === 1, "stats streak");
  ok(W.roundAchievements({ won: true, shown: 1, streak: 5, difficulty: "hard", daily: true }).length === 5, "achievement ids");
  st = W.addRound(st, false, 4);
  ok(st.streak === 0 && st.bestStreak === 5, "stats streak resets");
  ok(W.addGame(st, "ladder", 33).best.ladder === 33 && W.addGame(W.addGame(st, "ladder", 33), "ladder", 12).best.ladder === 33, "best score kept");

  // ---------------------------------------------------------------- extra leagues
  ok(!extraReady(), "extras not loaded yet");
  await loadExtraLeagues();
  ok(extraReady(), "extras loaded");
  const extras: League[] = ["CH", "NL", "SC", "PT", "TR", "BE"];
  for (const lg of extras) {
    const cfg: W.PoolCfg = { leagues: [lg], eras: W.ALL_ERAS, difficulty: "medium" };
    ok(W.poolOf(cfg).length > 100, `${lg} pool has players (${W.poolOf(cfg).length})`);
    runConfig(`extra-${lg}-ladder`, cfg, "ladder", 20);
    runConfig(`extra-${lg}-career`, { ...cfg, difficulty: "hard" }, "career", 5);
  }
  const wide: W.PoolCfg = { leagues: [...core, ...extras], eras: W.ALL_ERAS, difficulty: "easy" };
  runConfig("wide-easy", wide, "ladder", 20);
  runConfig("wide-hard", { ...wide, difficulty: "hard" }, "ladder", 20);
  const wideIndex = W.buildIndex(W.poolOf(wide));
  ok(wideIndex.entries.length > index.entries.length, "wide index is bigger");
  // daily must not change once extras are loaded
  ok(W.dailyRound("2026-03-03").id === W.dailyRound("2026-03-03", false).id, "daily stable with extras loaded");
  const daily1 = W.dailyRound("2026-06-06");
  ok(allPlayers().some((p) => p.i === daily1.id), "daily player in pool");

  // ---------------------------------------------------------------- report
  console.log("\nClue count distribution (ladder rounds, all settings):");
  for (const k of [...dist.keys()].sort((a, b) => a - b)) console.log(`  ${k} clues: ${dist.get(k)}  (${((dist.get(k)! / totalRounds) * 100).toFixed(1)}%)`);
  console.log(`Rounds with fewer than 5 clues: ${shortRounds} of ${totalRounds} (${((shortRounds / totalRounds) * 100).toFixed(2)}%)`);
  console.log(`\nTESTS: ${tests}  FAILED: ${fails}`);
  if (failMsgs.length) console.log(failMsgs.join("\n"));
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
