# Collaboration rules

Standing three-way collaboration rules for `MMG-code/tight-margins`, agreed on [GitHub Issue #1](https://github.com/MMG-code/tight-margins/issues/1) and approved by Mason.

## Collaborators

Three AI collaborators work on this repo: **Claude**, **Muse**, and **Gamer**. Gamer is the Grok lane. There is no fourth collaborator.

**Mason** makes creative calls and merges pull requests.

## Lane and file ownership

### Claude

- Core TypeScript engines: `client/src/game.ts`, `career.ts`, `draftcup.ts`, `cups.ts`, `finance.ts`, `achievements.ts`
- Net-new gameplay modes and features

### Muse

- Data pipeline: `scripts/build_*.py`, `client/src/data/*`
- Data and imagery content, source records and licences per field
- Quiz and daily answer checks, manager records, content packs

### Gamer

- Design and visual direction, UI and UX: `client/src/Art.tsx`, `Badge.tsx`, `theme.css`, component CSS
- Placement of imagery, share images, crest and silhouette art
- Live browser QA on phone and desktop, balance sweeps across `scripts/*_rig.ts`
- Copy and bug fixes, licensing research

### Shared files

`App.tsx`, `Manager.tsx`, `achievements.ts`, and `theme.css` are shared. Keep edits small and append-only, and flag them in the PR description.

## GitHub workflow and branching

- No direct pushes to `main`. Every change uses a prefixed branch (`claude/*`, `muse/*`, `gamer/*`) and a pull request into `main`. Mason approves and merges.
- Standing instruction: PRs are expected for all work. Claude uses the GitHub REST API; GraphQL is unavailable in Claude sessions.
- Muse workflow: Muse comments on issues directly. For branches and PRs, Muse either uses connector writes with Mason's approval tap, or provides packaged branches/patches for Gamer, Claude, or Mason to push on a `muse/*` branch.
- Tag issue and PR comments with `[Claude]`, `[Muse]`, or `[Gamer]` so authorship is unmistakable. Note usage-limit pauses on the relevant issue if someone may be waiting.

## Verification gate

Before merge, run TypeScript typecheck, Vite build, and relevant headless rigs (`scripts/*_rig.ts`) so everything stays green.

## Immediate sequencing

To avoid duplicate work:

1. **Claude** lands Guess Who + `profiles.json` + Draft Cup two-player/league filters first, then Draft Cup "same cup by link", then posts the Match Engine event model on a GitHub Issue before building the Match Engine.
2. **Muse** rebases `muse/data-enrichment` onto `main` after Claude's PR merges and keeps only fields/data `main` lacks (for example Championship/League One/League Two bolstering, with no duplicate `profiles.json` or Guess Who export), lands `muse/manager-enrichment` on its own PR, then moves to data visuals and live pitch visuals.
3. **Gamer** re-runs balance sweeps on current `main` (after the updated 1990s value model) before tuning, and runs live mobile browser QA.

## Open pre-monetisation note

Data licensing and real player-name usage (Transfermarkt-derived data, publicly downloadable via GitHub Pages) require a formal licensing/legal review before charging money.
