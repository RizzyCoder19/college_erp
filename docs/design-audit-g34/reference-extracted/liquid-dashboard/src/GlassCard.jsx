// One glass surface of the dashboard, with its entrance and exit.
//
//   <GlassCard x={230} y={140} w={256} h={138} r={26} glass="card" enter={[2, 10]} exit={[0, 6]} dy={20}>
//     ...content...
//   </GlassCard>
//
// Positions are board px (the dashboard is drawn on a 1440 x 920 board, scaled to the window).
// Timings are in frames at 30 fps, like the reel: enter = [delay, duration], exit = [delay, duration].
// The delay is counted from the moment the page starts to come in (the PageStart context below).
//
// Three layers, on purpose:
//   .it  the wrapper. Only moves (y). Never fades: an element with opacity < 1 cuts any glass inside it off from the
//        room behind, so the glass would go flat during the fade.
//   .gl  the glass itself (useLiquidGlass), fades in and out.
//   .ct  the content (text, icons), fades with it.
// `layers` are extra glass surfaces stacked on top (the chart bars, the Today events, the bookmark headers).
import { createContext, useContext } from 'react';
import { motion } from 'framer-motion';
import { GLASS, useLiquidGlass } from './liquidGlass.js';

export const FPS = 30;
export const fr = (n) => Math.max(0, n) / FPS;
export const EASE_IN = [0.33, 1, 0.68, 1];   // ease-out cubic: things arrive fast and settle, no bounce
export const EASE_OUT = [0.5, 1, 0.89, 1];   // ease-out quad: things leave

// frames from "page starts coming in" to frame 0 of every item on it
export const PageStart = createContext(0);

export function timing(base, enter, exit) {
  return {
    in: { delay: fr(base + enter[0]), duration: fr(enter[1]), ease: EASE_IN },
    out: { delay: fr(exit[0]), duration: fr(exit[1]), ease: EASE_OUT },
    total: fr(exit[0] + exit[1]),
  };
}

export const fadeVariants = (t) => ({
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: t.in },
  gone: { opacity: 0, transition: t.out },
});
export const moveVariants = (t, dy) => ({
  hidden: { y: dy },
  show: { y: 0, transition: t.in },
  gone: { y: 0, transition: { duration: t.total } },
});

// the specular rim (bright top-left edge) and a soft inner glow, inside every glass surface
export const Rim = () => (<><i className="lg-glow" /><i className="lg-rim" /></>);

export function Glass({ glass, tone, style, variants, live, r }) {
  const ref = useLiquidGlass({ ...GLASS[glass], live, r });
  return (
    <motion.div ref={ref} className={'gl ' + (tone || glass)} style={style} variants={variants}>
      <Rim />
    </motion.div>
  );
}

export default function GlassCard({
  x, y, w, h, r = 0, glass = null, tone, glassStyle, className = '', enter = [0, 10], exit = [0, 6], dy = 0,
  layers = null, children, onClick,
}) {
  const base = useContext(PageStart);
  const t = timing(base, enter, exit);
  const fade = fadeVariants(t);
  return (
    <motion.div className={'it ' + className} style={{ left: x, top: y, width: w, height: h, borderRadius: r }}
      variants={moveVariants(t, dy)} onClick={onClick}>
      {glass && <Glass glass={glass} tone={tone} style={glassStyle} variants={fade} />}
      <motion.div className="ct" variants={fade}>{children}</motion.div>
      {layers}
    </motion.div>
  );
}
