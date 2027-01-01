import { useEffect, useState } from "react";
import { TROPHY_BONUS, TROPHY_LABEL } from "./data/managers";
import { LEAGUE_NAME, seasonLabel } from "./lib";
import { getSaveHealth, importSaves, parseSaveBackup, probeStorage, subscribeSaveHealth, type SaveHealth } from "./api";
import { downloadSaveBackup } from "./SaveHealth";

type Meta = typeof import("./game").DATA.meta;

const RIG_ROWS = [
  { mode: "Classic · 7-a-side", cpu: "37.3", cheap: "43.3", genius: "100", margin: "£66.5m", locks: 0 },
  { mode: "Classic · 11-a-side", cpu: "41.3", cheap: "41.3", genius: "100", margin: "£101.5m", locks: 0 },
  { mode: "One a season · 7-a-side", cpu: "31.3", cheap: "50.7", genius: "95.3", margin: "£34.1m", locks: 0 },
  { mode: "One a season · 11-a-side", cpu: "34.0", cheap: "43.3", genius: "99.3", margin: "£56.4m", locks: 0 },
];

export function Rules({ onBack }: { onBack: () => void }) {
  return (
    <div className="pt-6">
      <button type="button" onClick={onBack} className="btn-hard btn-ghost px-3 py-1.5">
        ← Back
      </button>
      <h2 className="headline mt-4 text-5xl font-bold">How to play</h2>
      <div className="mt-3 max-w-2xl space-y-4 text-base leading-relaxed">
        <p>
          Adapted from GOAL's Front Three game ("We Invested £200M In Footballers Using
          ONLY Their Stats"), rebuilt for two players with sixteen league
          packs, from {seasonLabel(1992)} to {seasonLabel(2025)}. They are the Premier League, La Liga, Bundesliga,
          Serie A, Ligue 1, Championship, League One, League Two, Eredivisie, Scottish
          Premiership, Liga Portugal, Süper Lig, Belgian Pro League, Greek Super League,
          Polish Ekstraklasa and Major League Soccer. There's a Leeds United team pack too.
          Some leagues start later than 1992. Pick your leagues, team pack and era packs
          (1990–95, 1995–99, 2000–10, 2010–20, 2020–26) in the Leagues and eras step when
          you set up a duel. A game draws a seven-season span from what's switched on, and a
          mixed pool can deal you a sealed card from any league left on.
        </p>
        <h3 className="headline text-3xl font-bold">Team size</h3>
        <p>
          <strong>Seven-a-side</strong> is the original: goalkeeper, two defenders, two
          midfielders, two forwards. <strong>Eleven-a-side</strong> is a full 4-4-2:
          goalkeeper, four defenders, four midfielders, two forwards.
          Budgets scale up for the bigger team.
        </p>
        <h3 className="headline text-3xl font-bold">Classic: whole team up front</h3>
        <p>
          Take turns (snake order) drafting the whole team, then a manager. Each pick offers{" "}
          <strong>five sealed cards</strong>: his market value that season plus six
          metrics drawn from a pool of 16–25 data points for his position — goals,
          assists, xG, per-90 rates, shot conversion, clean-sheet rate, tackles and
          interceptions, value trend, career mileage and more. Every card draws a
          different subset, so each player is judged on different metrics.
          The name is revealed once you've paid. A <strong>transfer window</strong>{" "}
          opens at the start of every season after the first: sell up to two players
          (three in eleven-a-side) at that season's value less a 5% agent fee, hold
          the rest, sack the manager if you fancy, then draft sealed replacements.
          The fee and the cap are there so investing beats churning.
        </p>
        <h3 className="headline text-3xl font-bold">One a season</h3>
        <p>
          Manager first, then <strong>one position per season</strong> for seven seasons
          (two a season early on in eleven-a-side, so the XI completes in time), at that
          season's prices. Nobody's name — player or manager — is revealed until
          full time; you only see values move — manager cards show wage and trophy
          bands, player clues show age bands and never the club. Every season a{" "}
          <strong>swap window</strong> opens: swap one player (two in eleven-a-side),
          but only for a leftover sealed card from the original page you bought him
          from, priced today less the 5% fee on your sale. No fresh page of players,
          and the man you swap out sits off his page for a season. You can also sack
          the sealed manager in the window, and both sides bank a small inflation
          grant each season as prices heat up.
        </p>
        <h3 className="headline text-3xl font-bold">The extra clue</h3>
        <p>
          Once per pick turn — and once per swap turn, on a leftover — you can pay for
          one extra clue on one card, choosing the category: a{" "}
          <strong>performance</strong> stat or an <strong>identity</strong> clue. The
          price scales with the game: 1% of your starting budget, minimum £250k, so it
          bites the same in 1992 money as in 2025 money. It's gone whether you sign
          him or not. The CPU will occasionally buy one too.
        </p>
        <h3 className="headline text-3xl font-bold">The manager</h3>
        <p>
          In Classic, manager cards show club, major trophies won before the span, and
          yearly wages; in One a season they show only league, trophy band and wage band.
          Wages come out of your cash every season. When your manager wins a trophy in
          real life <strong>while he's your manager, inside the span</strong>, you bank
          a fixed bonus — a set slice of your starting budget:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          {(Object.keys(TROPHY_LABEL) as (keyof typeof TROPHY_LABEL)[]).map((t) => (
            <li key={t}>
              {TROPHY_LABEL[t]}
              {t === "FA" ? " / Copa del Rey / DFB-Pokal / Coppa Italia / Coupe de France" : ""}
              {t === "L" ? " / Scudetto / Bundesliga & Ligue 1 titles" : ""}:{" "}
              <strong>{Math.round(TROPHY_BONUS[t] * 100)}% of your starting budget</strong>
            </li>
          ))}
        </ul>
        <p>
          A serial winner costs a fortune in wages but pays it back in bonuses; a cheap
          punt costs almost nothing and probably wins nothing. Wages price reputation
          across the five biggest leagues and the size of his club, so a European winner is never
          a bargain-bin punt. You can sack your manager in any window — Classic or
          One a season — for one year's wages in compensation.
        </p>
        <h3 className="headline text-3xl font-bold">Winning</h3>
        <p>
          After season seven, your score is <strong>cash left + your team's value at the
          end</strong>. Highest total wins, and in One a season that's when the seals
          come off and you find out who you actually bought. Player trading profit/loss
          and manager profit/loss (bonuses minus wages) are broken out at full time.
        </p>
        <h3 className="headline text-3xl font-bold">Draft Cup</h3>
        <p>
          Draft an XI from packs, then play a knockout cup. Pick the eras you draft from,
          the era the AI clubs draft from, the leagues, a difficulty from Sunday League
          to Legend, 8 or 16 teams, and a formation. Each slot deals five cards, or six
          if you pick three or more eras, with two rerolls (three with the era bonus).
          Cards show the player, club, season and rating. Chemistry rises when teammates
          share a club, nation or era. Before each tie you pick one boost. Extra time
          and penalties settle a draw. A Daily Cup uses the same packs for everyone.
          Two players can draft on one phone, or you can share a cup by link.
        </p>
        <h3 className="headline text-3xl font-bold">Who Am I?</h3>
        <p>
          Name the mystery player from the clues. The clue ladder is five rounds: the
          first clue is worth 10 points, and each extra clue drops the score by 1, down
          to 1. Career Path shows clubs in order instead. Daily Guess Who is one player
          for everyone, one attempt. Two players pass the phone; the first right answer
          wins the round. Easy is famous names, Medium is well known players, Hard is
          anyone in the leagues and eras you leave on.
        </p>
        <h3 className="headline text-3xl font-bold">The Long Haul</h3>
        <p>
          Take over a club in England from the Premier League to League Two, or in
          La Liga, the Bundesliga, Serie A, Ligue 1, the Eredivisie or the Scottish
          Premiership, from 2000/01 onwards, for up to 25 seasons. Pick the XI, train,
          bid for players (answers take a week), and choose a youth prospect. Watch
          matches live, change tactics and make substitutions. England's four divisions
          are linked by promotion, play-offs and relegation. Domestic cups run beside
          the league. The board can sack you if results collapse.
        </p>
        <h3 className="headline text-3xl font-bold">Honest small print</h3>
        <ul className="list-disc space-y-1 pl-6">
          <li>Budgets scale with the era, so 1992/93 money and 2019/20 money both bite. The video's £200m from 2016 is roughly our Splash tier.</li>
          <li>Values from Oct 2004 are real Transfermarkt market values at 1 September, converted at €1 = £0.85. Before that, no market-value history exists anywhere, so prices marked <strong>est.</strong> are modelled guesstimates. The model was fitted on real Transfermarkt values for 2004 to 2007 and checked on held-out seasons. It is weakest for the 1990s, where there is no real market data to test against. Rough by design — it's a game.</li>
          <li>Europe clues (Champions League, Europa League, UEFA Cup, Conference League apps, goals and assists) appear only for players who have them.</li>
          <li>xG and xA clues exist from 2014/15 in the Premier League, La Liga, Bundesliga, Serie A and Ligue 1 (Understat); shots, saves, tackles and big chances from 2006/07 in the Premier League pack. Earlier cards lean on goals, assists, clean sheets and appearances.</li>
          <li>Coverage outside England is thin in the early 90s — a few dozen recorded players per league in 1992/93 — so single-league Bundesliga, Serie A, Ligue 1 or La Liga spans start a little later than Premier League ones. Mixing leagues fills the gaps.</li>
          <li>Once a player's real valuations stop (retirement), his game value decays rather than freezing.</li>
          <li>Manager wages are priced off trophies won before the span in the Premier League, La Liga, Bundesliga, Serie A and Ligue 1, plus club size; the bonus table above is our transparent model, since the video's exact figures weren't accessible.</li>
          <li>Cash never drops below zero: if wages or compensation would overdraw you, the club covers the shortfall. Every deal also guarantees at least one affordable card.</li>
          <li>Balance is tuned with a headless test rig that plays hundreds of full games per mode with four strategies — see the Data Lab for the latest run.</li>
        </ul>
      </div>
    </div>
  );
}

