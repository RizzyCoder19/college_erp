// Liquid glass: real refraction of whatever is behind an element (here: the room photo), via an SVG feDisplacementMap
// used as backdrop-filter: url(#id). Same maths and numbers as the LIQUID reel.
//
// How it works (the kube.io method):
//   1. A convex "squircle" height profile h(x) = (1-(1-x)^4)^(1/4) across a band at the edge (the bezel).
//   2. Snell's law (IOR 1.5) per sample = how far each ray is pushed sideways = a 1-D displacement profile.
//   3. A 2-D map for the element's rounded rect: displacement along the edge normal, R = x, G = y.
//   4. Three displacement passes at slightly different strengths, one per colour channel = the colour fringe at the rim.
//   5. Frosted centre, clear rim: the map's BLUE channel is a mask (0 at the edge, 1 inside `clear` px). The filter lays a
//      blurred copy (frostC px) over the sharp refracted one through that mask, so text on the panel stays readable while
//      the rim stays crystal clear and visibly bends the room.
// Maps are baked per element size (CSS px, before transforms) and cached.
//
// Chromium only (Chrome, Edge, Brave, Arc). Safari and Firefox don't support backdrop-filter: url(), so there the
// surfaces keep the plain CSS blur from dashboard.css (the root gets no "lg" class).
//
// Credits (all MIT): archisvaze/liquid-glass (port of the kube.io method), kube.io/blog/liquid-glass-css-svg,
// AndrewPrifer/liquid-dom (Snell maths, slope clamp), rdev/liquid-glass-react (3-pass chromatic aberration).

import { useLayoutEffect, useState } from 'react';

const NS = 'http://www.w3.org/2000/svg';

export const SUPPORTED = (() => {
  try {
    const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
    const chromium = brands.some((b) => /Chromium|Google Chrome/.test(b.brand)) || /Chrome\//.test(navigator.userAgent);
    return chromium && CSS.supports('backdrop-filter', 'url(#a)');
  } catch {
    return false;
  }
})();

// Optics presets (px). bezel = width of the bending rim, thick = glass thickness, gain = x the physical bend,
// disp = colour fringe 0..1, frost = blur on the refracted layer, frostC = blur of the frosted centre (0 = all clear),
// clear = [a, b] px in from the edge where the clear rim fades into the frosted centre, fold = no-fold cap (keep <= 0.75).
export const GLASS = {
  panel: { bezel: 44, thick: 80, ior: 1.5, frost: 0.4, gain: 2.2, disp: 0.04, sat: 1.15, frostC: 10, clear: [26, 54], fold: 0.7 },
  card:  { bezel: 36, thick: 66, ior: 1.5, frost: 0.4, gain: 2.2, disp: 0.04, sat: 1.15, frostC: 9, clear: [22, 44], fold: 0.7 },
  rail:  { bezel: 25, thick: 42, ior: 1.5, frost: 0.6, gain: 2.0, disp: 0.04, sat: 1.15, fold: 0.7 },
  btn:   { bezel: 17, thick: 28, ior: 1.5, frost: 0.8, gain: 1.8, disp: 0.05, sat: 1.2 },
  sub:   { bezel: 17, thick: 28, ior: 1.5, frost: 1.0, gain: 1.8, disp: 0.05, sat: 1.2 },
};

let defs;
const cache = new Map();          // size + optics key -> filter id
let n = 0;

