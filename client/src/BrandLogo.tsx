/** Canonical Tight Margins logo: the gunmetal crest plate from Mason's
 *  approved manager intro. One asset everywhere — intro end, hub hero and
 *  top bar — so the game always matches the video. Stored as base64 in
 *  assets-src/ and emitted by the intro-media Vite plugin (the GitHub
 *  connector cannot push binary files). */
export const LOGO_SRC = `${import.meta.env.BASE_URL}media/tight-margins-logo.webp`;

type LogoVariant = "hero" | "bar" | "mark" | "end";
const HEIGHT: Record<LogoVariant, number> = { hero: 210, bar: 38, mark: 40, end: 250 };

export function BrandLogo(props: { variant?: LogoVariant; className?: string }) {
  const variant = props.variant ?? "hero";
  return (
    <span className={`tm-logo tm-logo-${variant} ${props.className ?? ""}`}>
      <img src={LOGO_SRC} alt="" aria-hidden="true" draggable={false}
        style={{ height: HEIGHT[variant], width: "auto", display: "block",
          filter: "drop-shadow(0 10px 24px rgba(0,0,0,.55))" }} />
    </span>
  );
}
