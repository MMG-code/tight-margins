/** Public artwork URLs. BASE_URL keeps local dev and GitHub Pages in sync. */
export function artUrl(name: string): string {
  return `${import.meta.env.BASE_URL}art/${name}.webp`;
}

export const ART = {
  hero: artUrl("hero-stadium"),
  duel: artUrl("mode-duel"),
  draftcup: artUrl("mode-draftcup"),
  longhaul: artUrl("mode-longhaul"),
  guesswho: artUrl("mode-guesswho"),
  achievements: artUrl("mode-achievements"),
} as const;
