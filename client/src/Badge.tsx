import { useEffect, useId, useRef, useState } from "react";
import { crestSrc } from "./crests";

// Top-four clubs (Premier League, La Liga, Bundesliga, Serie A) use the real
// crest bundled in /crests. Every other club keeps the generated shield:
// kit colours, a pattern and a monogram. No external image requests.

type Pattern = "solid" | "stripes" | "hoops" | "halves" | "sash";
type Entry = [primary: string, secondary: string, pattern?: Pattern];

const RED = "#c8102e", WHITE = "#fffdf4", BLACK = "#1a1d21", NAVY = "#14234b";
const BLUE = "#0a4ea3", SKY = "#6cb4e4", CLARET = "#7a1b3a", GOLD = "#f2b705";
const GREEN = "#0b6b3a", YELLOW = "#f6d800", ORANGE = "#ee7203", PURPLE = "#5b2a86";

// Keys are lower-case fragments, longest match wins.
const KNOWN: Record<string, Entry> = {
  // England
  "arsenal": [RED, WHITE], "aston villa": [CLARET, SKY], "bournemouth": [RED, BLACK, "stripes"],
  "brentford": [RED, WHITE, "stripes"], "brighton": [BLUE, WHITE, "stripes"], "burnley": [CLARET, SKY],
  "chelsea": [BLUE, WHITE], "crystal palace": [BLUE, RED, "stripes"], "everton": [BLUE, WHITE],
  "fulham": [WHITE, BLACK], "leeds": [WHITE, BLUE], "leicester": [BLUE, GOLD], "liverpool": [RED, WHITE],
  "man city": [SKY, NAVY], "manchester city": [SKY, NAVY], "man utd": [RED, BLACK], "manchester united": [RED, BLACK],
  "newcastle": [BLACK, WHITE, "stripes"], "nottm forest": [RED, WHITE], "nottingham forest": [RED, WHITE],
  "southampton": [RED, WHITE, "stripes"], "spurs": [NAVY, WHITE], "tottenham": [NAVY, WHITE],
  "west ham": [CLARET, SKY], "wolves": [GOLD, BLACK], "wolverhampton": [GOLD, BLACK],
  "west brom": [NAVY, WHITE, "stripes"], "sunderland": [RED, WHITE, "stripes"], "middlesbrough": [RED, WHITE, "sash"],
  "norwich": [YELLOW, GREEN], "ipswich": [BLUE, WHITE], "watford": [YELLOW, BLACK], "sheff utd": [RED, WHITE, "stripes"],
  "sheffield united": [RED, WHITE, "stripes"], "sheff wed": [BLUE, WHITE, "stripes"], "sheffield wednesday": [BLUE, WHITE, "stripes"],
  "derby": [WHITE, BLACK], "stoke": [RED, WHITE, "stripes"], "swansea": [WHITE, BLACK], "cardiff": [BLUE, RED],
  "qpr": [BLUE, WHITE, "hoops"], "queens park": [BLUE, WHITE, "hoops"], "blackburn": [BLUE, WHITE, "halves"],
  "bolton": [WHITE, NAVY], "charlton": [RED, WHITE], "coventry": [SKY, NAVY], "hull": [ORANGE, BLACK],
  "luton": [ORANGE, NAVY], "millwall": [NAVY, WHITE], "plymouth": [GREEN, WHITE], "portsmouth": [BLUE, WHITE],
  "preston": [WHITE, NAVY], "reading": [BLUE, WHITE, "hoops"], "birmingham": [BLUE, WHITE], "huddersfield": [BLUE, WHITE, "stripes"],
  "leyton orient": [RED, WHITE], "lincoln": [RED, WHITE, "stripes"], "peterborough": [BLUE, WHITE], "port vale": [WHITE, BLACK],
  "wigan": [BLUE, WHITE], "wycombe": [SKY, NAVY], "stockport": [BLUE, WHITE], "wrexham": [RED, WHITE],
  "barnsley": [RED, WHITE], "blackpool": [ORANGE, WHITE], "bradford": [CLARET, GOLD, "stripes"], "bristol city": [RED, WHITE],
  "bristol rovers": [BLUE, WHITE, "halves"], "burton": [YELLOW, BLACK], "cambridge": [YELLOW, BLACK], "carlisle": [BLUE, WHITE],
  "cheltenham": [RED, WHITE, "stripes"], "chesterfield": [BLUE, WHITE], "colchester": [BLUE, WHITE, "stripes"],
  "crawley": [RED, WHITE], "crewe": [RED, WHITE], "doncaster": [RED, WHITE, "hoops"], "exeter": [RED, WHITE, "stripes"],
  "fleetwood": [RED, WHITE], "gillingham": [BLUE, WHITE], "grimsby": [WHITE, BLACK, "stripes"], "harrogate": [YELLOW, BLACK],
  "mansfield": [YELLOW, BLUE, "stripes"], "milton keynes": [WHITE, RED], "morecambe": [RED, WHITE], "newport": [YELLOW, BLACK],
  "northampton": [CLARET, WHITE], "notts county": [BLACK, WHITE, "stripes"], "oldham": [BLUE, WHITE], "oxford": [YELLOW, NAVY],
  "rochdale": [BLUE, BLACK], "rotherham": [RED, WHITE], "salford": [RED, WHITE], "scunthorpe": [CLARET, SKY],
  "shrewsbury": [BLUE, YELLOW], "stevenage": [RED, WHITE], "swindon": [RED, WHITE], "tranmere": [WHITE, BLUE],
  "walsall": [RED, WHITE], "forest green": [GREEN, BLACK], "accrington": [RED, WHITE], "afc wimbledon": [BLUE, YELLOW],
  "barrow": [BLUE, WHITE], "bromley": [WHITE, BLACK], "sutton": [YELLOW, GREEN], "hartlepool": [BLUE, WHITE, "stripes"],
  // Spain
  "real madrid": [WHITE, NAVY], "barcelona": ["#a50044", "#004d98", "stripes"], "atletico": [RED, WHITE, "stripes"],
  "atlético": [RED, WHITE, "stripes"], "sevilla": [WHITE, RED], "valencia": [WHITE, ORANGE], "villarreal": [YELLOW, BLUE],
  "betis": [GREEN, WHITE, "stripes"], "athletic club": [RED, WHITE, "stripes"], "athletic bilbao": [RED, WHITE, "stripes"], "real sociedad": [BLUE, WHITE, "stripes"],
  "celta": [SKY, WHITE], "espanyol": [BLUE, WHITE, "stripes"], "getafe": [BLUE, NAVY], "osasuna": [RED, NAVY],
  "mallorca": [RED, BLACK], "girona": [RED, WHITE], "rayo": [WHITE, RED, "sash"], "deportivo": [BLUE, WHITE, "stripes"],
  "malaga": [SKY, WHITE], "málaga": [SKY, WHITE], "levante": [BLUE, RED, "stripes"], "alaves": [BLUE, WHITE, "stripes"],
  "alavés": [BLUE, WHITE, "stripes"], "las palmas": [YELLOW, BLUE], "cadiz": [YELLOW, BLUE], "cádiz": [YELLOW, BLUE],
  "granada": [RED, WHITE], "elche": [WHITE, GREEN], "almeria": [RED, WHITE, "stripes"], "almería": [RED, WHITE, "stripes"],
  "valladolid": [PURPLE, WHITE], "zaragoza": [WHITE, BLUE], "racing santander": [GREEN, WHITE], "sporting gijon": [RED, WHITE, "stripes"],
  // Germany
  "bayern": ["#dc052d", "#0066b2"], "dortmund": [YELLOW, BLACK], "leverkusen": [RED, BLACK], "schalke": [BLUE, WHITE],
  "wolfsburg": [GREEN, WHITE], "gladbach": [WHITE, GREEN], "mönchengladbach": [WHITE, GREEN], "frankfurt": [BLACK, RED],
  "stuttgart": [WHITE, RED], "bremen": [GREEN, WHITE], "hamburg": [BLUE, WHITE], "leipzig": [WHITE, RED],
  "hoffenheim": [BLUE, WHITE], "freiburg": [RED, BLACK], "union berlin": [RED, WHITE], "mainz": [RED, WHITE],
  "köln": [RED, WHITE], "koln": [RED, WHITE], "cologne": [RED, WHITE], "hertha": [BLUE, WHITE, "stripes"], "augsburg": [RED, GREEN, "stripes"],
  "hannover": [RED, BLACK], "nürnberg": [RED, BLACK], "nuremberg": [RED, BLACK], "bochum": [BLUE, WHITE], "heidenheim": [RED, BLUE],
  "darmstadt": [BLUE, WHITE], "st. pauli": ["#6b3a1f", WHITE], "kaiserslautern": [RED, WHITE], "paderborn": [BLUE, BLACK],
  // Italy
  "juventus": [BLACK, WHITE, "stripes"], "milan": [RED, BLACK, "stripes"], "inter milan": [BLUE, BLACK, "stripes"], "internazionale": [BLUE, BLACK, "stripes"], "inter": [BLUE, BLACK, "stripes"],
  "napoli": [SKY, WHITE], "roma": ["#8e1f2f", "#f0bc42"], "lazio": [SKY, WHITE], "fiorentina": [PURPLE, WHITE],
  "atalanta": [BLUE, BLACK, "stripes"], "torino": [CLARET, WHITE], "bologna": [RED, BLUE, "stripes"], "sampdoria": [BLUE, WHITE, "hoops"],
  "genoa": [RED, BLUE, "halves"], "udinese": [WHITE, BLACK, "stripes"], "parma": [YELLOW, BLUE], "sassuolo": [GREEN, BLACK, "stripes"],
  "cagliari": [RED, BLUE], "verona": [YELLOW, BLUE], "lecce": [YELLOW, RED, "stripes"], "empoli": [BLUE, WHITE],
  "monza": [RED, WHITE], "palermo": ["#f4a6c0", BLACK], "chievo": [YELLOW, BLUE], "brescia": [BLUE, WHITE], "bari": [WHITE, RED],
  "salernitana": [CLARET, WHITE], "spezia": [WHITE, BLACK], "cremonese": [RED, "#8a8a8a"], "venezia": [GREEN, ORANGE], "como": [BLUE, WHITE],
  // France
  "paris": [NAVY, RED], "psg": [NAVY, RED], "marseille": [SKY, WHITE], "lyon": [WHITE, BLUE], "monaco": [RED, WHITE, "halves"],
  "lille": [RED, NAVY], "nice": [RED, BLACK, "stripes"], "rennes": [RED, BLACK], "lens": [RED, YELLOW, "stripes"],
  "bordeaux": [NAVY, WHITE], "nantes": [YELLOW, GREEN], "saint-etienne": [GREEN, WHITE], "saint-étienne": [GREEN, WHITE],
  "montpellier": [BLUE, ORANGE], "strasbourg": [BLUE, WHITE], "toulouse": [PURPLE, WHITE], "auxerre": [WHITE, BLUE],
  "reims": [RED, WHITE], "metz": [CLARET, WHITE], "lorient": [ORANGE, BLACK], "brest": [RED, WHITE], "angers": [BLACK, WHITE, "stripes"],
  "guingamp": [RED, BLACK], "caen": [BLUE, RED], "bastia": [BLUE, WHITE], "dijon": [RED, WHITE], "troyes": [BLUE, WHITE],
  "le havre": [SKY, NAVY], "clermont": [RED, BLUE], "ajaccio": [RED, WHITE],
  // Netherlands
  "ajax": [WHITE, RED, "sash"], "psv": [RED, WHITE, "stripes"], "feyenoord": [RED, WHITE, "halves"], "az alkmaar": [RED, WHITE], "alkmaar": [RED, WHITE],
  "twente": [RED, WHITE], "utrecht": [RED, WHITE], "heerenveen": [BLUE, WHITE, "stripes"], "vitesse": [YELLOW, BLACK, "stripes"],
  "groningen": [GREEN, WHITE], "nec": [RED, GREEN, "stripes"], "willem": [RED, BLUE, "halves"], "heracles": [WHITE, BLACK, "stripes"],
  "pec zwolle": [BLUE, WHITE], "sparta": [RED, WHITE], "nac": [YELLOW, BLACK], "go ahead": [RED, YELLOW, "stripes"],
  "cambuur": [YELLOW, BLUE], "excelsior": [RED, BLACK, "stripes"], "roda": [YELLOW, BLACK, "stripes"],
  // Scotland
  "celtic": [GREEN, WHITE, "hoops"], "rangers": [BLUE, RED], "hearts": [CLARET, WHITE], "hibernian": [GREEN, WHITE, "sash"],
  "aberdeen": [RED, WHITE], "dundee utd": [ORANGE, BLACK], "dundee united": [ORANGE, BLACK], "dundee": [NAVY, WHITE],
  "motherwell": [GOLD, CLARET, "sash"], "kilmarnock": [BLUE, WHITE, "stripes"], "st mirren": [BLACK, WHITE, "stripes"],
  "st johnstone": [BLUE, WHITE], "livingston": [GOLD, BLACK], "ross county": [NAVY, RED], "partick": [RED, GOLD, "stripes"],
  "inverness": [BLUE, RED], "hamilton": [RED, WHITE, "hoops"], "falkirk": [NAVY, WHITE], "raith": [NAVY, WHITE],
};

