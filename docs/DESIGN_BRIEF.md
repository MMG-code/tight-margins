# Design brief (condensed)

Source: Mason's handoff brief, updated after the studio-grade review. Pillars and rules only, see the original for detail.

## Pillars
1. Real football history is the content.
2. Blind judgement, then reveal.
3. Money is the score.
4. It's a game, not science. Estimates are labelled.
5. Deep but understandable. Every number explainable in one line.
6. EA FC / Sky Sports Broadcast look: cinematic artwork, foil cards, and live-studio motion.

## Visual standard — EA FC / Sky Sports Broadcast
Inspired by EA FC, Sky Sports News, and a back-page football edition.

**Non-negotiable rule from Mason:** every visual asset across Tight Margins must match this exact cinematic EA FC / Sky Sports Broadcast studio art quality — dramatic floodlit obsidian, gold, and emerald lighting. Flat cartoon clipart SVGs are not allowed for stadiums, floodlights, tickets, trophies, medals, or mode art.

- Full-bleed floodlit stadium hero using `client/public/art/hero-stadium.webp`, with a deep obsidian scrim so condensed uppercase type stays sharp.
- Mode cards use bespoke artwork in `client/public/art/`: `mode-duel.webp`, `mode-draftcup.webp`, `mode-guesswho.webp`, `mode-longhaul.webp`, `mode-achievements.webp`. Reference them as `${import.meta.env.BASE_URL}art/<name>.webp`. Frame each card with `object-cover` and a balanced gradient scrim so the photograph stays visible while titles and PLAY pills stay sharp.
- Long Haul office matchday banners, live-match stadium headers, Draft Cup finals, and the Achievements cabinet use the same studio WebP art behind dark glass, never yellow-floodlight cartoon SVGs.
- Opening the game plays the full-screen `intro-manager-v5.mp4` manager intro (`IntroMontage.tsx`) — Mason approved v5 on 2026-12-23 as the opening video, replacing the free-kick-over-the-wall clip: dark, dreary, manager-facing (desk, training ground, dugout, tunnel silhouette), voiceover ending "the game is won by tight margins", crest appearing in the negative space above him as he walks out. The tagline "Inches decide seasons." was rejected by Mason and must not be used in the intro. The clip is stored as base64 parts in `assets-src/` (connector cannot push binary) and emitted as a real MP4 by the Vite intro-media plugin; replace with a plain binary asset if a future push route allows. Then fades into the hub. Once per session, skippable with Skip or Escape, with a Replay intro control on the hub. The versioned filename keeps returning visitors off a cached older clip.
- Entering or leaving a mode uses a short 3D page-turn and diagonal broadcast wipe (`ModeTransition.tsx`).
- Player cards are glossy collectible foils: metallic borders, holographic hover sheen, position pills, tabular stats, and a 3D flip reveal with a gold/emerald burst.
- Live match uses a translucent obsidian broadcast HUD: pulsing minute pill, score plates, and lower-third event banners.
- Long Haul tabs use glossy dark glass panels, generous spacing, and no horizontal overflow at 390px.
- Accents keep their jobs: emerald for primary actions and wins, gold for trophies and premium highlights, crimson for live alerts.

Claude and Muse should follow this visual standard for new UI, layout polish, and pitch/data visuals.

## Duel rules in force
- Pages of five sealed cards, one per price quintile of the affordable pool.
- Six metrics per card from a pool of 16 to 25 per position. One paid extra clue per turn.
- 7-a-side (GK, 2 DEF, 2 MID, 2 FWD plus manager) and 11-a-side (4-4-2 plus manager).
- Budget tiers Tight 0.85x, Standard 1.3x, Splash 2.2x of era-scaled base price.
- 5% agent fee on sales. Sale caps per window (2 in 7-a-side, 3 in 11-a-side).
- Final score is cash plus team value at span end.
- Zero cash floor and affordable-page guarantee, so no soft-locks.
