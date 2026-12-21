// The four pages. Every surface is a GlassCard at board px, with the reel's own enter/exit frames
// (enter = [delay, duration], exit = [delay, duration], at 30 fps), so each page builds in a stagger and leaves in one.
import { useContext } from 'react';
import { motion } from 'framer-motion';
import GlassCard, { Glass, PageStart, timing, fadeVariants } from './GlassCard.jsx';
import { Icon } from './icons.jsx';
import { AVATARS, HOME, MESSAGES, SAVED, ANALYTICS } from './data.js';

export function Avatar({ k, size = 22, dot = false, fs = 8 }) {
  const [a, b] = AVATARS[k] || ['#888', '#555'];
  return (
    <span className="av" style={{ width: size, height: size, background: `linear-gradient(135deg,${a},${b})`, fontSize: fs }}>
      {k}{dot && <i className="dotg" />}
    </span>
  );
}

const Title = ({ title, sub, enter, exit }) => (
  <GlassCard x={230} y={74} w={400} h={50} enter={enter} exit={exit} dy={12}>
    <div className="h1 ts" style={{ left: 0, top: 0 }}>{title}</div>
    <div className="sub1" style={{ left: 0, top: 32 }}>{sub}</div>
  </GlassCard>
);

const Btn = ({ icon, label }) => (
  <div className="c" style={{ height: '100%', gap: 6, fontSize: 11, fontWeight: 500 }}><Icon name={icon} size={13} />{label}</div>
);