const esc = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Whole-word match so "az" or "inter" can't hide inside another name.
const KEYS = Object.keys(KNOWN)
  .sort((a, b) => b.length - a.length)
  .map((k) => ({ k, re: new RegExp(`(^|[^a-zà-ÿ])${esc(k)}($|[^a-zà-ÿ])`) }));
const PATTERNS: Pattern[] = ["solid", "stripes", "hoops", "halves", "sash"];
const FALLBACK: Entry[] = [
  [RED, WHITE], [BLUE, WHITE], [GREEN, WHITE], [NAVY, GOLD], [CLARET, SKY], [BLACK, WHITE],
  [ORANGE, BLACK], [PURPLE, WHITE], [SKY, NAVY], [YELLOW, BLUE], [WHITE, RED], [GREEN, YELLOW],
];

function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

function clean(name: string): string {
  return name.toLowerCase().replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
}

export function clubStyle(name: string): { primary: string; secondary: string; pattern: Pattern; text: string } {
  const n = clean(name);
  const key = KEYS.find((x) => x.re.test(n))?.k;
  const h = hash(n);
  const [primary, secondary, patternMaybe] = key ? KNOWN[key]! : FALLBACK[h % FALLBACK.length]!;
  const pattern = patternMaybe ?? (key ? "solid" : PATTERNS[(h >> 4) % PATTERNS.length]!);
  return { primary, secondary, pattern, text: luminance(primary) > 0.55 ? BLACK : "#ffffff" };
}