export function DataLab({ onBack, onCredits }: { onBack: () => void; onCredits?: () => void }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => {
    import("./game").then((m) => setMeta(m.DATA.meta));
  }, []);
  const downloadScript = async () => {
    const mod = await import("../../scripts/build_dataset.py?raw").catch(() => null);
    const text =
      (mod as { default?: string } | null)?.default ??
      "# The dataset script lives in scripts/build_dataset.py in the project.\n";
    const url = URL.createObjectURL(new Blob([text], { type: "text/x-python" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "build_dataset.py";
    a.click();
    URL.revokeObjectURL(url);
  };
  if (!meta) return <div className="pt-6"><p className="font-bold">Opening the Data Lab…</p></div>;
  const labLeagues = (meta.leagues?.length ? meta.leagues : Object.keys(meta.poolRowsByLeague)).filter((lg) => meta.poolRowsByLeague[lg] != null);
  return (
    <div className="pt-6">
      <button type="button" onClick={onBack} className="btn-hard btn-ghost px-3 py-1.5">
        ← Back
      </button>
      <h2 className="headline mt-4 text-5xl font-bold">Data Lab</h2>
      <p className="mt-2 max-w-2xl text-sm font-semibold text-[var(--dim)]">
        Credits, sources, and season coverage for the player dataset.
      </p>
      {onCredits && (
        <p className="mt-2">
          <button type="button" className="hb-credits-link" onClick={onCredits}>Photo credits</button>
          <span className="block text-sm text-[var(--dim)]">Player face photos, authors and licences.</span>
        </p>
      )}
      <p className="mt-2 max-w-2xl">
        The game runs on <strong>{meta.playerCount.toLocaleString("en-GB")} real
        players</strong> and <strong>{meta.poolRows.toLocaleString("en-GB")}{" "}
        player-seasons</strong> across {labLeagues.length} leagues —{" "}
        {labLeagues
          .map((lg) => `${LEAGUE_NAME[lg]} ${meta.poolRowsByLeague[lg]!.toLocaleString("en-GB")}`)
          .join(" · ")}{" "}
        — {seasonLabel(1992)}–{seasonLabel(2025)}, built {meta.generated} by a Python
        script you can download and re-run to extend the game.
      </p>
      <button
        type="button"
        onClick={downloadScript}
        className="btn-hard btn-sign mt-3 px-5 py-2.5"
      >
        Download build_dataset.py
      </button>

      <h3 className="headline mt-6 text-3xl font-bold">Sources</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          <strong>Official Premier League API</strong> (footballapi.pulselive.com) —
          ranked player stats per season back to 1992/93: appearances, goals, assists,
          clean sheets, yellow/red cards, team wins, position, nationality, date of
          birth, squad lists for club — plus Opta-era extras from 2006/07 (shots,
          saves, tackles, interceptions, big chances created, goals conceded).
        </li>
        <li>
          <strong>salimt/football-datasets</strong> (Transfermarkt scrape) — 92k player
          profiles including retired stars, market-value history, and per-season
          competition performances. The performances table is what makes the{" "}
          <strong>La Liga, Bundesliga, Serie A and Ligue 1 packs</strong> playable:
          appearances, goals, assists, cards, minutes, clean sheets and penalty goals
          per season, back into the 1990s.
        </li>
        <li>
          <strong>dcaribou/transfermarkt-datasets</strong> (CC0) — historical market
          values, profiles, and minutes/club from appearances (2012/13 onwards, the
          five biggest leagues; also the 2025/26 pool outside England).
        </li>
        <li>
          <strong>Understat</strong> (via the rubedawg GitHub mirror) — xG, xA, shots
          and key passes per player-season from 2014/15, for the five biggest leagues. xG simply
          doesn't exist before then.
        </li>
        <li>
          <strong>Manager trophies</strong> — curated from published champions and cup
          winners lists for the five biggest leagues (FA Cup and EFL Cup, Copa del Rey,
          DFB-Pokal, Coppa Italia, Coupe de France), plus European trophies won by
          clubs from those leagues.
        </li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">Prices: real and estimated</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>
          <strong>Oct 2004 onwards:</strong> real Transfermarkt market values, last
          valuation on or before 1 September, converted at €1 = £0.85. Values are
          tracked every year to 2026 even after a player leaves the five biggest leagues, so
          signings can always be sold or revalued.
        </li>
        <li>
          <strong>Before Oct 2004:</strong> no market-value history exists in any
          source — Transfermarkt introduced values then. Prices marked{" "}
          <strong>est.</strong> are modelled: the player's performance percentile
          within his position, league and season, an age curve, and an era scale
          anchored to the real 2004 distribution and deflated backwards in line with
          1990s transfer fees (Shearer £3.6m record in 1992, £15m in 1996, Figo £37m
          in 2000). Where a first real value arrives within a few years, the estimate
          is part-anchored to it. Rough guesstimates, labelled as such.
        </li>
        <li>A player-season enters the draft pool at {meta.minApps}+ appearances. Each deal of five is stratified across price bands — there's always a punt and always a premium option.</li>
        <li>Each card draws six metrics from a 16–25 point pool for the position (raw stats plus derived rates: per-90s, conversion, clean-sheet %, value trend, career apps). A metric only appears when that player has the data, so xG never shows as a blank — and no two cards are judged on quite the same numbers.</li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">Known gaps</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li><strong>1990–92:</strong> the Premier League starts in 1992/93 and player records elsewhere before then are a handful of names, so the 1990–95 pack's data begins in 1992/93.</li>
        <li><strong>Early-90s coverage outside England</strong> is thin — a few dozen players per league in the 1992/93 pool — so single-league Bundesliga, Serie A, Ligue 1 or La Liga spans need a few seasons of runway; mixing leagues fills the gaps.</li>
        <li><strong>xG</strong> starts 2014/15; <strong>minutes</strong> are patchy before 2012/13; team wins are only recorded in the Premier League pack, so that clue only appears on English cards.</li>
        <li>Some players never join cleanly across sources; where possible they're kept with modelled values rather than dropped.</li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">The test rig</h3>
      <p className="mt-2 max-w-2xl">
        Balance is tuned headlessly: <strong>scripts/test_rig.ts</strong> plays full
        games through the same pure engine the app uses, 300 games per mode
        (Classic and One a season, seven- and eleven-a-side), split across single-league
        pools for the five core leagues and mixed pools, era packs and budget tiers. Four strategies
        rotate through the fixtures: the shipped CPU, a random picker, a cheap-young
        value hunter, and a "genius" who can identify every card and see future
        values — the exploit ceiling. Latest run, 21 Dec 2026, after the balance
        pass on current main (1,200 games, zero soft-locks, zero negative-cash games):
      </p>
      <div className="panel mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--border)]">
              <th className="px-3 py-2">Mode (300 games)</th>
              <th className="px-3 py-2">CPU win %</th>
              <th className="px-3 py-2">Cheap-young win %</th>
              <th className="px-3 py-2">Genius win %</th>
              <th className="px-3 py-2">Avg margin</th>
              <th className="px-3 py-2">Soft-locks</th>
            </tr>
          </thead>
          <tbody>
            {RIG_ROWS.map((row) => (
              <tr key={row.mode} className="border-b border-[var(--rule)] last:border-0">
                <td className="px-3 py-1.5 font-bold">{row.mode}</td>
                <td className="px-3 py-1.5">{row.cpu}%</td>
                <td className="px-3 py-1.5">{row.cheap}%</td>
                <td className="px-3 py-1.5">{row.genius}%</td>
                <td className="px-3 py-1.5">{row.margin}</td>
                <td className="px-3 py-1.5">{row.locks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 max-w-2xl text-sm text-[var(--dim)]">
        The genius still wins almost everything — he is literally reading the future —
        but the fee and caps keep his sales inside the window limits. The CPU beats
        random comfortably. In Classic, cheap-and-young is competitive rather than
        runaway. In One a season the sealed cards still reward a cheap young buy,
        though the CPU now looks at visible age bands and prices runway more carefully.
        Manager wages were eased and trophy bonuses lifted so a punt that actually
        wins something can pay for itself; the genius still profits most.
      </p>

      <h3 className="headline mt-6 text-3xl font-bold">Built like an app</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li><strong>Pure engine:</strong> all rules live in one dependency-free module (game.ts) — the same code the test rig drives headlessly, ready to wrap in a native shell.</li>
        <li><strong>Offline-first data:</strong> the core 1992–2026 dataset ships in the bundle, with the extra league packs loaded on demand; no server is needed mid-game.</li>
        <li><strong>Saves & history:</strong> every game autosaves, resumes where you left it, and feeds the head-to-head record.</li>
        <li><strong>Mobile-first:</strong> touch-sized targets, pass-and-play privacy handoff, reduced-motion support, floodlight broadcast edition.</li>
      </ul>

      <h3 className="headline mt-6 text-3xl font-bold">The Long Haul — manager mode</h3>
      <div className="mt-2 max-w-2xl space-y-3">
        <p>
          Built and playable from the home screen: take over a club in the Premier
          League, Championship, League One or League Two, or in La Liga, the
          Bundesliga, Serie A, Ligue 1, the Eredivisie or the Scottish Premiership,
          in any season from 2000/01 to 2024/25, and manage up to 25 seasons.
          All ten leagues simulate with tables, promotion and relegation in
          England, and AI clubs trading across all of them. Real players enter the game at the club they really joined,
          in the year they really joined it — Ben White at Brighton, Raphinha at
          Leeds — and retire when their recorded careers end. From the moment you
          take over, careers diverge: minutes, team quality, injuries and form move
          ratings and transfer values, so a would-be world-beater rotting in a poor
          side may never become one.
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li><strong>Squads:</strong> Premier League from the official API and performances data; Championship from the performances table (GB2), 2004/05 onwards in full. For 2000/01–2003/04 the Division One team lists come from published final tables and squads are partly reconstructed from FA Cup team records, topped up with generated squad players — labelled modelling, per the house rules of this game.</li>
          <li><strong>Ratings</strong> are a derived model, not a scouting database: market value (real from Oct 2004, modelled before) as a quality prior, adjusted for appearances and goals, with potential hinted by a player&rsquo;s real future peak. What he becomes is up to the career.</li>
          <li><strong>The world moves:</strong> other clubs buy and sell among themselves, foreign clubs poach stars and bid for yours, players refuse moves and demand exits, contracts expire, play-offs decide the third promotion spot.</li>
          <li><strong>Academy:</strong> each pre-season you pick one of three sealed prospects from scout reports; the two you pass on are scattered to other clubs and may come back to haunt you. Loans out are capped at three.</li>
          <li><strong>League One/Two, Eredivisie, Scotland:</strong> Eredivisie and Scottish squads are real from 2000/01; League One and Two records start 2004/05, so earlier seasons seed those clubs from the 2004 lists with generated squads. Foreign leagues below the top flight are not simulated — their bottom clubs rotate with next season&rsquo;s real entrants.</li>
          <li><strong>Negotiations take time:</strong> bids carry a fee, wage offer and contract length and are answered a week later; clubs counter, players refuse, transfer-listed players are cheaper to prise away, free agents sign for wages only, and renewals work the same way.</li>
          <li><strong>The English ladder, linked 100%:</strong> Premier League bottom three down; Championship top two up plus 3rd–6th play-offs, bottom three down; League One top two up plus play-offs, bottom four down; League Two top three up plus 4th–7th play-offs, bottom two out of the league. Verified in the rig over consecutive seasons at 20/24/24/24 clubs with exact movement counts.</li>
          <li><strong>Live matchday:</strong> watch your match in 15-minute phases with a minute-by-minute feed, change mentality (sit deep / balanced / all-out attack) and pressing from the touchline, and make substitutions (three before 2020, five after). Energy drains by position, age and pressing; tired players concede chances and get injured, fresh legs against jaded defenders decide late games. Fitness, form and morale bend every player's effective rating, recover between matches at different rates for starters and rested men, and weekly training intensity trades recovery against development and injury risk. Mid-match saves resume exactly where you left them.</li>
          <li><strong>Domestic cups:</strong> the FA Cup, League Cup and the six foreign cups run alongside the league. Cup weeks sit beside league fixtures, so rotation and tired legs matter. Second tiers abroad and scouting reports on transfer targets are still to come.</li>
          <li><strong>Playthrough audit (Dec 2026, re-run after the balance pass):</strong> 360 random careers across all ten leagues, two seasons each, six manager styles (spender, wheeler-dealer, youth developer, high-presser, pragmatist, chaos), exercising every action — 474 bids, 172 counter-offers, 238 free-agent offers, 469 renewals, 758 loans, 720 youth picks, 1,438 swaps, 5,018 live matches with substitutions. Zero structural issues: tables always complete, pyramid always 20/24/24/24, no soft-locks. Boards now sack more readily: 155 sackings, against 39 on the same sweep before this pass. Sensible styles still finish with money in the bank (wheeler-dealer £9.7m to £23.8m, youth £15.0m to £24.9m, pragmatist £13.9m to £19.8m); the spender style still spends it down (£17.4m to £8.7m). Tracked stars still diverge: Ronaldo averaged 81.0 across 321 careers, Messi 81.1 at Barcelona in 245 of 326, Mbappé anywhere from 48 to 89. Deliberately ruining Steven Gerrard — frozen out at Liverpool for three seasons, 24 runs — still costs him rating and value versus nurturing him (67.1 and £1.9m against 72.8 and £5.8m).</li>
          <li><strong>What the later balance pass changed:</strong> the CPU now uses visible age and age bands, and in One a season it pays more often for an identity clue. Manager wage floors came down and trophy bonuses went up, so a cheap manager who wins a cup can pay for himself. Boards react faster to a missed brief, and a relegation or a collapse can end the spell. Classic cheap-and-young is now competitive with the CPU rather than runaway; One a season still rewards buying cheap and young, because those values really do rise.</li>
          <li><strong>Already live since that first audit:</strong> domestic cups, club finances with wage budgets, overdrafts, embargoes and administration, and achievements. Remaining ideas: scouting reports so transfer targets are less of a ratings list, and player-of-the-match or season awards to give form a face.</li>
        </ul>
      </div>


      <h3 className="headline mt-6 text-3xl font-bold">Your saves</h3>
      <p className="mt-2 max-w-2xl">
        Games and careers autosave in this browser only. Export a backup before
        clearing site data or moving phones; importing adds the saves alongside
        anything already here, nothing is overwritten.
      </p>
      <SaveBackupButtons />

      <h3 className="headline mt-6 text-3xl font-bold">Pool size by season</h3>
      <div className="panel mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-[var(--border)]">
              <th className="px-3 py-2">Season</th>
              {labLeagues.map((lg) => (
                <th key={lg} className="px-3 py-2">{LEAGUE_NAME[lg]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {meta.seasons.map((season) => (
              <tr key={season} className="border-b border-[var(--rule)] last:border-0">
                <td className="px-3 py-1.5 font-bold">{seasonLabel(season)}</td>
                {labLeagues.map((lg) => (
                  <td key={lg} className="px-3 py-1.5">
                    {meta.coverage[lg]?.[String(season)]?.pool ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


function SaveBackupButtons() {
  const [msg, setMsg] = useState("");
  const [health, setHealth] = useState<SaveHealth>(getSaveHealth);
  useEffect(() => {
    const unsub = subscribeSaveHealth(setHealth);
    void probeStorage().then(setHealth);
    return unsub;
  }, []);
  const doExport = async () => {
    const counts = await downloadSaveBackup();
    setMsg(`Exported ${counts.matches} duels and ${counts.careers} careers.`);
  };
  const doImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const counts = await importSaves(parseSaveBackup(await file.text()));
      setMsg(`Imported ${counts.matches} duels and ${counts.careers} careers. They are on the hub now.` +
        (counts.skipped ? ` ${counts.skipped} unreadable save${counts.skipped === 1 ? " was" : "s were"} skipped.` : ""));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "That file is not a Tight Margins save backup.");
    }
  };
  const status = health.mode === "persistent"
    ? `Storage on this device is working${health.lastDurableWriteAt ? `; last save stored ${new Date(health.lastDurableWriteAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}.`
    : health.mode === "checking"
      ? "Checking save storage…"
      : `Warning: ${health.reason ?? "saves are not being stored on this device."}`;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" className="btn-hard btn-sign px-5 py-2.5" onClick={doExport}>
        Export save backup
      </button>
      <label className="btn-hard btn-ghost cursor-pointer px-5 py-2.5">
        Import save backup
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Import save backup file"
          onChange={(e) => void doImport(e.target.files?.[0])}
        />
      </label>
      <p role="status" className="w-full text-sm font-bold">{status}</p>
      {msg && <p role="status" className="w-full text-sm font-bold">{msg}</p>}
    </div>
  );
}

export default function Info(props: { page: "rules" | "data"; onBack: () => void; onCredits?: () => void }) {
  return props.page === "rules" ? <Rules onBack={props.onBack} /> : <DataLab onBack={props.onBack} onCredits={props.onCredits} />;
}
