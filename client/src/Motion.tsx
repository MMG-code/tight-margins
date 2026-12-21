// Motion helpers for moving between screens. Styles live in motion.css.
// Everything here steps aside when the player asks for reduced motion.
import { useEffect, useRef, useState } from "react";

const reduced = (): boolean =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A broadcast-style wipe that sweeps across the screen when `view` changes. Never on first load. */
export function ScreenWipe(props: { view: string }) {
  const first = useRef(true);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduced()) return;
    setN((x) => x + 1);
    const t = window.setTimeout(() => setN(0), 700);
    return () => window.clearTimeout(t);
  }, [props.view]);
  if (!n) return null;
  return (
    <div className="mx-wipe" key={n} aria-hidden="true">
      <i className="mx-wipe-a" />
      <i className="mx-wipe-b" />
    </div>
  );
}

/** A number that counts up to its value. Shows the final value straight away when motion is reduced. */
export function CountUp(props: { value: number; ms?: number; format?: (n: number) => string }) {
  const { value } = props;
  const fmt = props.format ?? ((n: number) => String(Math.round(n)));
  const [shown, setShown] = useState(reduced() ? value : 0);
  const from = useRef(reduced() ? value : 0);
  useEffect(() => {
    if (reduced() || !Number.isFinite(value)) { setShown(value); from.current = value; return; }
    const start = performance.now(), a = from.current, ms = props.ms ?? 700;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{fmt(shown)}</>;
}
