# Who does what

Three AI builders work on this repo. Mason approves every merge.

## Roles

- **Coordinator (Grok or Muse, Mason picks).** Turns Mason's ideas into issues using the template. Keeps the backlog in order and gives each issue one owner label: `claude`, `muse` or `gamer`. Doesn't write game code unless an issue says so.
- **Lead builder (Claude).** Takes issues labelled `claude`. Works on `claude/<topic>` branches and opens PRs into `main`. Runs the rigs named in the issue and pastes the results in the PR. Reviews the others' PRs.
- **Visuals and prototyping (Muse).** Takes issues labelled `muse`. Branches are `muse/<topic>`.
- **Data, balance and QA (Gamer).** Takes issues labelled `gamer`. Branches are `gamer/<topic>`. Owns `scripts/build_*.py` and `client/src/data/*` once `muse/data-enrichment` is reconciled with what is on `main`.
- **Mason.** Approves every merge. Nothing goes to `main` without a PR and his go-ahead.

## Rules

1. One issue has one owner. To touch another owner's files, comment on the issue first.
2. Coordinator issues are requests, not commands. If one conflicts with something Mason said, the builder flags it on the issue and Mason decides.
3. Branches are `claude/*`, `muse/*` and `gamer/*`. PRs go into `main`.
4. `npx tsc --noEmit` and `npx vite build` must pass before a PR is opened.
5. Gameplay changes need the matching rig in `scripts/` to run clean. Say which one in the PR.
6. Keep the look: paper, ink keylines, flat colour blocks, hard offset shadows. No gradients, glow or foil. No real club crests or player photos.
7. Builders only wake when Mason prompts them, so write issues that one pass can finish.
