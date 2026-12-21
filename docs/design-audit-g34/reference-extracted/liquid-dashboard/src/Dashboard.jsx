// The liquid glass dashboard from the LIQUID reel.
//   - The room photo (public/room.jpg) fills the window and opens dark and blurred, then sharpens (the intro).
//   - The dashboard is drawn on a 1440 x 920 board (px below are board px), scaled to fit the window.
//   - Click the rail on the left (Home, Messages, Saved, the heart = Analytics) to switch pages: the old page leaves
//     in a quick stagger while the new one builds in, card by card, with the reel's own timings.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SUPPORTED } from './liquidGlass.js';
import GlassCard, { PageStart, fr, EASE_IN, EASE_OUT } from './GlassCard.jsx';
import { PAGES, Avatar } from './pages.jsx';
import { Icon } from './icons.jsx';
import { NAV, RAIL_ITEMS, USER } from './data.js';
import './dashboard.css';

export const BOARD = { w: 1440, h: 920 };
const RAIL = { x: 128, y: 248, w: 50, h: 330, y0: 29, dy: 45 };   // y0, dy: first icon centre and spacing inside the rail
const ROOM = '/room.jpg';                                           // swap the background here (or replace public/room.jpg)

function useBoardFit() {
  const fit = () => {
    const u = Math.min(window.innerWidth / BOARD.w, window.innerHeight / BOARD.h);
    return { u, left: (window.innerWidth - BOARD.w * u) / 2, top: (window.innerHeight - BOARD.h * u) / 2 };
  };
  const [f, setF] = useState(fit);
  useEffect(() => {
    const on = () => setF(fit());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return f;
}

// the room: dark + blurred at first, sharp after ~0.9 s (28 frames). Starts once the photo has loaded.
function Room({ onReady, ready }) {
  return (
    <div className="room">
      <motion.img src={ROOM} alt="" onLoad={onReady} onError={onReady} initial={{ filter: 'blur(12px) brightness(0.5)' }}
        animate={ready ? { filter: 'blur(0px) brightness(0.8)' } : undefined} transition={{ duration: fr(28), ease: EASE_OUT }} />
      <div className="shade" />
    </div>
  );
}

const Round = ({ x, icon, enter, badge }) => (
  <GlassCard x={x} y={16} w={38} h={38} r={19} glass="btn" enter={enter}>
    <div className="c" style={{ height: '100%' }}><Icon name={icon} size={15} /></div>
    {badge}
  </GlassCard>
);

function Rail({ active, onPick }) {
  const [hover, setHover] = useState(-1);
  const iy = (i) => RAIL.y0 + i * RAIL.dy - 18;                    // top of item i inside the rail
  return (
    <>
      <GlassCard x={RAIL.x} y={RAIL.y} w={RAIL.w} h={RAIL.h} r={25} glass="rail" tone="btn" enter={[2, 8]} dy={10}
        glassStyle={{ background: 'rgba(20,18,16,.30)' }}>
        <motion.i className="rail-hov" style={{ top: iy(Math.max(0, hover)) }}
          animate={{ opacity: hover >= 0 && hover !== active ? 0.9 : 0 }} transition={{ duration: 0 }} />
        {RAIL_ITEMS.map(([, , page], i) => (
          <motion.i key={'on' + i} className="rail-on" style={{ top: iy(i) }} initial={false}
            animate={{ opacity: i === active ? 1 : 0 }} transition={{ duration: fr(3), ease: EASE_OUT }} />
        ))}
        {RAIL_ITEMS.map(([icon, label, page], i) => (
          <motion.button key={icon} type="button" aria-label={label} className={'rail-ic' + (i === active ? ' on' : '') + (page ? '' : ' idle')}
            style={{ top: iy(i) }} onClick={() => page && onPick(i)}
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover((h) => (h === i ? -1 : h))}
            variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { delay: fr(5 + i), duration: fr(5), ease: EASE_IN } } }}>
            <Icon name={icon} size={15} />
          </motion.button>
        ))}
      </GlassCard>
      {/* tooltip: shows 0.2 s after the pointer lands on an icon */}
      <AnimatePresence>
        {hover >= 0 && (
          <motion.div key={hover} className="tip" style={{ left: RAIL.x + RAIL.w + 8, top: RAIL.y + RAIL.y0 + hover * RAIL.dy - 11 }}
            initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0, transition: { delay: fr(6), duration: fr(3) } }}
            exit={{ opacity: 0, transition: { duration: 0 } }}>
            {RAIL_ITEMS[hover][1]}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Chrome({ active, onPick }) {
  const navW = NAV.reduce((s, n) => s + n[2], 0) + 8 * (NAV.length - 1);
  let nx = BOARD.w / 2 - navW / 2;
  return (
    <motion.div className="layer" initial="hidden" animate="show">
      <Round x={139} icon="sliders" enter={[0, 4]} />
      <Round x={186} icon="cal" enter={[0, 4]} />
      {NAV.map(([icon, label, w], k) => {
        const x = nx; nx += w + 8;
        return (
          <GlassCard key={label} x={x} y={17} w={w} h={36} r={18} glass="btn" tone={k === 0 ? 'dark' : 'btn'} className="nav" enter={[k * 2, 4]}>
            <Icon name={icon} size={14} /><span>{label}</span>
          </GlassCard>
        );
      })}
      <Round x={1123} icon="mail" enter={[3, 4]} badge={<i className="badge" style={{ width: 7, height: 7, right: 9, top: 8 }} />} />
      <Round x={1170} icon="bell" enter={[4.5, 4]} badge={<i className="badge c">3</i>} />
      <Round x={1217} icon="search" enter={[6, 4]} />
      <GlassCard x={1262} y={15} w={40} h={40} r={20} enter={[7, 4]}>
        <div className="avatar-me"><Avatar k={USER.initials} size={40} fs={13} dot /></div>
      </GlassCard>
      <Rail active={active} onPick={onPick} />
    </motion.div>
  );
}

export default function Dashboard() {
  const { u, left, top } = useBoardFit();
  const [active, setActive] = useState(0);                          // rail item
  const page = RAIL_ITEMS[active][2];
  const switched = useRef(false);
  const Page = PAGES[page];
  const pick = (i) => { if (i !== active) { switched.current = true; setActive(i); } };
  const [ready, setReady] = useState(false);                         // the room photo has loaded: start the intro
  useEffect(() => { const t = setTimeout(() => setReady(true), 2500); return () => clearTimeout(t); }, []);

  return (
    <div className={SUPPORTED ? 'dash lg' : 'dash'}>
      <Room ready={ready} onReady={() => setReady(true)} />
      {ready && <div className="board" style={{ width: BOARD.w, height: BOARD.h, left, top, transform: `scale(${u})` }}>
        {/* pages: the new one starts 9 frames after the click (6 on first load) while the old one leaves */}
        <AnimatePresence>
          <motion.div key={page} className="layer page" initial="hidden" animate="show" exit="gone">
            <PageStart.Provider value={switched.current ? 9 : 6}><Page /></PageStart.Provider>
          </motion.div>
        </AnimatePresence>
        <Chrome active={active} onPick={pick} />
      </div>}
    </div>
  );
}