function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

const SMALL_WORDS = new Set(["fc", "afc", "cf", "sc", "united", "utd", "city", "town", "athletic", "county", "rovers", "albion", "wanderers", "real", "de", "the"]);

export function initials(name: string): string {
  const words = clean(name).replace(/[^a-zà-ÿ0-9 .'-]/gi, "").split(" ").filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  const strong = words.filter((w) => !SMALL_WORDS.has(w));
  const pool = strong.length >= 2 ? strong : words;
  return pool.slice(0, 3).map((w) => w[0]!.toUpperCase()).join("");
}

const SHIELD = "M4 3 H36 V24 C36 34 28 41 20 44 C12 41 4 34 4 24 Z";

/** True when a crest file loads but paints almost nothing, such as a clipped SVG sliver on the white plate. */
function crestLooksBlank(img: HTMLImageElement): boolean {
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw || !nh) return true;
  try {
    const s = 40;
    const canvas = document.createElement("canvas");
    canvas.width = s;
    canvas.height = s;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    const scale = Math.min(s / nw, s / nh);
    const w = Math.max(1, nw * scale), h = Math.max(1, nh * scale);
    ctx.clearRect(0, 0, s, s);
    ctx.drawImage(img, (s - w) / 2, (s - h) / 2, w, h);
    const data = ctx.getImageData(0, 0, s, s).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! < 28) continue;
      if (data[i]! > 242 && data[i + 1]! > 242 && data[i + 2]! > 242) continue;
      ink++;
    }
    return ink < 22;
  } catch {
    return false;
  }
}