// ---------------------------------------------------------------- HOME
function Sparkline({ pts, col }) {
  const mn = Math.min(...pts), mx = Math.max(...pts);
  const path = pts.map((v, j) => `${(j * 88 / (pts.length - 1)).toFixed(1)},${(34 - (v - mn) / (mx - mn) * 30).toFixed(1)}`).join(' ');
  return (
    <svg className="abs" style={{ left: 150, top: 80, overflow: 'visible' }} width="90" height="38">
      <polyline points={path} fill="none" stroke={col} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 4px ${col}99)` }} />
    </svg>
  );
}

// a chart bar: glass that grows up from the baseline (its glass map re-bakes as it grows: live)
function Bar({ x, full, hot }) {
  const base = useContext(PageStart);
  const t = timing(base, hot.enter, [2, 7]);
  return (
    <motion.div className="it" style={{ left: x, bottom: 39, width: 34, borderRadius: 13 }}
      variants={{ hidden: { height: 2 }, show: { height: full, transition: t.in }, gone: { height: full, transition: { duration: t.total } } }}>
      <Glass glass="sub" tone={hot.blue ? 'blue' : 'sub'} live variants={fadeVariants(t)}
        style={hot.blue ? { background: 'linear-gradient(180deg,rgba(110,170,255,.92),rgba(50,120,255,.78))',
          boxShadow: '0 0 26px rgba(70,140,255,.75),0 0 60px rgba(70,140,255,.35)' } : { background: 'rgba(255,255,255,.13)' }} />
    </motion.div>
  );
}

export function Home() {
  const C = HOME.chart, cx = (i) => 96 + i * 106.5;
  return (
    <>
      <Title title={HOME.title} sub={HOME.sub} enter={[0, 9]} exit={[0, 6]} />
      <GlassCard x={1030} y={82} w={166} h={34} r={17} glass="btn" className="seg" enter={[2, 9]} exit={[0, 6]} dy={12}>
        <i className="o on">Week</i><i className="o">Month</i><i className="o">Year</i>
      </GlassCard>
      <GlassCard x={1206} y={82} w={94} h={34} r={17} glass="btn" enter={[3, 9]} exit={[0, 6]} dy={12}><Btn icon="down" label="Export" /></GlassCard>

      {HOME.stats.map(([icon, label, val, d, col, pts, pc], k) => (
        <GlassCard key={label} x={230 + k * 271.5} y={140} w={256} h={138} r={26} glass="card" enter={[2 + k * 2.5, 10]} exit={[k, 6]} dy={20}>
          <div className="chip" style={{ left: 16, top: 16, background: col + '2e', color: col, boxShadow: `inset 0 0 0 1px ${col}40` }}><Icon name={icon} size={15} /></div>
          <div className="abs mut" style={{ right: 16, top: 20 }}><Icon name="ur" size={12} /></div>
          <div className="abs t10" style={{ left: 16, top: 61, color: 'rgba(255,255,255,.72)' }}>{label}</div>
          <div className="abs ts" style={{ left: 16, top: 72, fontSize: 22, fontWeight: 600, letterSpacing: -0.3 }}>{val}</div>
          <div className="abs" style={{ left: 16, top: 107 }}><span className={'pill ' + pc}><Icon name={pc === 'g' ? 'trend' : 'tdown'} size={9} />{d}</span></div>
          <Sparkline pts={pts} col={col} />
        </GlassCard>
      ))}

      {/* chart panel; the 7 bars are glass on glass (siblings of the panel's glass, so they refract it again) */}
      <GlassCard x={230} y={295} w={798} h={391} r={30} glass="panel" enter={[13, 12]} exit={[2, 7]} dy={20}
        layers={C.days.map((d, i) => (
          <Bar key={d} x={cx(i) - 17} full={Math.round(292 * C.values[i])}
            hot={{ blue: i === C.highlight, enter: [17 + i * (i === C.highlight ? 1.3 : 1), 11] }} />
        ))}>
        <div className="abs t13 ts" style={{ left: 26, top: 15 }}>{C.title}</div>
        <div className="abs t9 mut" style={{ left: 26, top: 35 }}>{C.sub}</div>
        <div className="abs" style={{ right: 16, top: 16 }}><span className="pill g" style={{ height: 18, fontSize: 9 }}><Icon name="dot" size={8} />{C.badge}</span></div>
        {C.axis.map((t, k) => (
          <div key={t}>
            <div className="abs t9 mut" style={{ left: 16, top: 60 + k * 73 - 7, fontSize: 8 }}>{t}</div>
            <div className="abs" style={{ left: 48, right: 16, top: 60 + k * 73, borderTop: '1px dashed rgba(255,255,255,.08)' }} />
          </div>
        ))}
        {C.days.map((d, i) => (
          <div key={d} className="abs t9 mut" style={{ left: cx(i) - 20, width: 40, textAlign: 'center', top: 360,
            ...(i === C.highlight ? { color: '#fff', fontWeight: 600 } : {}) }}>{d}</div>
        ))}
      </GlassCard>

      {/* today: panel + 4 glass events */}
      <GlassCard x={1044} y={295} w={256} h={391} r={30} glass="panel" enter={[15, 12]} exit={[5, 7]} dy={20}
        layers={HOME.today.events.map(([, title, time, col, who], k) => (
          <GlassCard key={title} x={56} y={60 + k * 81} w={186} h={68} r={12} glass="sub" enter={[19 + k * 2, 8]} exit={[5, 7]} dy={8}
            glassStyle={{ background: `linear-gradient(90deg,${col}38,rgba(255,255,255,.05))` }}>
            <i className="abs" style={{ left: 0, top: 9, bottom: 9, width: 3, borderRadius: 2, background: col }} />
            <div className="abs t10" style={{ left: 12, top: 9, fontWeight: 600 }}>{title}</div>
            <div className="abs t9 mut" style={{ left: 12, top: 25 }}>{time}</div>
            <div className="abs" style={{ left: 12, top: 41, display: 'flex' }}>
              {who.map((w, j) => <span key={w} style={{ marginLeft: j ? -5 : 0 }}><Avatar k={w} size={17} fs={6.5} /></span>)}
            </div>
          </GlassCard>
        ))}>
        <div className="abs t13 ts" style={{ left: 16, top: 15 }}>Today</div>
        <div className="abs t9 mut" style={{ left: 16, top: 35 }}>{HOME.today.date}</div>
        <div className="abs c" style={{ right: 14, top: 16, width: 24, height: 24, borderRadius: '50%', border: '1px solid rgba(255,255,255,.25)' }}><Icon name="plus" size={12} /></div>
        {HOME.today.events.map(([t], k) => <div key={k} className="abs t9 mut" style={{ left: 16, top: 60 + k * 81 + 8, fontSize: 8.5 }}>{t}</div>)}
      </GlassCard>

      {/* bottom row */}
      <GlassCard x={230} y={704} w={527} h={200} r={30} glass="panel" enter={[21, 10]} exit={[3, 7]} dy={20}>
        <div className="abs t13 ts" style={{ left: 16, top: 20 }}>Recent activity</div>
        <div className="abs t9" style={{ right: 18, top: 24, color: 'rgba(255,255,255,.75)' }}>View all →</div>
        {HOME.activity.map(([k, name, verb, what, rest, ago], i) => (
          <div key={name} className="abs t10" style={{ left: 16, top: 62 + i * 36, display: 'flex', alignItems: 'center', gap: 10, width: 495 }}>
            <Avatar k={k} size={24} />
            <span><b style={{ fontWeight: 600 }}>{name}</b> <span className="mut">{verb}</span> <b style={{ fontWeight: 600 }}>{what}</b> {rest && <span className="mut">{rest}</span>}</span>
            <span className="mut t9" style={{ marginLeft: 'auto' }}>{ago}</span>
          </div>
        ))}
      </GlassCard>
      <GlassCard x={773} y={704} w={256} h={200} r={30} glass="panel" enter={[23, 10]} exit={[4, 7]} dy={20}>
        <div className="abs t13 ts" style={{ left: 16, top: 16 }}>Team</div>
        <div className="abs t9 mut" style={{ left: 16, top: 35 }}>{HOME.team.length} online now</div>
        <div className="abs c" style={{ right: 14, top: 16, width: 24, height: 24, borderRadius: '50%', border: '1px solid rgba(255,255,255,.25)' }}><Icon name="chat" size={11} /></div>
        {HOME.team.map(([k, name, role], i) => (
          <div key={name} className="abs" style={{ left: 16, top: 62 + i * 36, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Avatar k={k} size={26} dot />
            <div><div className="t10" style={{ fontWeight: 600 }}>{name}</div><div className="t9 mut">{role}</div></div>
          </div>
        ))}
      </GlassCard>
      <GlassCard x={1044} y={704} w={256} h={200} r={30} glass="panel" enter={[25, 10]} exit={[5, 7]} dy={20}>
        <div className="abs t13 ts" style={{ left: 16, top: 16 }}>Goals</div>
        <div className="abs t9 mut" style={{ left: 16, top: 35 }}>December targets</div>
        <div className="abs" style={{ left: 12, top: 60, width: 232, height: 54, borderRadius: 12, background: 'rgba(255,255,255,.07)', display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 10 }}>
          <svg width="38" height="38" viewBox="0 0 38 38">
            <circle cx="19" cy="19" r="15" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" />
            <circle cx="19" cy="19" r="15" fill="none" stroke="#f5c542" strokeWidth="4" strokeLinecap="round"
              strokeDasharray={`${(HOME.goal.pct * 94.2).toFixed(1)} 94.2`} transform="rotate(-90 19 19)" />
            <text x="19" y="22" textAnchor="middle" fill="#fff" fontSize="8.5" fontWeight="600" fontFamily="Poppins">{Math.round(HOME.goal.pct * 100)}%</text>
          </svg>
          <div><div className="t10" style={{ fontWeight: 600 }}>{HOME.goal.label}</div><div className="t9 mut">{HOME.goal.sub}</div></div>
        </div>
      </GlassCard>
    </>
  );
}

// ---------------------------------------------------------------- MESSAGES
export function Messages() {
  const M = MESSAGES, [first] = M.threads, [k0, name0] = first;
  return (
    <>
      <Title title="Messages" sub="Viewers asking for the code" enter={[0, 8]} exit={[0, 6]} />
      <GlassCard x={1186} y={81} w={114} h={36} r={18} glass="btn" enter={[1, 8]} exit={[0, 6]} dy={12}><Btn icon="plus" label="New chat" /></GlassCard>

      <GlassCard x={230} y={139} w={240} h={676} r={30} glass="panel" enter={[2, 10]} exit={[0, 6]} dy={20}
        layers={M.threads.map(([k, name, prev, t, n], i) => (
          <GlassCard key={name} x={8} y={100 + i * 50} w={224} h={46} r={12} enter={[5 + i, 6]} exit={[0, 6]} dy={8}>
            <div className="abs" style={{ inset: 0, borderRadius: 12, background: i === 0 ? 'rgba(255,255,255,.11)' : 'none' }} />
            <div className="abs" style={{ left: 8, top: 8 }}><Avatar k={k} size={30} dot fs={9} /></div>
            <div className="abs t10" style={{ left: 46, top: 7, fontWeight: 600 }}>{name}</div>
            <div className="abs t9 mut" style={{ right: 10, top: 8, fontSize: 8 }}>{t}</div>
            <div className="abs t9 mut" style={{ left: 46, top: 23, width: n ? 142 : 168, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{prev}</div>
            {n > 0 && <div className="abs c" style={{ right: 10, top: 22, width: 15, height: 15, borderRadius: '50%', background: '#3b82f6', fontSize: 8, fontWeight: 600 }}>{n}</div>}
          </GlassCard>
        ))}>
        <div className="abs t10" style={{ left: 12, top: 12, width: 216, height: 36, borderRadius: 12, background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 12, color: 'rgba(255,255,255,.55)' }}>
          <Icon name="search" size={12} />Search messages…
        </div>
        <div className="abs seg2" style={{ left: 12, top: 58, width: 216 }}><i className="o on">All</i><i className="o">Unread</i></div>
      </GlassCard>

      <GlassCard x={486} y={139} w={564} h={676} r={30} glass="panel" enter={[4, 10]} exit={[0.5, 6]} dy={20}
        layers={M.chat.map(([out, text, t], i) => {
          const w = Math.round(text.length * 5.35 + 34);
          return (
            <GlassCard key={i} x={out ? 548 - w : 48} y={104 + i * 52} w={w} h={40} r={12} enter={[7 + i * 1.5, 5]} exit={[0.5, 6]} dy={8}>
              <div className={'abs bubble ' + (out ? 'out' : 'in')} />
              <div className="abs t10" style={{ left: 12, top: 7, whiteSpace: 'nowrap' }}>{text}</div>
              <div className="abs" style={{ right: 10, top: 24, fontSize: 7.5, color: 'rgba(255,255,255,.6)' }}>{t}</div>
              {!out && <div className="abs" style={{ left: -34, top: 16 }}><Avatar k={k0} size={22} /></div>}
            </GlassCard>
          );
        })}>
        <div className="abs" style={{ left: 16, top: 15 }}><Avatar k={k0} size={32} dot fs={10} /></div>
        <div className="abs t10" style={{ left: 56, top: 17, fontWeight: 600, fontSize: 11 }}>{name0}</div>
        <div className="abs t9" style={{ left: 56, top: 33, color: '#5ef08f' }}>Online</div>
        <div className="abs" style={{ right: 14, top: 16, display: 'flex', gap: 8 }}>
          {['phone', 'video', 'more'].map((n) => <span key={n} className="c" style={{ width: 30, height: 30, borderRadius: '50%', border: '1px solid rgba(255,255,255,.2)' }}><Icon name={n} size={13} /></span>)}
        </div>
        <div className="abs" style={{ left: 0, right: 0, top: 62, borderTop: '1px solid rgba(255,255,255,.08)' }} />
        <div className="abs c t9" style={{ left: 252, top: 76, width: 60, height: 18, borderRadius: 9, background: 'rgba(255,255,255,.09)', fontSize: 8, color: 'rgba(255,255,255,.7)' }}>Today</div>
        <div className="abs" style={{ left: 14, top: 586, display: 'flex', gap: 6, alignItems: 'center', fontSize: 8.5, color: 'rgba(255,255,255,.6)' }}>
          <Icon name="spark" size={10} />Suggested
          {M.suggested.map((s) => <span key={s} className="chipbtn">{s}</span>)}
        </div>
        <div className="abs composer">
          <Icon name="clip" size={13} /><span style={{ flex: 1 }}>Message {name0}…</span><Icon name="smile" size={14} />
          <span className="c sendbtn"><Icon name="send" size={13} /></span>
        </div>
      </GlassCard>

      <GlassCard x={1066} y={139} w={234} h={676} r={30} glass="panel" enter={[6, 10]} exit={[1.5, 6]} dy={20}>
        <div className="abs t13 ts" style={{ left: 16, top: 16 }}>Profile</div>
        <div className="abs" style={{ left: 82, top: 52 }}>
          <Avatar k={k0} size={70} fs={22} />
          <i className="dotg" style={{ position: 'absolute', right: 2, bottom: 4, width: 15, height: 15, borderWidth: 3 }} />
        </div>
        <div className="abs t13" style={{ left: 0, right: 0, top: 132, textAlign: 'center' }}>{name0}</div>
        <div className="abs t9 mut" style={{ left: 0, right: 0, top: 152, textAlign: 'center' }}>{M.profile.role}</div>
        <div className="abs" style={{ left: 0, right: 0, top: 170, display: 'flex', justifyContent: 'center' }}><span className="pill g"><Icon name="dot" size={7} />Online</span></div>
        <div className="abs" style={{ left: 12, right: 12, top: 198, display: 'flex', gap: 8 }}>
          {[['chat', 'Reply'], ['send', 'Send guide']].map(([n, t]) => (
            <span key={t} className="c" style={{ flex: 1, height: 28, borderRadius: 14, background: 'rgba(255,255,255,.09)', gap: 5, fontSize: 9 }}><Icon name={n} size={10} />{t}</span>
          ))}
        </div>
        <div className="abs" style={{ left: 12, right: 12, top: 238, height: 118, borderRadius: 12, background: 'rgba(255,255,255,.06)' }}>
          {M.profile.info.map(([n, l, v], k) => (
            <div key={l} className="abs" style={{ left: 12, top: 12 + k * 35, display: 'flex', gap: 9 }}>
              <span style={{ opacity: 0.6, marginTop: 2 }}><Icon name={n} size={11} /></span>
              <div><div className="mut" style={{ fontSize: 8 }}>{l}</div><div className="t10" style={{ fontWeight: 500 }}>{v}</div></div>
            </div>
          ))}
        </div>
        <div className="abs" style={{ left: 16, top: 376, fontSize: 8, letterSpacing: 1, color: 'rgba(255,255,255,.55)', fontWeight: 600 }}>SHARED FILES</div>
        {M.profile.files.map(([n, f, s], k) => (
          <div key={f} className="abs" style={{ left: 14, top: 396 + k * 36, display: 'flex', gap: 9, alignItems: 'center' }}>
            <span className="c" style={{ width: 26, height: 26, borderRadius: 8, background: 'rgba(255,255,255,.08)' }}><Icon name={n} size={12} /></span>
            <div><div className="t9" style={{ fontWeight: 600 }}>{f}</div><div className="mut" style={{ fontSize: 8 }}>{s}</div></div>
          </div>
        ))}
      </GlassCard>
    </>
  );
}

// ---------------------------------------------------------------- SAVED (5 + 3 bookmark cards, built column by column)
export function Saved() {
  return (
    <>
      <Title title="Saved" sub="Liquid glass references and tools" enter={[0, 8]} exit={[0, 5]} />
      <GlassCard x={930} y={81} w={250} h={36} r={18} glass="btn" className="seg" enter={[1, 8]} exit={[1, 5]} dy={12}>
        <i className="o on">All</i><i className="o">Articles</i><i className="o">Code</i><i className="o">Links</i>
      </GlassCard>
      <GlassCard x={1192} y={81} w={108} h={36} r={18} glass="btn" tone="blue" enter={[2, 8]} exit={[1, 5]} dy={12}><Btn icon="plus" label="Add link" /></GlassCard>
      {SAVED.map(([icon, tag, title, blurb, src, [c1, c2], href], k) => {
        const row = k < 5 ? 0 : 1, col = row ? k - 5 : k;
        const inD = row ? 12 + col * 5 : 2 + col * 3, outD = row ? 6 + col : col, outDur = row ? 6 : 5;
        return (
          <GlassCard key={title} x={230 + col * 217.2} y={row ? 387 : 139} w={201} h={229} r={26} glass="card" enter={[inD, 12]} exit={[outD, outDur]} dy={22}
            layers={
              <GlassCard x={8} y={8} w={185} h={96} r={18} glass="sub" enter={[inD + 3, 9]} exit={[outD, outDur]}
                glassStyle={{ background: `linear-gradient(135deg,${c1}c8,${c2}a8)` }}>
                <div className="abs" style={{ left: 13, top: 12, color: '#fff' }}><Icon name={icon} size={20} style={{ strokeWidth: 1.7 }} /></div>
                <div className="abs c tag">{tag}</div>
              </GlassCard>
            }>
            <div className="abs t10" style={{ left: 12, top: 114, width: 177, fontWeight: 600, lineHeight: 1.35 }}>{title}</div>
            <div className="abs t9 mut" style={{ left: 12, top: 146, width: 177, lineHeight: 1.4 }}>{blurb}</div>
            <div className="abs" style={{ left: 12, right: 12, top: 192, borderTop: '1px solid rgba(255,255,255,.08)' }} />
            <div className="abs mut" style={{ left: 12, top: 203, fontSize: 8 }}>{src}</div>
            <div className="abs" style={{ right: 12, top: 201, display: 'flex', gap: 9, color: 'rgba(255,255,255,.8)' }}>
              <a href={href} target="_blank" rel="noopener noreferrer" aria-label={'Open ' + title} style={{ color: 'inherit' }}><Icon name="ext" size={11} /></a>
              <Icon name="mark" size={11} style={{ fill: '#fff' }} />
            </div>
          </GlassCard>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- ANALYTICS
export function Analytics() {
  const A = ANALYTICS;
  return (
    <>
      <Title title="Analytics" sub="Your most-loved reels this month" enter={[3, 9]} exit={[0, 6]} />
      <GlassCard x={1164} y={81} w={136} h={36} r={18} glass="btn" enter={[5, 9]} exit={[0, 6]} dy={12}><Btn icon="down" label="Export report" /></GlassCard>
      <GlassCard x={230} y={139} w={820} h={262} r={30} glass="panel" enter={[7, 16]} exit={[0, 6]} dy={22}
        layers={A.top.map(([t, v, s, p, c1, c2], k) => (
          <GlassCard key={t} x={16 + k * 212} y={58} w={200} h={186} r={16} glass="sub" enter={[9 + k * 2, 12]} exit={[0, 6]} dy={10}
            glassStyle={{ background: `linear-gradient(135deg,${c1}b0,${c2}90)` }}>
            <div className="abs tag" style={{ left: 12, top: 12, right: 'auto', bottom: 'auto', height: 20, fontSize: 8.5 }}>{v}</div>
            <div className="abs t10" style={{ left: 12, top: 48, fontWeight: 600, fontSize: 11.5 }}>{t}</div>
            <div className="abs t9" style={{ left: 12, top: 66, color: 'rgba(255,255,255,.8)' }}>{s}</div>
            <div className="abs" style={{ left: 12, right: 12, top: 100, height: 5, borderRadius: 3, background: 'rgba(255,255,255,.2)' }}>
              <i style={{ display: 'block', height: '100%', width: p * 100 + '%', borderRadius: 3, background: '#fff' }} />
            </div>
            <div className="abs" style={{ left: 12, top: 146, display: 'flex' }}>
              {A.fans.slice(0, 3).map(([w], j) => <span key={w} style={{ marginLeft: j ? -6 : 0 }}><Avatar k={w} size={22} /></span>)}
            </div>
          </GlassCard>
        ))}>
        <div className="abs t13 ts" style={{ left: 16, top: 15 }}>Top reels</div>
        <div className="abs t9 mut" style={{ left: 16, top: 35 }}>Ranked by saves</div>
      </GlassCard>
      <GlassCard x={230} y={417} w={820} h={222} r={30} glass="panel" enter={[11, 16]} exit={[1, 6]} dy={22}
        layers={A.month.map(([l, v], k) => (
          <GlassCard key={l} x={16 + k * 199} y={58} w={187} h={148} r={16} glass="sub" enter={[13 + k * 2, 12]} exit={[1, 6]} dy={10}
            glassStyle={{ background: 'rgba(255,255,255,.07)' }}>
            <div className="abs t9 mut" style={{ left: 14, top: 16 }}>{l}</div>
            <div className="abs ts" style={{ left: 14, top: 36, fontSize: 24, fontWeight: 600, letterSpacing: -0.3 }}>{v}</div>
          </GlassCard>
        ))}>
        <div className="abs t13 ts" style={{ left: 16, top: 15 }}>This month</div>
        <div className="abs t9 mut" style={{ left: 16, top: 35 }}>Across every reel</div>
      </GlassCard>
      <GlassCard x={1066} y={139} w={234} h={500} r={30} glass="panel" enter={[9, 16]} exit={[0, 6]} dy={22}>
        <div className="abs t13 ts" style={{ left: 16, top: 15 }}>Top fans</div>
        <div className="abs t9 mut" style={{ left: 16, top: 35 }}>Most comments this month</div>
        {A.fans.map(([k, n, c], i) => (
          <div key={k} className="abs" style={{ left: 14, right: 14, top: 64 + i * 46, display: 'flex', alignItems: 'center', gap: 9 }}>
            <Avatar k={k} size={30} fs={9} /><div className="t10" style={{ fontWeight: 600 }}>{n}</div>
            <div className="t9 mut" style={{ marginLeft: 'auto' }}>{c} comments</div>
          </div>
        ))}
      </GlassCard>
    </>
  );
}

export const PAGES = { home: Home, messages: Messages, saved: Saved, analytics: Analytics };