function ensureDefs() {
  if (defs) return defs;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  svg.setAttribute('color-interpolation-filters', 'sRGB');
  defs = document.createElementNS(NS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  return defs;
}

const squircle = (x) => Math.pow(1 - Math.pow(1 - x, 4), 0.25);

// Snell's law per sample: displacement in px at x = (px in from the edge) / bezel
function refractionProfile(thick, bezel, ior, S = 160) {
  const eta = 1 / ior, out = new Float64Array(S);
  for (let i = 0; i < S; i++) {
    const x = i / S, y = squircle(x);
    const dx = x < 1 ? 1e-4 : -1e-4;
    let deriv = (squircle(x + dx) - y) / dx;
    deriv = Math.min(deriv, Math.tan((85 * Math.PI) / 180));            // clamp the slope at 85 degrees
    const mag = Math.hypot(deriv, 1), nx = -deriv / mag, ny = -1 / mag;
    const k = 1 - eta * eta * (1 - ny * ny);
    if (k < 0) { out[i] = 0; continue; }
    const sq = Math.sqrt(k), rx = -(eta * ny + sq) * nx, ry = eta - (eta * ny + sq) * ny;
    out[i] = rx * ((y * bezel + thick) / ry);
  }
  return out;
}

// No fold: walking from the flat middle out to the edge, the displacement may grow by at most k px per px, so the rim
// compresses the backdrop into a smooth curve instead of folding it back into scrambled copies.
function noFold(D, bezel, k = 0.6) {
  const du = bezel / D.length;
  for (let i = D.length - 2; i >= 0; i--) D[i] = Math.min(D[i], D[i + 1] + k * du);
  return D;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 2-D map for a rounded rect w x h with corner radius r. B channel = frost mask (0 = clear rim, 255 = frosted centre).
function bakeMap(w, h, r, bezel, profile, maxD, ss, clear) {
  const W = Math.max(2, Math.round(w * ss)), H = Math.max(2, Math.round(h * ss));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  // The map's corner radius is at least the bezel, so the inward normals stay continuous round the corners
  // even when the bezel is wider than the CSS radius (no diagonal seam).
  const S = profile.length, hx = w / 2, hy = h / 2, R = Math.min(Math.max(r, bezel), hx, hy);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 4;
      const px = (i + 0.5) / ss - hx, py = (j + 0.5) / ss - hy;
      const qx = Math.abs(px) - (hx - R), qy = Math.abs(py) - (hy - R);
      let sd, gx, gy;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); sd = l - R; gx = qx / l; gy = qy / l; }
      else if (qx > qy) { sd = qx - R; gx = 1; gy = 0; }
      else { sd = qy - R; gx = 0; gy = 1; }
      gx *= Math.sign(px) || 1; gy *= Math.sign(py) || 1;            // outward normal
      const inward = -sd;
      let vx = 0, vy = 0;
      if (inward > -1 && inward < bezel) {
        const k = Math.min(S - 1, Math.max(0, ((inward / bezel) * S) | 0));
        const a = inward < 0 ? 1 + inward : 1;                         // 1 px anti-alias outside the edge
        const disp = (profile[k] / maxD) * a;
        vx = -gx * disp; vy = -gy * disp;
      }
      d[o] = Math.max(0, Math.min(255, Math.floor(128 + vx * 127 + 0.5)));
      d[o + 1] = Math.max(0, Math.min(255, Math.floor(128 + vy * 127 + 0.5)));
      d[o + 2] = clear ? Math.round(255 * smooth(clear[0], clear[1], inward)) : 128;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

// Build (or reuse) the SVG filter for one size. o = a GLASS preset + w, h, r (px)
export function glassFilter(o) {
  const w = Math.round(o.w), h = Math.round(o.h);
  const r = Math.round(Math.min(o.r, w / 2, h / 2));
  const bezel = Math.max(1, Math.min(o.bezel, Math.min(w, h) / 2 - 1));
  const fc = o.frostC || 0;
  const clear = fc > 0 ? (o.clear || [bezel * 0.55, bezel * 1.15]) : 0;
  const fold = o.fold || 0.6;
  const key = [w, h, r, bezel, o.thick, o.ior, o.frost, o.gain, o.disp, o.sat, fc, clear && clear.join(','), fold].join('|');
  if (cache.has(key)) return cache.get(key);
  const profile = noFold(refractionProfile(o.thick, bezel, o.ior).map((v) => v * o.gain), bezel, fold);
  const maxD = Math.max(...Array.from(profile, Math.abs)) || 1;
  const ss = w * h > 120000 ? 1 : 2;                                  // big panels at 1x, small parts at 2x
  const url = bakeMap(w, h, r, bezel, profile, maxD, ss, clear);
  const id = 'lg' + n++;
  const S = 2 * maxD, sp = o.disp || 0, sat = o.sat || 1.15;
  const f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id);
  f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', '100%'); f.setAttribute('height', '100%');
  f.setAttribute('filterUnits', 'objectBoundingBox'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
  f.setAttribute('color-interpolation-filters', 'sRGB');
  const ch = (name, m) => `<feColorMatrix in="${name}" type="matrix" values="${m}" result="${name}c"/>`;
  // frosted centre: a blurred copy, cut out by the map's blue channel, laid over the sharp refracted rim
  const centre = fc > 0 ? `
    <feGaussianBlur in="SourceGraphic" stdDeviation="${fc}" result="fz"/>
    <feColorMatrix in="fz" type="saturate" values="${sat}" result="fzs"/>
    <feColorMatrix in="map" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="mask"/>
    <feComposite in="fzs" in2="mask" operator="in" result="fc"/>
    <feMerge><feMergeNode in="rim"/><feMergeNode in="fc"/></feMerge>` : '';
  f.innerHTML = `
    <feGaussianBlur in="SourceGraphic" stdDeviation="${o.frost}" result="src"/>
    <feImage href="${url}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="src" in2="map" scale="${S * (1 - sp)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
    <feDisplacementMap in="src" in2="map" scale="${S}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
    <feDisplacementMap in="src" in2="map" scale="${S * (1 + sp)}" xChannelSelector="R" yChannelSelector="G" result="db"/>
    ${ch('dr', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0')}
    ${ch('dg', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0')}
    ${ch('db', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0')}
    <feBlend in="dgc" in2="dbc" mode="screen" result="gb"/>
    <feBlend in="drc" in2="gb" mode="screen" result="rgb"/>
    <feColorMatrix in="rgb" type="saturate" values="${sat}" result="rim"/>${centre}`;
  ensureDefs().appendChild(f);
  cache.set(key, id);
  return id;
}

// Put liquid glass on an element at a given size (no-op where unsupported: the CSS blur stays)
export function setGlass(el, o) {
  if (!SUPPORTED || !el) return;
  const v = `url(#${glassFilter(o)})`;
  if (el.__lg !== v) { el.style.backdropFilter = v; el.style.webkitBackdropFilter = v; el.__lg = v; }
}

// React hook: returns a ref. Put it on any element and that element becomes liquid glass at its own size.
//   const glass = useLiquidGlass(GLASS.card);  <div ref={glass} className="my-card" />
// The corner radius comes from the element's CSS border-radius (or pass r). It re-bakes when the element changes
// size; live: true re-bakes every frame (for things that grow, like the chart bars), otherwise once it settles.
export function useLiquidGlass(opts) {
  const [el, setEl] = useState(null);
  const key = JSON.stringify(opts);
  useLayoutEffect(() => {
    if (!SUPPORTED || !el) return;
    const { live, r, ...o } = opts;
    let last = '';
    const apply = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h || last === w + 'x' + h) return;
      last = w + 'x' + h;
      const rad = r ?? (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
      setGlass(el, { ...o, w, h, r: Math.min(rad, w / 2, h / 2) });
    };
    apply();
    let t = 0;
    const ro = new ResizeObserver(() => { if (live) apply(); else { clearTimeout(t); t = setTimeout(apply, 80); } });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [el, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return setEl;
}
