// AiDA demo clips for the presentation: four short portrait clips (1084×1256), one per feature, made
// from the sizzle reel's captures (../shots) with its camera, cursor and motion. They play in a row,
// with a black screen between each, so one recording holds all four:
//
//   1. Adaptive AI      the care stage, the cards, a tab change, new cards
//   2. Generative UI    a card flips to show how AiDA chose its layout
//   3. Transparency     AiDA opens, a source link leads to the record
//   4. User control     Pin from a card's menu moves it to the top
//
// Space plays and pauses, R restarts, 1–4 jump to a clip, ?t=3 opens at 3 seconds. Everything is on one
// seekable timeline, as in the reel: `tween` registers a change at a time and `render(t)` draws time t.
// window.__demo draws a frame and says where each clip is, for export.mjs.

// ---------- Timeline (as in ../reel.js) ----------

const W = 1084;
const H = 1256;
const tracks = new Map();
const hooks = [];
const BASE = { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, rotateY: 0, rotateX: 0 };
const TRANSFORM = ['x', 'y', 'scale', 'rotate', 'rotateY', 'rotateX'];
const EASE = {
  linear: (p) => p,
  in: (p) => p ** 3,
  out: (p) => 1 - (1 - p) ** 3,
  inOut: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p) => 1 + 2.6 * (p - 1) ** 3 + 1.6 * (p - 1) ** 2,
  elastic: (p) => (p === 0 || p === 1 ? p : 2 ** (-10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};
// Each clip is written from its own 0 s and placed on the timeline by SHIFT, which is added to the
// time of everything it registers. PACE stretches every clip evenly (its moves and its holds), so the
// clips can be slowed down or sped up with one number: they are spoken over, so they run unhurried.
const PACE = 1.4;
let SHIFT = 0;
const T = (t) => t * PACE + SHIFT; // a clip's written time on the timeline
function tween(node, t, dur, props, ease = 'out') {
  t = T(t);
  dur *= PACE;
  let byProp = tracks.get(node);
  if (!byProp) tracks.set(node, (byProp = new Map()));
  for (const [prop, value] of Object.entries(props)) {
    let list = byProp.get(prop);
    if (!list) byProp.set(prop, (list = []));
    const from = Array.isArray(value) ? value[0] : list.length ? list.at(-1).b : (BASE[prop] ?? 0);
    const to = Array.isArray(value) ? value[1] : value;
    list.push({ t0: t, t1: t + dur, a: from, b: to, ease: EASE[ease] });
    list.sort((p, q) => p.t0 - q.t0);
  }
}
const hide = (node) => tween(node, 0, 0, { opacity: [0, 0] });
const fadeIn = (node, t, dur = 0.3) => tween(node, t, dur, { opacity: [0, 1] });
const fadeOut = (node, t, dur = 0.3) => tween(node, t, dur, { opacity: 0 });
function valueAt(list, t) {
  if (t < list[0].t0) return list[0].a;
  let seg = list[0];
  for (const s of list) {
    if (s.t0 > t) break;
    seg = s;
  }
  if (t >= seg.t1) return seg.b;
  return seg.a + (seg.b - seg.a) * seg.ease((t - seg.t0) / (seg.t1 - seg.t0));
}
function render(t) {
  for (const [node, byProp] of tracks) {
    const v = {};
    for (const [prop, list] of byProp) v[prop] = valueAt(list, t);
    if (TRANSFORM.some((prop) => prop in v)) {
      const resting = 'rotateY' in v && v.rotateY % 180 === 0;
      if ('rotateY' in v) {
        node.classList.toggle('flat', resting);
        node.classList.toggle('flipped', resting && (v.rotateY / 180) % 2 === 1);
      }
      const turn = 'rotateY' in v && !resting ? `perspective(2400px) rotateY(${v.rotateY}deg) ` : '';
      node.style.transform = `${turn}translate(${v.x ?? 0}px, ${v.y ?? 0}px) rotate(${v.rotate ?? 0}deg) scale(${v.scale ?? 1})`;
    }
    for (const [prop, value] of Object.entries(v)) {
      if (prop === 'opacity') {
        node.style.opacity = value;
        node.style.visibility = value < 0.002 ? 'hidden' : '';
      } else if (!TRANSFORM.includes(prop)) node.style[prop] = `${value}px`;
    }
  }
  hooks.forEach((hook) => hook(t));
}

// ---------- The stage ----------

const stage = document.getElementById('stage');
function el(parent, className, style = {}, html = '') {
  const node = document.createElement('div');
  node.className = className;
  for (const [key, value] of Object.entries(style)) node.style[key] = typeof value === 'number' && key !== 'zIndex' ? `${value}px` : value;
  node.innerHTML = html;
  parent.append(node);
  return node;
}
const rect = (x, y, w, h) => ({ x, y, w, h });
const CURSOR = '<svg viewBox="0 0 28 28"><path d="M4 2l19 11-8.5 1.8L10.6 23z" fill="#141414" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const CATEGORY_GLOW = { clinical: '#D5E9FF', discharge: '#E6DCFF' }; // aida-sidebar.js category colors

// The backdrop around the product when the camera is wide: soft glows in the cards' corner-glow colors,
// as in the reel's Scene 03
const blob = (color, x, y, size) => el(stage, 'a blob', { left: x - size / 2, top: y - size / 2, width: size, height: size, background: `radial-gradient(circle, ${color}, ${color}00 70%)` });
blob('#e4d2ff', 120, 1250, 1100);
blob('#cfe1ff', 980, 90, 1100);

const manifest = await (await fetch('../shots/shots.json')).json();
const SHOT_URL = (name) => `../shots/${manifest.shots[name]}`;
const R = (name) => manifest.rects[name];
const center = (name) => [R(name).x + R(name).w / 2, R(name).y + R(name).h / 2];

const camera = el(stage, 'camera', { zIndex: 10 });
const lens = el(camera, 'a', { left: 0, top: 0, width: 1920, height: 1080, transformOrigin: '0 0' });
const screen = el(lens, 'a screen');
const shots = {};
async function loadShots(names) {
  await Promise.all(names.map(async (name) => {
    const img = new Image();
    img.src = SHOT_URL(name);
    img.alt = '';
    img.className = 'shot';
    await img.decode();
    screen.append(img);
    hide(img);
    shots[name] = img;
  }));
}

// The camera, as in the reel: the zoom is drawn inside the layer (lens) so zoomed shots stay sharp.
// cam() puts page point (cx, cy) at the frame's center, zoomed by s; when zoomed in it keeps the frame
// on the page instead of showing past its edges.
let camState = { x: 0, y: 0, s: 1 };
function camTo(t, dur, next, ease = 'inOut') {
  const from = dur ? camState : next; // a cut holds the new framing even at its own start
  tween(camera, t, dur, { x: [from.x, next.x], y: [from.y, next.y], scale: [from.s, next.s] }, ease);
  camState = next;
}
function cam(t, dur, cx, cy, s, ease) {
  const [hw, hh] = [W / 2 / s, H / 2 / s];
  cx = hw * 2 <= 1920 ? Math.min(1920 - hw, Math.max(hw, cx)) : 960;
  cy = hh * 2 <= 1080 ? Math.min(1080 - hh, Math.max(hh, cy)) : 540;
  camTo(t, dur, { x: W / 2 - cx * s, y: H / 2 - cy * s, s }, ease);
}
hooks.push((t) => {
  const byProp = tracks.get(camera);
  const scales = byProp.get('scale');
  const s = valueAt(scales, t);
  const move = scales.find((seg) => t >= seg.t0 && t < seg.t1);
  const k = move ? Math.max(move.a, move.b) : s;
  camera.style.transform = `translate(${valueAt(byProp.get('x'), t)}px, ${valueAt(byProp.get('y'), t)}px) scale(${s / k})`;
  lens.style.transform = `scale(${k})`;
});
// Framings shared by the clips
const FULL = [960, 540, 0.52]; // the whole EHR, with room around it
const SIDE = [1527, 593, 1.29]; // the whole AiDA sidebar, with a little of the page beside it

// Cuts or dissolves from one shot to another; the shot coming in stacks on top
let current = null;
const shown = [];
hooks.push((t) => {
  const recent = shown.filter(([at]) => at <= t).slice(-2).map(([, img]) => img);
  for (const img of Object.values(shots)) img.style.zIndex = String(recent.indexOf(img) + 1);
});
function show(t, name, dur = 0.18) {
  const next = shots[name];
  if (next === current) return;
  shown.push([T(t), next]);
  shown.sort((p, q) => p[0] - q[0]);
  tween(next, t, dur, { opacity: [0, 1] });
  if (current) tween(current, t + dur, 0, { opacity: 0 });
  current = next;
}
// A piece of a capture, placed where it is on the page (or relative to `origin` inside `parent`)
function crop(shot, r, { parent = screen, origin = [0, 0], z = 6, className = '' } = {}) {
  const node = el(parent, `a crop ${className}`, {
    left: r.x - origin[0], top: r.y - origin[1], width: r.w, height: Math.min(r.h, 1080 - r.y), zIndex: z,
    backgroundImage: `url(${SHOT_URL(shot)})`, backgroundPosition: `${-r.x}px ${-r.y}px`,
  });
  hide(node);
  return node;
}
// A layer that shows from `on` to `off` (at once, no fade)
function during(node, on, off) {
  hide(node);
  tween(node, on, 0.01, { opacity: [0, 1] });
  if (off !== undefined) fadeOut(node, off, 0);
  return node;
}

// The cursor lives on the screen, so it zooms with the product; its size is kept steady on camera
const cursor = el(screen, 'a cursor');
const cursorIn = el(cursor, 'cursor-in', {}, CURSOR);
hide(cursor);
let cursorAt = [960, 700];
function cursorTo(t, [x, y], dur = 0.5) {
  tween(cursor, t, dur, { x: [cursorAt[0], x], y: [cursorAt[1], y], scale: 1.3 / camState.s }, 'inOut');
  cursorAt = [x, y];
}
function clickAt(t) {
  tween(cursorIn, t, 0.07, { scale: [1, 0.8] });
  tween(cursorIn, t + 0.07, 0.14, { scale: 1 });
  const ripple = el(screen, 'a ripple', { left: cursorAt[0] - 25, top: cursorAt[1] - 25 });
  hide(ripple);
  const s = 1 / camState.s;
  tween(ripple, t, 0.4, { opacity: [0.9, 0], scale: [0.3 * s, 1.4 * s] });
}
// A soft purple outline that pulses around a page rect
function highlight(t, out, r, pad = 6) {
  const ring = el(screen, 'a ring-hl', { left: r.x - pad, top: r.y - pad, width: r.w + pad * 2, height: r.h + pad * 2, zIndex: 15 });
  tween(ring, t, 0.35, { opacity: [0, 1], scale: [1.08, 1] }, 'back');
  fadeOut(ring, out - 0.3, 0.3);
}

// ---------- AiDA's sidebar, as the captures lay it out ----------

const SCROLL = rect(1286, 214, 634, 806); // the scrolling part, between its header and footer
const FOOTER = rect(1286, 1016, 634, 64);
const SIDEBAR_BG = '#f5f5f5'; // styles.css .sidebar
// The list scrolls: the captures are the same page at each step of the scroll (their tops are how far
// down each is scrolled), so they slide up together, the earlier ones on top, and the last capture
// takes over once they stop (the reel's Scene 07)
function scrollThrough(t, dur, names, tops) {
  const to = tops.at(-1);
  const box = during(el(screen, 'a clip', { left: SCROLL.x, top: SCROLL.y, width: SCROLL.w, height: SCROLL.h, zIndex: 9 }), t, t + dur + 0.1);
  names.forEach((name, k) => {
    const node = crop(name, SCROLL, { parent: box, origin: [SCROLL.x, SCROLL.y - tops[k]], z: names.length - k });
    tween(node, t, 0.01, { opacity: [0, 1] });
    tween(node, t + 0.05, dur, { y: [0, -to] }, 'inOut');
  });
  show(t + 0.05 + dur, names.at(-1), 0);
}
// AiDA's new cards come in: whatever the sidebar showed fades under a plain sidebar background, then
// the page pill and the cards in view rise in from `shot`, one after another. The Discharge cards
// (Navigators › Discharge) are the ones both clips that use this land on.
const PILL = rect(1288, 226, 330, 58);
const NEW_CARDS = [rect(1290, 287, 622, 505), rect(1290, 792, 622, 224)]; // Discharge Tasks, the Discharge plan (to the footer), with their shadows
function newCards(t, shot, off) {
  const plate = el(screen, 'a', { left: SCROLL.x, top: PILL.y, width: SCROLL.w, height: FOOTER.y - PILL.y, zIndex: 13, background: SIDEBAR_BG });
  hide(plate);
  tween(plate, t, 0.3, { opacity: [0, 1] }, 'inOut');
  fadeOut(plate, off, 0);
  [PILL, ...NEW_CARDS].forEach((r, i) => {
    const node = crop(shot, r, { z: 14 });
    const at = t + 0.25 + i * 0.16;
    tween(node, at, 0.45, { opacity: [0, 1], y: [28, 0] }, 'back');
    if (i === 0) tween(node, at, 0.45, { scale: [0.9, 1] }, 'back');
    fadeOut(node, off, 0);
  });
}
// A light sweep across a line of text, the component's shimmer while it works
function shimmer(on, off, r) {
  [on, off] = [T(on), T(off)];
  const node = el(screen, 'a shimmer', { left: r.x, top: r.y, width: r.w, height: r.h, zIndex: 16 }, '<i></i>');
  hooks.push((t) => {
    const visible = t >= on && t < off;
    node.style.opacity = visible ? 1 : 0;
    node.firstChild.style.transform = `translateX(${(((t - on) / 1.1) % 1) * (r.w + 180) - 90}px)`;
  });
}

// ---------- The clips ----------

const DEMOS = {};

// 1. Adaptive AI (14.5 s): the full EHR with AiDA open; the camera reads the care stage, steps back to
// the whole sidebar and scrolls a card or two, pans left as the nurse clicks Navigators and its
// Discharge page, and comes back to the sidebar as AiDA works on it and brings in the Discharge cards.
DEMOS.adaptive = {
  title: 'Adaptive AI',
  shots: ['open', 'scroll-0', 'scroll-1', 'nav-0', 'nav-stacked', 'nav'],
  duration: 14.6,
  build() {
    show(0, 'open', 0);
    cam(0, 0, ...FULL);
    // The care stage, top right of the sidebar: Planning, and the third of four dots
    cam(1.0, 1.4, 1726, 240, 2.4);
    highlight(2.3, 4.1, rect(1768, 132, 144, 58), 4);
    const DOT = [1892, 181.75]; // the active dot's center (reel.js DOT_X(2), DOTS_Y)
    for (const at of [2.6, 3.1]) {
      const ring = el(screen, 'a dot-ring', { left: DOT[0] - 9, top: DOT[1] - 9, zIndex: 15 });
      hide(ring);
      tween(ring, at, 0.5, { opacity: [1, 0], scale: [0.8, 2.4] }, 'out');
    }
    // The whole sidebar, then a scroll down past MD Notes to Discharge Tasks and Barriers
    cam(4.2, 1.0, ...SIDE);
    fadeIn(cursor, 5.2, 0.2);
    cursorTo(5.2, [1640, 760], 0);
    scrollThrough(5.5, 1.0, ['scroll-0', 'scroll-1'], [0, 600]);
    // A quick pan left to the EHR's tabs: Navigators, then its Discharge page
    cam(7.0, 0.7, 730, 480, 1.4);
    cursorTo(7.0, center('open-tab:Navigators'), 0.75);
    clickAt(7.85);
    show(7.9, 'nav-0', 0);
    cursorTo(8.1, center('subtab:Discharge'), 0.4);
    clickAt(8.6);
    show(8.65, 'nav-stacked', 0);
    fadeOut(cursor, 8.9, 0.2);
    // While the page changes AiDA is still on its first try at the new tab (nav-0's sidebar: it is
    // retrieving the patient's records over the old cards, folded into a stack)
    const working = crop('nav-0', rect(1287, 112, 633, 968), { z: 12 });
    during(working, 8.65, 12.9);
    // Back to the top of the sidebar, where AiDA is working
    cam(8.9, 0.9, 1581, 522, 1.6);
    shimmer(8.65, 11.7, rect(1362, 238, 200, 46));
    const orb = crop('nav-0', rect(1300, 232, 50, 74), { z: 13 });
    during(orb, 8.65, 11.75);
    for (const at of [9.0, 9.9, 10.8]) {
      tween(orb, at, 0.45, { scale: [1, 1.15] }, 'inOut');
      tween(orb, at + 0.45, 0.45, { scale: 1 }, 'inOut');
    }
    // The new cards for the Discharge page
    newCards(11.5, 'nav', 12.9);
    const footer = crop('nav', FOOTER, { z: 13 });
    tween(footer, 11.5, 0.3, { opacity: [0, 1] });
    fadeOut(footer, 12.9, 0);
    show(12.9, 'nav', 0);
  },
};

// 2. Generative UI (10 s): the sidebar on Summary; the list scrolls down to Vitals, the nurse clicks it,
// and it lifts and turns over to show how AiDA chose its layout (the reel's Scene 08), then turns back
// and settles into the list.
DEMOS.genui = {
  title: 'Generative UI',
  shots: ['open', 'scroll-0', 'scroll-1', 'scroll-2', 'scroll-3'],
  duration: 10.2,
  build() {
    show(0, 'open', 0);
    cam(0, 0, ...SIDE);
    fadeIn(cursor, 0.4, 0.2);
    cursorTo(0.4, [1660, 840], 0);
    scrollThrough(0.7, 1.3, ['scroll-0', 'scroll-1', 'scroll-2', 'scroll-3'], manifest.summaryScroll);
    // The Vitals card, as it sits at the top of the list once scrolled
    const CARD = R('open-vitals');
    const mid = [CARD.x + CARD.w / 2, CARD.y + CARD.h / 2];
    cursorTo(2.3, [1720, 560], 0.45);
    clickAt(2.9);
    fadeOut(cursor, 3.05, 0.2);
    // The card lifts out of the list: its place is left empty under it
    const LIFT = 3.0;
    const SETTLED = 8.55;
    const hole = el(screen, 'a', { left: CARD.x - 8, top: CARD.y - 8, width: CARD.w + 16, height: CARD.h + 16, zIndex: 10, background: SIDEBAR_BG });
    during(hole, LIFT, SETTLED);
    // The flip is the reel's, built at its size there (cards at 0.72) and scaled up onto the card
    const K = 0.72;
    const [VW, VH] = [CARD.w * K, CARD.h * K];
    const S = 1 / K;
    const layer = el(screen, 'a', { left: 0, top: 0, width: 1920, height: 1080, zIndex: 11 });
    const flip = el(layer, 'a flip', { left: mid[0] - VW / 2, top: mid[1] - VH / 2, width: VW, height: VH, zIndex: 2 });
    const flipShadow = el(layer, 'a flip-shadow', { left: mid[0] - VW / 2, top: mid[1] - VH / 2, width: VW, height: VH, zIndex: 1 });
    hooks.push(() => {
      const turn = /rotateY\((-?[\d.e-]+)deg\)/.exec(flip.style.transform);
      const narrow = turn ? Math.abs(Math.cos((Number(turn[1]) * Math.PI) / 180)) : 1;
      flipShadow.style.transform = `${flip.style.transform.replace(/perspective\([^)]*\) rotateY\([^)]*\) /, '')} scaleX(${narrow})`;
      flipShadow.style.opacity = flip.style.opacity;
      flipShadow.style.visibility = flip.style.visibility;
    });
    el(flip, 'face front', {}, `<img src="${`../shots/${manifest.cards.vitals.file}`}" alt="">`);
    const STEPS = [['Information', 'Patient Vitals'], ['Content Analysis', 'Quantitative information'], ['Component Selection', 'Metric Grid']];
    const SPARKLE = '<svg viewBox="0 0 24 24"><path d="M12 2c.6 4.6 3.4 7.4 8 8-4.6.6-7.4 3.4-8 8-.6-4.6-3.4-7.4-8-8 4.6-.6 7.4-3.4 8-8z" fill="#7500c0"/><path d="M19.5 1.5c.25 1.6 1 2.35 2.5 2.5-1.5.25-2.25 1-2.5 2.5-.25-1.5-1-2.25-2.5-2.5 1.5-.15 2.25-.9 2.5-2.5z" fill="#7500c0"/></svg>';
    const GRID = '<svg viewBox="0 0 24 24" class="grid-icon"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>';
    const back = el(flip, 'face gen-back', {}, `<span class="sparkle">${SPARKLE}</span>${STEPS.map(([label, value], i) => `${i ? '<span class="connector"></span>' : ''}<div class="gen-step"><small>${label}</small><strong>${value}</strong>${i === 2 ? GRID : ''}</div>`).join('')}`);
    tween(flip, 0, 0, { rotateY: [0, 0], scale: [S, S] });
    during(flip, LIFT, SETTLED);
    tween(flip, LIFT, 0.4, { scale: S * 1.03 }, 'back');
    cam(LIFT, 0.8, mid[0], mid[1], 1.68);
    tween(flip, 3.6, 0.7, { rotateY: 180 }, 'inOut');
    tween(back.querySelector('.sparkle'), 4.2, 0.5, { scale: [0, 1], rotate: [-60, 0] }, 'elastic');
    const STEP_AT = [4.6, 5.4, 6.2];
    back.querySelectorAll('.gen-step').forEach((step, i) => tween(step, STEP_AT[i], 0.4, { opacity: [0, 1], y: [12, 0] }, 'back'));
    back.querySelectorAll('.connector').forEach((line, i) => tween(line, STEP_AT[i + 1] - 0.3, 0.3, { opacity: [0, 1], scale: [0, 1] }, 'out'));
    tween(flip, 7.4, 0.7, { rotateY: 360 }, 'inOut');
    // It settles back into its place, and the camera steps back to the sidebar
    tween(flip, 8.15, 0.4, { scale: S }, 'inOut');
    cam(8.15, 0.8, ...SIDE);
  },
};

// 3. Transparency (13.5 s): AiDA opens on Navigators › Discharge and works (its loading view), its
// cards come in, the list scrolls to the Discharge plan, the camera closes in on its source link, the
// nurse clicks it, and the note it came from opens in the EHR: a line runs from the link to the note,
// and the note is circled (the reel's Scene 10).
DEMOS.transparency = {
  title: 'Transparency',
  shots: ['hunt-navigators', 'nav', 'source-0', 'source'],
  duration: 13.6,
  build() {
    // The Navigators page, before AiDA opens
    show(0, 'hunt-navigators', 0);
    cam(0, 0, ...SIDE);
    // AiDA slides in (with the EHR's strip at its left edge, as in the reel's Scene 04), on its loading view
    const OPEN = 0.6;
    const SLIDE = 0.6;
    const READY = 4.0; // AiDA's cards come in
    const DONE = READY + 1.0;
    const sliding = el(screen, 'a', { left: 0, top: 0, width: 1920, height: 1080, zIndex: 12 });
    during(sliding, OPEN, DONE);
    tween(sliding, OPEN, SLIDE, { x: [660, 0] }, 'out');
    const loading = crop('loading', rect(1269, 61, 651, 1019), { parent: sliding });
    tween(loading, 0, 0, { opacity: [1, 1] });
    // the page reflows beside it (only its right edge is in view)
    show(OPEN + SLIDE, 'nav', 0.25);
    // AiDA's loading animation (styles.css .loading-orbits), redrawn from the component's images over
    // the still: a large glow, and a small one orbiting it every 3.8 s (as in the reel)
    const ASSETS = '/sidebar/component/assets/';
    const ORB = [1586, 343];
    el(sliding, 'a', { left: ORB[0] - 126, top: 226, width: 252, height: 230, background: SIDEBAR_BG });
    const orbs = el(sliding, 'a', { left: 0, top: 0 });
    el(orbs, 'a orb-img', { left: ORB[0] - 62.2, top: ORB[1] - 62.2, width: 124.4, height: 124.4 }, `<img src="${ASSETS}6e5bb048-68d1-40b1-a004-858d60cade3c.svg" alt="">`);
    const small = el(orbs, 'a orb-img', { left: 0, top: 0, width: 76.8, height: 76.8 }, `<img src="${ASSETS}e6144c30-3a00-409f-9946-b7c60fd3c269.svg" alt="">`);
    const opened = T(OPEN);
    hooks.push((t) => {
      const angle = ((45 + ((t - opened) / 3.8) * 360) * Math.PI) / 180; // at the component's own speed
      small.style.transform = `translate(${ORB[0] + Math.cos(angle) * 82.3 - 38.4}px, ${ORB[1] + Math.sin(angle) * 82.3 - 38.4}px)`;
    });
    tween(orbs, READY, 0.3, { opacity: [1, 0] });
    shimmer(OPEN + SLIDE, READY, rect(1470, 455, 240, 36));
    // The cards: the header finds the patient and the stage, and the Discharge cards rise in
    const header = crop('nav', rect(1286, 112, 634, 112), { z: 13 });
    fadeIn(header, READY, 0.3);
    fadeOut(header, DONE, 0);
    newCards(READY, 'nav', DONE);
    // The list scrolls down to the Discharge plan (the reel's Scene 10 scroll)
    fadeIn(cursor, DONE + 0.2, 0.2);
    cursorTo(DONE + 0.2, [1660, 860], 0);
    scrollThrough(DONE + 0.5, 0.8, ['nav', 'source-0'], [0, 570]);
    // Closer in on its source link, and the nurse clicks it
    const LINK = R('source-link');
    const [lx, ly] = center('source-link');
    cam(7.0, 1.0, lx + 60, ly, 2.8);
    cursorTo(7.3, [lx, ly + 2], 0.6);
    highlight(7.6, 8.9, LINK, 6);
    clickAt(8.6);
    show(8.7, 'source', 0.25);
    fadeOut(cursor, 9.0, 0.2);
    // Out wide enough to see the link and the note it opened: a line from one to the other, and the
    // note circled
    const NOTE = R('source-record');
    cam(9.0, 1.1, 1050, 540, 1.13);
    const from = [LINK.x - 10, ly];
    const to = [NOTE.x + NOTE.w + 22, NOTE.y + NOTE.h / 2];
    const line = el(screen, 'a link-line', { zIndex: 19 }, `<svg width="1920" height="1080"><path d="M${from[0]} ${from[1]} C ${from[0] - 120} ${from[1]}, ${to[0] + 140} ${to[1]}, ${to[0]} ${to[1]}" pathLength="100"/></svg>`);
    const path = line.querySelector('path');
    tween(path, 10.1, 0.7, { strokeDashoffset: [100, 0] }, 'inOut');
    fadeOut(line, this.duration, 0);
    circleAround(10.8, this.duration, NOTE);
  },
};

// A hand-drawn circle around a page rect, drawing itself in (the reel's Scene 11)
function circleAround(t, off, r) {
  const [w, h] = [r.w + 36, r.h + 22];
  const N = 56;
  const points = Array.from({ length: N + 1 }, (_, k) => {
    const a = Math.PI * 1.1 + (k / N) * Math.PI * 2.12;
    const shrink = 1 - 0.07 * (k / N);
    return `${(w / 2 + Math.cos(a) * (w / 2 - 3) * shrink).toFixed(1)},${(h / 2 + Math.sin(a) * (h / 2 - 3) * shrink + (k / N) * 2).toFixed(1)}`;
  });
  const node = el(screen, 'a hand-circle', { left: r.x - 18, top: r.y - 11, width: w, height: h, zIndex: 18 }, `<svg width="${w}" height="${h}"><path pathLength="1" d="M${points.join(' L')}"/></svg>`);
  const path = node.querySelector('path');
  during(node, t, off);
  const at = T(t);
  hooks.push((now) => { path.style.strokeDashoffset = 1 - EASE.inOut(Math.min(1, Math.max(0, (now - at) / (0.5 * PACE)))); });
}

// 4. User control (7.5 s): the nurse opens a card's menu (Discharge Tasks), the camera closes in on it,
// Pin, and as the camera steps back the card moves up to the top (the reel's Scene 11).
DEMOS.control = {
  title: 'User control',
  shots: ['call-0', 'call-pinned'],
  duration: 7.6,
  build() {
    show(0, 'call-0', 0);
    cam(0, 0, ...SIDE);
    const CARD = R('call-card');
    // The card's menu
    fadeIn(cursor, 0.4, 0.2);
    cursorTo(0.4, [1600, 960], 0);
    cursorTo(0.55, center('call-menu'), 0.65);
    clickAt(1.35);
    const MENU = rect(1690, 745, 214, 135); // the card's menu, open, in the menu capture
    const menu = crop('call-menu', MENU, { z: 8 });
    fadeIn(menu, 1.4, 0.15);
    // Closer in on the menu, and Pin
    cam(1.6, 0.8, MENU.x + MENU.w / 2, MENU.y + MENU.h / 2, 2.9);
    cursorTo(2.55, center('call-pin'), 0.4);
    highlight(2.75, 3.5, R('call-pin'), 5);
    clickAt(3.15);
    fadeOut(menu, 3.25, 0.15);
    fadeOut(cursor, 3.3, 0.2);
    // Back out, and the card pops up to the top as MD Notes makes room below it
    cam(3.4, 0.8, ...SIDE);
    const MOVE = 3.95;
    const LIST = rect(1286, 285, 634, 735);
    const list = el(screen, 'a clip list-cover', { left: LIST.x, top: LIST.y, width: LIST.w, height: LIST.h, zIndex: 9 });
    during(list, MOVE, MOVE + 0.75);
    const OTHER = R('call-other');
    const other = crop('call-0', OTHER, { parent: list, origin: [LIST.x, LIST.y], className: 'card-shape' });
    tween(other, 0, 0, { opacity: [1, 1] });
    tween(other, MOVE, 0.6, { y: R('pinned-other').y - OTHER.y }, 'inOut');
    const PINNED = R('pinned-card');
    const moving = crop('call-pinned', PINNED, { parent: list, origin: [LIST.x, LIST.y], className: 'card-shape' });
    tween(moving, MOVE, 0.65, { opacity: [1, 1], y: [CARD.y - PINNED.y, 0] }, 'inOut');
    tween(moving, MOVE, 0.3, { scale: [1, 1.03] }, 'out');
    tween(moving, MOVE + 0.3, 0.35, { scale: 1 }, 'inOut');
    show(MOVE, 'call-pinned', 0);
    // Its new pin badge bounces so the change can't be missed
    const BADGE = rect(PINNED.x + (R('call-menu').x - CARD.x) - 4, PINNED.y + (R('call-menu').y - CARD.y) - 4, 40, 40);
    const badge = crop('call-pinned', BADGE, { z: 16 });
    tween(badge, MOVE + 0.7, 0.01, { opacity: [0, 1] });
    tween(badge, MOVE + 0.7, 0.25, { scale: [1, 2.4] }, 'out');
    tween(badge, MOVE + 0.95, 0.5, { scale: 1 }, 'out');
    fadeOut(badge, MOVE + 1.6, 0.2);
    highlight(MOVE + 0.75, MOVE + 3.2, PINNED, 4);
  },
};

// ---------- Playback ----------

// The four clips play in a row, each followed by GAP seconds of black, so one recording holds them all
// with a clear cut between them
const GAP = 1.5;
const NAMES = Object.keys(DEMOS);
const black = el(stage, 'a', { left: 0, top: 0, width: W, height: H, zIndex: 200, background: '#000' });
hide(black);
await loadShots([...new Set(NAMES.flatMap((name) => DEMOS[name].shots))]);
const CLIPS = [];
let start = 0;
for (const name of NAMES) {
  SHIFT = start;
  DEMOS[name].build();
  SHIFT = 0;
  const duration = DEMOS[name].duration * PACE;
  CLIPS.push({ name, title: DEMOS[name].title, start, duration });
  const end = start + duration;
  // (tween takes written times, so these timeline times are given unpaced)
  tween(black, end / PACE, 0, { opacity: [1, 1] });
  tween(black, (end + GAP) / PACE, 0, { opacity: [0, 0] });
  start = end + GAP;
}
const LENGTH = start;

const params = new URLSearchParams(location.search);
document.body.classList.toggle('export', params.has('export'));
let now = Math.min(LENGTH, Math.max(0, Number(params.get('t')) || 0));
let playing = false;
let lastFrame = performance.now();
const hint = document.getElementById('hint');

function fit() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${(innerHeight - H * scale) / 2}px) scale(${scale})`;
}
function updateHint() {
  const i = CLIPS.findLastIndex((clip) => clip.start <= now);
  const clip = CLIPS[i];
  hint.textContent = now >= LENGTH
    ? 'End · R to replay'
    : `${i + 1}. ${clip.title} · ${(now - clip.start).toFixed(1)} s · Space to ${now > 0 ? 'resume' : 'play'} · R to restart · 1–4 jump to a clip`;
  hint.classList.toggle('hidden', playing);
  document.body.classList.toggle('recording', playing);
}
function frame(ms) {
  if (playing) {
    now = Math.min(LENGTH, now + (ms - lastFrame) / 1000);
    if (now >= LENGTH) {
      playing = false;
      updateHint();
    }
  }
  lastFrame = ms;
  render(now);
  requestAnimationFrame(frame);
}
function seek(t) {
  now = t;
  render(now);
  updateHint();
}
addEventListener('keydown', (event) => {
  if (event.key === ' ') {
    event.preventDefault();
    if (now >= LENGTH) now = 0;
    playing = !playing;
    updateHint();
  } else if (event.key === 'r' || event.key === 'R') {
    seek(0);
  } else if (CLIPS[Number(event.key) - 1]) {
    seek(CLIPS[Number(event.key) - 1].start);
  }
});
addEventListener('resize', fit);
// For export.mjs: where each clip is on the timeline, and a way to draw time t
window.__demo = { clips: CLIPS, seek: (t) => { now = t; render(t); } };

fit();
render(now);
updateHint();
await document.fonts.ready;
requestAnimationFrame(frame);
