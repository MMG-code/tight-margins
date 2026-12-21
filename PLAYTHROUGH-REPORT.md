# Playthrough audit — 2026-12-21

Requested by Mason: 300–400 random teams across all leagues,
different manager styles, every button/scenario, track named
players, deliberately ruin a would-be great, play the duel modes a
couple of hundred times, report + suggest improvements.

## Manager mode: 360 careers × 2 seasons (scripts/playthrough_rig.ts)

Random club/league (all ten divisions in rotation), start season
2000–2020, six styles rotating: spender, wheeler-dealer, youth
developer, high-presser (attacking/high/intense), pragmatist
(defensive/low/light), chaos. Every action path exercised:
480 bids, 216 counter-offers (150 accepted), 240 free-agent offers,
466 renewals, 480 transfer-listings, 944 offer answers, 765 loans
out, 139 recalls, 720 youth picks, 1,440 swaps, 699 auto-picks,
4,619 live matches with substitutions, 2,275 touchline tactic
changes, 12 sackings → job offers taken, 22 post-relegation job
takes, serialize round-trips.

**Structural result: zero issues.** Tables complete every season,
English pyramid always 20/24/24/24, XI always 11 unique, ratings/
fitness in bounds, no soft-locks, no negative end balances.

Style outcomes (avg finish / balance start→end / GF–GA per game):
- Spender 11.5, £16.0m→£28.7m, 1.51–1.61
- Wheeler 13.2, £9.0m→£58.8m, 1.36–1.73
- Youth 13.1, £16.2m→£58.4m, 1.43–1.81 (most sackings: 5)
- Presser 13.8, £8.7m→£39.4m, 1.30–1.86 (worst — see fixes)
- Pragmatist 9.6, £14.8m→£58.4m, 1.70–1.49 (best — see fixes)
- Chaos 9.7, £9.7m→£57.8m, 1.68–1.57
User club changed division after season one in 34/360 careers.
End balance median £38.2m (p10 £13.3m, p90 £101.3m).

### Tracked players across careers
- Cristiano Ronaldo: 309 careers, avg rating 82.0 (p10 76, p90 87),
  £62.6m; Real Madrid ×107, Man Utd ×94, market ×55.
- Lionel Messi: 318 careers, 81.0 (62–88), £91.9m; Barcelona ×233.
- Wayne Rooney: 310 careers, 77.5 (66–84), £32.1m; Man Utd ×145,
  Everton ×60.
- Steven Gerrard: 232 careers, 76.0 (67–81), £14.5m; Liverpool ×128.
- Kylian Mbappé: 128 careers, 71.4 (48–89), £167.7m; PSG ×60,
  Monaco ×48. Widest divergence — his career really does depend on
  where he lands.

### Ruin-a-great experiment
Steven Gerrard, Liverpool 2000, three seasons, 24 runs each.
Nurture (starts every week): rating 77.8, value £15.3m, 79 apps,
morale 98. Ruin (frozen out in the reserves, intense training):
rating 72.5, value £5.3m, 22 apps, morale 90. **Yes — you can ruin
a great player: −5.3 rating, two-thirds of his value gone.**

### Fixes applied from findings (verified on a 120-career re-run)
1. **Tactics only affected live matches.** Quick-sim ignored
   mentality/pressing, so the presser style paid the energy/injury
   cost with no attacking benefit and the pragmatist got free
   recovery. Both now shape quick-sim xG and leg drain.
   Re-run: presser GF 1.30→1.41, GA 1.86→1.71; pragmatist no longer
   dominant (finish 9.6→12.6 in the smaller sample).
2. **Money ballooned** (+£40–50m/two seasons). Weekly income and
   prize money trimmed; median end balance £38.2m→£25.3m.
3. **Values uncapped** (Mbappé £167.7m avg at rating 71). Soft cap
   added; re-run £121.1m.
4. **Frozen-out players stayed happy** (ruin morale 90). Non-playing
   good players now lose morale and can demand a move; ruin morale
   90→78 on re-run, nurture-vs-ruin gap holds (77.6/£13.7m vs
   73.1/£5.8m).

## Duel modes: 800 games (200 per configuration)

Classic 7 / Classic 11 / One-a-Season 7 / One-a-Season 11, four
strategies (CPU, random, cheap-young, genius-identifies-cards).
Zero soft-locks, zero negative-cash games in all configs.
CPU win rates 40.4 / 32.3 / 31.3 / 33.3. Cheap-young matches or
beats the CPU in every config (40 / 49 / 50 / 53) — still the
strongest simple strategy. Genius wins 97–100% (exploit ceiling,
by design). Manager P/L negative for every non-genius strategy
(−£2.2m to −£8.0m): manager wages are a tax unless you know who
you're buying.

## Suggestions
1. Cup competitions (fixture congestion → rotation matters).
2. Wage-bill/FFP pressure so trimmed money still bites late-game.
3. Firmer boards: 12 sackings in 360 careers is very forgiving.
4. Scouting reports on transfer targets (less ratings-list shopping).
5. Season awards / player of the match for form with a face.
6. Duel balance: cheap-young tax or CPU horizon improvement;
   manager wage repricing for non-sealed modes.