export function ClubBadge(props: { club: string; size?: number; className?: string }) {
  const src = crestSrc(props.club);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const size = props.size ?? 28;
  const reject = (img: HTMLImageElement | null) => {
    if (!src || !img) return;
    if (!img.naturalWidth || crestLooksBlank(img)) setBrokenSrc(src);
  };
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete) reject(img);
  }, [src]);
  if (src && brokenSrc !== src) {
    return (
      <span className={`crest-plate shrink-0 ${props.className ?? ""}`} style={{ width: size, height: size }} title={props.club}>
        <img ref={imgRef} src={src} alt="" width={size} height={size} draggable={false} loading="lazy" decoding="async" className="club-crest"
          onError={() => setBrokenSrc(src)}
          onLoad={(e) => reject(e.currentTarget)} />
      </span>
    );
  }
  return <GeneratedBadge club={props.club} size={size} className={props.className} />;
}

function GeneratedBadge(props: { club: string; size: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const { primary, secondary, pattern, text } = clubStyle(props.club);
  const size = props.size;
  const label = initials(props.club);
  const outline = text === BLACK ? "#ffffff" : BLACK;
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 40 46" role="img" aria-label={`${props.club} badge`}
      className={`shrink-0 ${props.className ?? ""}`}>
      <defs><clipPath id={id}><path d={SHIELD} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect x="0" y="0" width="40" height="46" fill={primary} />
        {pattern === "stripes" && [8, 16, 24, 32].filter((_, i) => i % 2 === 0).map((x) => (
          <rect key={x} x={x + 0} y="0" width="8" height="46" fill={secondary} />
        ))}
        {pattern === "hoops" && [3, 17, 31].map((y) => <rect key={y} x="0" y={y} width="40" height="7" fill={secondary} />)}
        {pattern === "halves" && <rect x="20" y="0" width="20" height="46" fill={secondary} />}
        {pattern === "sash" && <polygon points="0,10 0,22 40,38 40,26" fill={secondary} />}
        {pattern === "solid" && <rect x="0" y="0" width="40" height="9" fill={secondary} />}
      </g>
      <path d={SHIELD} fill="none" stroke={BLACK} strokeWidth="2.2" strokeLinejoin="round" />
      <text x="20" y={label.length === 3 ? 28 : 29} textAnchor="middle"
        fontFamily="'Barlow Condensed', system-ui, sans-serif" fontWeight="800"
        fontSize={label.length === 3 ? 13 : 15} fill={text}
        stroke={outline} strokeWidth="2.4" paintOrder="stroke" strokeLinejoin="round">
        {label}
      </text>
    </svg>
  );
}

/** Badge + club name on one line. */
export function ClubTag(props: { club: string; size?: number; className?: string; bold?: boolean; wrap?: boolean }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${props.className ?? ""}`}>
      <ClubBadge club={props.club} size={props.size ?? 18} />
      <span className={`${props.wrap ? "whitespace-normal break-normal" : "truncate"} ${props.bold ? "font-bold" : ""}`}>{props.club}</span>
    </span>
  );
}
