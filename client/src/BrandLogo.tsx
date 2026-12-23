import { useId } from "react";

/** Tight Margins brand lockup. Hairline Crest: a gold club ring, a floodlit
 *  pitch, and a gold margin just off the halfway line. Drawn as SVG so it
 *  stays sharp from favicon size up to the hub hero. */

type LogoVariant = "hero" | "bar" | "mark" | "end";

const GOLD = "#f5c542";
const GOLD_HI = "#ffe08a";
const GOLD_LO = "#c4921a";
const INK = "#eef3fb";
const OBSIDIAN = "#0a101c";
const EMERALD = "#19c37d";

function Crest({ size }: { size: number }) {
  const gid = useId().replace(/:/g, "");
  return (
    <svg
      className="tm-crest"
      width={size}
      height={size}
      viewBox="0 0 160 160"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${gid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={GOLD_HI} />
          <stop offset="0.48" stopColor={GOLD} />
          <stop offset="1" stopColor={GOLD_LO} />
        </linearGradient>
        <linearGradient id={`${gid}-pitch`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22b364" />
          <stop offset="1" stopColor="#0d6a38" />
        </linearGradient>
        <radialGradient id={`${gid}-glow`} cx="50%" cy="38%" r="62%">
          <stop offset="0" stopColor="#1a2a22" />
          <stop offset="1" stopColor={OBSIDIAN} />
        </radialGradient>
      </defs>
      <circle cx="80" cy="80" r="76" fill={`url(#${gid}-gold)`} />
      <circle cx="80" cy="80" r="68" fill={`url(#${gid}-glow)`} />
      <circle cx="80" cy="80" r="62.5" fill="none" stroke={EMERALD} strokeWidth="1.8" />
      <rect x="36" y="50" width="88" height="60" rx="3.5" fill={`url(#${gid}-pitch)`} />
      <rect x="36" y="50" width="88" height="60" rx="3.5" fill="none" stroke={INK} strokeWidth="1.7" />
      <line x1="80" y1="50" x2="80" y2="110" stroke={INK} strokeWidth="1.5" />
      <circle cx="80" cy="80" r="11.5" fill="none" stroke={INK} strokeWidth="1.5" />
      <circle cx="80" cy="80" r="2" fill={INK} />
      <rect x="36" y="67" width="13" height="26" fill="none" stroke={INK} strokeWidth="1.4" />
      <rect x="111" y="67" width="13" height="26" fill="none" stroke={INK} strokeWidth="1.4" />
      <line x1="84.6" y1="50" x2="84.6" y2="110" stroke={GOLD} strokeWidth="2.4" />
    </svg>
  );
}

function LetterT({ fill }: { fill: string }) {
  return <path fill={fill} d="M0 0h50v12H32v60H18V12H0z" />;
}
function LetterI({ fill }: { fill: string }) {
  return <path fill={fill} d="M0 0h12v72H0z" />;
}
function LetterG({ fill }: { fill: string }) {
  return (
    <g fill={fill}>
      <path
        fillRule="evenodd"
        d="M25 2c-14 0-23 13-23 34s9 34 23 34c11 0 19-7 21-18h-12c-1.5 5-5 8-9 8-8 0-12-8-12-24s4-24 12-24c4 0 7.5 3 9 8h12C44 9 36 2 25 2z"
      />
      <rect x="27" y="34" width="21" height="11" />
      <rect x="37" y="34" width="11" height="28" />
    </g>
  );
}
function LetterH({ fill }: { fill: string }) {
  return <path fill={fill} d="M0 0h12v30h24V0h12v72H36V42H12v30H0z" />;
}
function LetterM({ fill }: { fill: string }) {
  return <path fill={fill} d="M0 72V0h13l15 36L43 0h13v72H44V26L32 56h-8L12 26v46z" />;
}
function LetterA({ fill }: { fill: string }) {
  return (
    <path
      fill={fill}
      fillRule="evenodd"
      d="M0 72 20 0h16l20 72H42l-3.5-13H17.5L14 72zm20.5-25h15L28 16z"
    />
  );
}
function LetterR({ fill }: { fill: string }) {
  return (
    <path
      fill={fill}
      fillRule="evenodd"
      d="M0 72V0h28c13 0 21 8 21 20 0 9-5 15-13 18l14 34H36L24 40H12v32zm12-44h14c5 0 9-3 9-8s-4-8-9-8H12z"
    />
  );
}
function LetterN({ fill }: { fill: string }) {
  return <path fill={fill} d="M0 72V0h12l22 46V0h12v72H34L12 26v46z" />;
}
function LetterS({ fill }: { fill: string }) {
  return (
    <path
      fill={fill}
      d="M46 18C44 7 35 0 23 0 10 0 1 8 1 19c0 10 7 16 19 19l7 2c6 1 9 4 9 8 0 5-4 8-11 8-8 0-13-4-14-10H0c2 13 12 22 26 22 15 0 26-8 26-21 0-11-7-17-20-20l-7-2c-6-1-9-4-9-8 0-4 4-7 9-7 6 0 10 3 11 8h10z"
    />
  );
}

function TightWord({ fill }: { fill: string }) {
  return (
    <g>
      <g transform="translate(0 0)"><LetterT fill={fill} /></g>
      <g transform="translate(58 0)"><LetterI fill={GOLD} /></g>
      <g transform="translate(78 0)"><LetterG fill={fill} /></g>
      <g transform="translate(136 0)"><LetterH fill={fill} /></g>
      <g transform="translate(192 0)"><LetterT fill={fill} /></g>
    </g>
  );
}

function MarginsWord({ fill }: { fill: string }) {
  return (
    <g>
      <g transform="translate(0 0)"><LetterM fill={fill} /></g>
      <g transform="translate(64 0)"><LetterA fill={fill} /></g>
      <g transform="translate(126 0)"><LetterR fill={fill} /></g>
      <g transform="translate(182 0)"><LetterG fill={fill} /></g>
      <g transform="translate(240 0)"><LetterI fill={fill} /></g>
      <g transform="translate(260 0)"><LetterN fill={fill} /></g>
      <g transform="translate(314 0)"><LetterS fill={fill} /></g>
    </g>
  );
}

function Wordmark({ stacked, height }: { stacked: boolean; height: number }) {
  if (!stacked) {
    return (
      <svg className="tm-wordmark" height={height} viewBox="0 0 620 72" aria-hidden="true" focusable="false">
        <g transform="translate(0 0)"><TightWord fill={INK} /></g>
        <g transform="translate(258 0)"><MarginsWord fill={GOLD} /></g>
      </svg>
    );
  }
  return (
    <svg className="tm-wordmark" height={height} viewBox="0 0 366 156" aria-hidden="true" focusable="false">
      <g transform="translate(0 0)"><TightWord fill={INK} /></g>
      <g transform="translate(0 84)"><MarginsWord fill={GOLD} /></g>
    </svg>
  );
}

export function BrandLogo(props: { variant?: LogoVariant; className?: string }) {
  const variant = props.variant ?? "hero";
  if (variant === "mark") {
    return (
      <span className={`tm-logo tm-logo-mark ${props.className ?? ""}`}>
        <Crest size={36} />
      </span>
    );
  }
  if (variant === "bar") {
    return (
      <span className={`tm-logo tm-logo-bar ${props.className ?? ""}`}>
        <Crest size={28} />
        <Wordmark stacked={false} height={15} />
      </span>
    );
  }
  if (variant === "end") {
    return (
      <span className={`tm-logo tm-logo-end ${props.className ?? ""}`}>
        <Crest size={96} />
        <Wordmark stacked height={92} />
      </span>
    );
  }
  return (
    <span className={`tm-logo tm-logo-hero ${props.className ?? ""}`}>
      <Crest size={72} />
      <Wordmark stacked height={104} />
    </span>
  );
}
