// AiDA sizzle reel: a 60-second, fully 2D motion-graphics piece, drawn from scratch on a 1920×1080
// stage. Space plays and pauses, R restarts, ← → jump between scenes, ?t=34 opens at 34 seconds.
//
// Everything is on one seekable timeline: `tween` registers a property change at an absolute time,
// and `render(t)` works out every element's state at time t. Sounds are `cue`s on the same timeline,
// synthesized with Web Audio, so pausing, seeking and replaying always line up.

// ---------- Timeline ----------

const DURATION = 60;
// Where each scene starts, for ← and →
const SCENES = [0, 6, 15, 24, 28, 40, 52];

const tracks = new Map(); // element → property → segments, in time order
const BASE = { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 };
const TRANSFORM = ['x', 'y', 'scale', 'rotate'];
const EASE = {
  linear: (p) => p,
  in: (p) => p ** 3,
  out: (p) => 1 - (1 - p) ** 3,
  inOut: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p) => 1 + 2.6 * (p - 1) ** 3 + 1.6 * (p - 1) ** 2,
};

// Animates `props` of `node` from time t over dur seconds. A value is either the target (starting
// from where the previous tween of that property ended) or [from, to].
function tween(node, t, dur, props, ease = 'out') {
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
const fadeIn = (node, t, dur = 0.5) => tween(node, t, dur, { opacity: [0, 1] });
const fadeOut = (node, t, dur = 0.5) => tween(node, t, dur, { opacity: 0 });
// Rises into place
const rise = (node, t, dist = 40, dur = 0.7) => tween(node, t, dur, { opacity: [0, 1], y: [dist, 0] });

function valueAt(list, t) {
  if (t <= list[0].t0) return list[0].a;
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
      node.style.transform = `translate(${v.x ?? 0}px, ${v.y ?? 0}px) rotate(${v.rotate ?? 0}deg) scale(${v.scale ?? 1})`;
    }
    for (const [prop, value] of Object.entries(v)) {
      if (prop === 'opacity') {
        node.style.opacity = value;
        node.style.visibility = value < 0.002 ? 'hidden' : '';
      } else if (!TRANSFORM.includes(prop)) node.style[prop] = `${value}px`;
    }
  }
}

// ---------- Building the stage ----------

const stage = document.getElementById('stage');
function el(parent, className, style = {}, html = '') {
  const node = document.createElement('div');
  node.className = className;
  for (const [key, value] of Object.entries(style)) node.style[key] = typeof value === 'number' ? `${value}px` : value;
  node.innerHTML = html;
  parent.append(node);
  return node;
}
const layer = (parent = stage) => el(parent, 'layer');

const LOGO = '/sidebar/component/assets/ehr-logo-546-2882.png';
// The aida component's category colors: ink and corner glow
const CATEGORY = {
  background: { label: 'Background', c: '#DE4690', g: '#FFE5F3' },
  clinical: { label: 'Clinical', c: '#175190', g: '#D5E9FF' },
  care: { label: 'Care', c: '#566B32', g: '#E5F8BF' },
  education: { label: 'Education', c: '#B65537', g: '#FFE9D7' },
};
const icon = (paths, viewBox = '0 0 24 24', width = 2) =>
  `<svg viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const ICONS = {
  map: icon('<path d="M6 14l16-6 20 6 16-6v42l-16 6-20-6-16 6z"/><path d="M22 8v42M42 14v42"/><path d="M11 32c4-6 8 2 12-2s6 8 10 4 8 2 13-5" stroke-dasharray="3 5"/>', '0 0 64 64', 3.5),
  chip: icon('<rect x="16" y="16" width="32" height="32" rx="4"/><circle cx="32" cy="32" r="7"/><path d="M24 6v10M32 6v10M40 6v10M24 48v10M32 48v10M40 48v10M6 24h10M6 32h10M6 40h10M48 24h10M48 32h10M48 40h10"/>', '0 0 64 64', 3.5),
  thumbsDown: icon('<path d="M22 8h24a5 5 0 0 1 5 4l4 20a5 5 0 0 1-5 6H37l2 10a6 6 0 0 1-11 3L22 38z"/><rect x="8" y="8" width="14" height="30" rx="3"/>', '0 0 64 64', 3.5),
  stack: icon('<rect x="4" y="9" width="16" height="11" rx="3"/><path d="M7 5.5h10"/>'),
  freeze: icon('<path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
  add: icon('<path d="M12 5v14M5 12h14"/>', '0 0 24 24', 2.6),
  pin: icon('<path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v8"/>', '0 0 24 24', 2.4),
  cursor: '<svg viewBox="0 0 28 28"><path d="M3 2l20 11-9 2-4 9z" fill="#fff" stroke="#1d1b26" stroke-width="2" stroke-linejoin="round"/></svg>',
};

// Anne Brooks is the demo's fictional patient; these are her discharge-day facts from the EHR seed.
// `tab`: the EHR tab the fact is found on; `card`/`line`: where it lands in the AiDA sidebar.
const TABS = ['Summary', 'Notes', 'Orders', 'Chart Review', 'Results', 'MAR', 'Flowsheets', 'Education', 'Discharge'];
const FACTS = [
  { tab: 1, cat: 'background', text: 'Lives alone, bedroom upstairs', card: 0, line: 0 },
  { tab: 2, cat: 'care', text: 'Front-wheeled walker to bedside', card: 2, line: 0 },
  { tab: 3, cat: 'clinical', text: 'Hemoglobin 10.4, down from 12.1', card: 1, line: 0 },
  { tab: 5, cat: 'education', text: 'Enoxaparin injections: teach-back', card: 3, line: 0 },
  { tab: 6, cat: 'clinical', text: 'High fall risk, Morse 75', card: 1, line: 1 },
  { tab: 8, cat: 'care', text: 'Home health PT, OT, RN from 11/2', card: 2, line: 1 },
  { tab: 0, cat: 'background', text: 'Daughter Karen is health care proxy', card: 0, line: 1 },
  { tab: 7, cat: 'education', text: 'Hip precautions: reinforce', card: 3, line: 1 },
];
const CARDS = [
  { cat: 'background', title: 'Home & support', src: 'Notes' },
  { cat: 'clinical', title: 'Watch list', src: 'Labs' },
  { cat: 'care', title: 'Going home', src: 'Orders' },
  { cat: 'education', title: 'Teaching', src: 'MAR' },
];
// Where each chip lands when the EHR scatters it: x, y, tilt
const SCATTER = [[70, 90, -6], [1330, 70, 5], [30, 280, 4], [1370, 250, -4], [80, 860, 7], [1330, 850, -5], [620, 30, 3], [720, 900, -3]];

// Where AiDA finds each chip on the smaller EHR in scene 5
const FOUND = [[140, 300, -4], [700, 280, 3], [180, 450, 2], [720, 430, -3], [150, 610, 4], [690, 590, -2], [200, 760, -3], [740, 750, 3]];

// ---------- Audio ----------

let ctx = null;
let bus = null;
let noise = null;
const cues = [];
const cue = (t, play) => cues.push({ t, play });
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

function startAudio() {
  if (ctx) return;
  ctx = new AudioContext();
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}
// A fresh output for each play or seek, so sounds already scheduled are cut off
function newBus() {
  if (!ctx) return;
  if (bus) {
    const old = bus;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(() => old.disconnect(), 400);
  }
  bus = ctx.createGain();
  bus.gain.value = 0.9;
  bus.connect(ctx.destination);
}
function envelope(at, peak, attack, release) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  gain.connect(bus);
  return gain;
}
function noiseSource(at, seconds) {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.start(at, Math.random(), seconds);
  return source;
}
const sfx = {
  kick(at) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(130, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.14);
    osc.connect(envelope(at, 0.5, 0.005, 0.3));
    osc.start(at);
    osc.stop(at + 0.4);
  },
  hat(at) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7500;
    noiseSource(at, 0.06).connect(filter).connect(envelope(at, 0.06, 0.002, 0.05));
  },
  pad(at, notes, seconds, level = 0.022) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.8);
    gain.gain.setValueAtTime(level, at + seconds - 1);
    gain.gain.linearRampToValueAtTime(0.0001, at + seconds + 0.4);
    filter.connect(gain).connect(bus);
    for (const note of notes) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = mtof(note);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(at);
        osc.stop(at + seconds + 0.5);
      }
    }
  },
  // A mouse click: a sharp press, then a softer release
  click(at) {
    for (const [offset, volume, frequency] of [[0, 0.9, 3400], [0.075, 0.45, 2600]]) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 1.4;
      noiseSource(at + offset, 0.03).connect(filter).connect(envelope(at + offset, volume, 0.001, 0.025));
    }
  },
  // A swish of air: noise swept up then down through a band-pass filter
  swish(at, volume = 0.22) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(400, at);
    filter.frequency.exponentialRampToValueAtTime(2600, at + 0.2);
    filter.frequency.exponentialRampToValueAtTime(600, at + 0.45);
    noiseSource(at, 0.5).connect(filter).connect(envelope(at, volume, 0.15, 0.3));
  },
  // A low lock as a card docks
  lock(at) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(190, at);
    osc.frequency.exponentialRampToValueAtTime(90, at + 0.09);
    osc.connect(envelope(at, 0.3, 0.003, 0.14));
    osc.start(at);
    osc.stop(at + 0.2);
  },
  pop(at, pitch = 620) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, at);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.5, at + 0.07);
    osc.connect(envelope(at, 0.14, 0.004, 0.12));
    osc.start(at);
    osc.stop(at + 0.2);
  },
  chime(at) {
    [76, 83, 88].forEach((note, i) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = mtof(note);
      osc.connect(envelope(at + i * 0.06, 0.09, 0.01, 1.8));
      osc.start(at + i * 0.06);
      osc.stop(at + 2.2);
    });
  },
  // Rising noise into a reveal
  riser(at, seconds) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(300, at);
    filter.frequency.exponentialRampToValueAtTime(6000, at + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.3, at + seconds);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds + 0.08);
    gain.connect(bus);
    noiseSource(at, seconds + 0.1).connect(filter).connect(gain);
  },
};

// The music bed: 100 bpm, a four-chord pad every two bars, a kick from scene 2, offbeat hats from
// scene 3, a drop before the reveal and a final chord under the close
function music() {
  const beat = 0.6;
  const chords = [[53, 57, 60, 64], [48, 55, 60, 64], [45, 57, 60, 64], [43, 55, 59, 62]];
  for (let i = 0; i * 4.8 < 52; i++) cue(i * 4.8, (at) => sfx.pad(at, chords[i % 4], 5));
  cue(52.8, (at) => sfx.pad(at, [48, 55, 60, 64, 67, 74], 7, 0.026));
  for (let t = 6; t < 52; t += beat) {
    if (t > 22.7 && t < 24) continue;
    cue(t, (at) => sfx.kick(at));
    if (t >= 15 && !(t > 22 && t < 24)) cue(t + beat / 2, (at) => sfx.hat(at));
  }
  cue(22.6, (at) => sfx.riser(at, 1.4));
}

// ---------- Cursor ----------

const cursor = el(stage, 'a cursor');
const cursorIn = el(cursor, 'cursor-in', {}, ICONS.cursor);
let cursorAt = [1200, 760];
function cursorTo(t, x, y, dur = 0.45) {
  tween(cursor, t, dur, { x: [cursorAt[0], x], y: [cursorAt[1], y] }, 'inOut');
  cursorAt = [x, y];
}
function clickAt(t) {
  tween(cursorIn, t, 0.07, { scale: [1, 0.82] });
  tween(cursorIn, t + 0.07, 0.14, { scale: 1 });
  const ripple = el(stage, 'a ripple', { left: cursorAt[0] - 40, top: cursorAt[1] - 40 });
  tween(ripple, 0, 0, { opacity: [0, 0] });
  tween(ripple, t, 0.45, { opacity: [0.9, 0], scale: [0.3, 1.3] });
  cue(t, (at) => sfx.click(at));
}
tween(cursor, 0, 0, { opacity: [0, 0] });

// ---------- Scene 1: Discharge day (0–6 s) ----------

function sceneDischargeDay() {
  const s1 = layer();
  // A flat illustrated nurse at a workstation, with a clock that runs too fast
  const art = el(s1, 'a', { left: 170, top: 190, width: 720, height: 720 }, `
    <svg viewBox="0 0 700 700" width="720" height="720">
      <circle cx="340" cy="370" r="300" fill="#ece3ff"/>
      <rect x="128" y="372" width="44" height="210" rx="22" fill="#cdbdea"/>
      <rect x="60" y="520" width="590" height="24" rx="12" fill="#3b3a48"/>
      <rect x="110" y="544" width="16" height="120" rx="8" fill="#3b3a48"/>
      <rect x="586" y="544" width="16" height="120" rx="8" fill="#3b3a48"/>
      <rect x="380" y="296" width="236" height="166" rx="16" fill="#3b3a48"/>
      <rect x="393" y="309" width="210" height="124" rx="7" fill="#fff"/>
      <rect x="408" y="324" width="90" height="10" rx="5" fill="#7500c0"/>
      <rect x="408" y="346" width="170" height="8" rx="4" fill="#dcd8e6"/>
      <rect x="408" y="364" width="140" height="8" rx="4" fill="#dcd8e6"/>
      <rect x="408" y="382" width="160" height="8" rx="4" fill="#dcd8e6"/>
      <rect x="408" y="400" width="110" height="8" rx="4" fill="#dcd8e6"/>
      <rect x="485" y="462" width="26" height="50" fill="#3b3a48"/>
      <rect x="452" y="508" width="92" height="12" rx="6" fill="#3b3a48"/>
      <rect x="360" y="503" width="118" height="12" rx="5" fill="#9a98aa"/>
      <path d="M150 542 C150 430 180 384 240 384 C302 384 326 430 326 542 Z" fill="#7a2bc4"/>
      <path d="M222 384 L240 420 L258 384 Z" fill="#5d1c9c"/>
      <rect x="226" y="338" width="30" height="52" rx="12" fill="#e8b48f"/>
      <circle cx="248" cy="298" r="56" fill="#e8b48f"/>
      <circle cx="196" cy="262" r="30" fill="#3a2a2a"/>
      <path d="M192 306 C186 240 244 222 288 250 C304 262 306 280 303 292 C272 268 232 276 210 330 Z" fill="#3a2a2a"/>
      <circle cx="284" cy="298" r="4.5" fill="#2a2a2a"/>
      <path d="M290 322 q8 5 14 0" stroke="#b5795a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M214 392 C206 440 236 470 262 452" stroke="#2a2a2a" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="264" cy="450" r="9" fill="#9a98aa"/>
      <path d="M296 416 L330 452" stroke="#7a2bc4" stroke-width="36" stroke-linecap="round"/>
      <path d="M330 452 L408 500" stroke="#e8b48f" stroke-width="24" stroke-linecap="round"/>
      <rect x="168" y="440" width="34" height="44" rx="5" fill="#fff"/>
      <rect x="174" y="450" width="22" height="5" rx="2" fill="#7500c0"/>
      <circle cx="575" cy="140" r="62" fill="#fff" stroke="#3b3a48" stroke-width="7"/>
      <circle cx="575" cy="140" r="6" fill="#3b3a48"/>
      <line class="hour" x1="575" y1="140" x2="575" y2="108" stroke="#3b3a48" stroke-width="7" stroke-linecap="round"/>
      <line class="minute" x1="575" y1="140" x2="575" y2="94" stroke="#7500c0" stroke-width="5" stroke-linecap="round"/>
    </svg>`);
  for (const [hand, turn] of [['.hour', 90], ['.minute', 1080]]) {
    const node = art.querySelector(hand);
    node.style.transformOrigin = '575px 140px';
    tween(node, 0, 6, { rotate: [0, turn] }, 'in');
  }
  tween(art, 0, 0.9, { opacity: [0, 1], x: [-60, 0] });

  const text = el(s1, 'a s1-text');
  const kicker = el(text, 'kicker', { top: 0 }, 'Saturday 10/31 · 4 West · 07:00');
  const title = el(text, 'h s1-title', {}, 'Discharge day<span class="purple">.</span>');
  const line = el(text, 's1-line', {}, 'Anne Brooks is going home.');
  const line2 = el(text, 's1-line2', {}, 'First, her nurse needs the whole picture.');
  rise(kicker, 0.3, 20);
  rise(title, 0.5, 50, 0.8);
  rise(line, 2.0, 30);
  rise(line2, 3.4, 30);
  cue(0.5, (at) => sfx.pop(at, 520));
  tween(s1, 5.5, 0.5, { opacity: 0, x: -120 }, 'in');
}

// ---------- Scene 2: The hunt (6–15 s) ----------

let ehr;
const chips = [];
const HOME = [760, 470]; // where a chip appears inside the EHR page
const tabCenter = (i) => [210 + 24 + i * 150 + 75, 110 + 146 + 28];

function sceneHunt() {
  ehr = el(stage, 'a ehr');
  el(ehr, 'a ehr-bar', {}, '<i></i><i></i><i></i><span>HOSPITAL EHR</span>');
  el(ehr, 'a ehr-banner', {}, '<b>Brooks, Anne</b><small>79 y · F · MRN 00482913 · 4 West, Rm 412A · Allergies: penicillin, codeine · DNR/DNI</small>');
  const tabs = el(ehr, 'a ehr-tabs');
  TABS.forEach((name, i) => el(tabs, 'a ehr-tab', { left: 24 + i * 150 }, name));
  const underline = el(tabs, 'a ehr-underline');
  const body = el(ehr, 'a ehr-body');
  const nav = el(body, 'a ehr-nav');
  for (let i = 0; i < 9; i++) el(nav, `a sk${i % 3 ? '' : ' dark'}`, { left: 28, top: 36 + i * 58, width: 150 + ((i * 37) % 50) });
  for (let i = 0; i < 12; i++) {
    const top = 40 + i * 50;
    el(body, `a sk${i % 4 ? '' : ' dark'}`, { left: 300, top, width: 260 + ((i * 131) % 420) });
    el(body, 'a sk', { left: 1060, top, width: 120 + ((i * 53) % 220) });
  }
  tween(ehr, 5.8, 0.7, { opacity: [0, 1], x: [0, 0], y: [40, 0], scale: [0.96, 1] });

  const dim = el(stage, 'a ehr-dim');
  const caption = el(stage, 'a h caption', {}, 'Everything she needs is<br><span class="purple">scattered across the EHR.</span>');
  fadeIn(dim, 13.0, 0.5);
  rise(caption, 13.2, 40, 0.7);
  fadeOut(dim, 14.5, 0.5);
  fadeOut(caption, 14.4, 0.4);
  fadeOut(ehr, 14.5, 0.5);

  const chipLayer = layer();
  chipLayer.style.zIndex = 50;
  const mark = el(chipLayer, 'a mark', { left: HOME[0] - 14, top: HOME[1] - 14 });
  tween(mark, 0, 0, { opacity: [0, 0] });
  FACTS.forEach((fact) => {
    const cat = CATEGORY[fact.cat];
    const chip = el(chipLayer, 'a chip', { left: HOME[0], top: HOME[1] }, `<div class="cat">${cat.label}</div><div class="txt">${fact.text}</div>`);
    chip.style.setProperty('--c', cat.c);
    chip.style.setProperty('--g', cat.g);
    chips.push(chip);
  });

  // The nurse clicks from tab to tab, faster and faster; each tab gives up one fact
  fadeIn(cursor, 6.5, 0.3);
  const gaps = [1.0, 0.9, 0.8, 0.7, 0.62, 0.55, 0.5, 0.5];
  let t = 7.0;
  FACTS.forEach((fact, i) => {
    const [x, y] = tabCenter(fact.tab);
    cursorTo(t, x - 20, y - 6, 0.32);
    clickAt(t + 0.32);
    tween(underline, t + 0.34, 0.2, { x: fact.tab * 150 }, 'inOut');
    tween(body, t + 0.34, 0.06, { opacity: 0.2 });
    tween(body, t + 0.4, 0.2, { opacity: 1 });
    const chip = chips[i];
    tween(chip, t + 0.45, 0.25, { opacity: [0, 1], scale: [0.9, 1] }, 'back');
    tween(mark, t + 0.5, 0.15, { opacity: [0, 1], scale: [1.15, 1] });
    tween(mark, t + 0.8, 0.12, { opacity: 0 });
    const [sx, sy, tilt] = SCATTER[i];
    tween(chip, t + 0.8, 0.55, { x: [0, sx - HOME[0]], y: [0, sy - HOME[1]], rotate: [0, tilt] }, 'inOut');
    cue(t + 0.8, (at) => sfx.swish(at, 0.16));
    t += gaps[i];
  });
  cursorTo(t + 0.4, 1240, 860, 0.6);
  fadeOut(cursor, t + 0.6, 0.3);
  chips.forEach((chip) => fadeOut(chip, 14.5, 0.4));
}

// ---------- Scene 3: What nurses told us (15–24 s) ----------

function sceneResearch() {
  const s3 = layer();
  tween(s3, 0, 0, { opacity: [0, 0] });
  fadeIn(s3, 15.0, 0.3);
  rise(el(s3, 'a kicker s3-kicker', {}, 'What we heard in UX research'), 15.1, 20);
  rise(el(s3, 'a h s3-title', {}, 'We asked nurses what gets in the way.'), 15.3, 30);
  const findings = [
    [ICONS.map, 'Scattered<br>information', 'Critical information is stored across many EHR tabs. Pulling it together takes time.'],
    [ICONS.chip, 'AI<br>overstep', 'AI that overrides clinical judgment gets pushed away. Nurses try tools they can choose to use.'],
    [ICONS.thumbsDown, 'Trust<br>violation', 'Information that is wrong again and again gets ignored. Alert fatigue is already a major issue.'],
  ];
  const inners = [];
  const rings = [];
  findings.forEach(([svg, title, body], i) => {
    const tile = el(s3, 'a tile', { left: 150 + i * 560 });
    const ring = el(tile, 'a tile-ring');
    const inner = el(tile, 'tile-in', {}, `${svg}<h2>${title}</h2><p>${body}</p>`);
    tween(tile, 16.0 + i * 0.5, 0.7, { opacity: [0, 1], y: [80, 0], scale: [0.92, 1] }, 'back');
    cue(16.0 + i * 0.5, (at) => sfx.pop(at, 520 + i * 120));
    tween(ring, 0, 0, { opacity: [0, 0] });
    inners.push(inner);
    rings.push(ring);
  });
  // Each finding in turn, the others dimmed
  [17.9, 19.9, 21.9].forEach((t, focus) => {
    inners.forEach((inner, i) => tween(inner, t, 0.4, { opacity: i === focus ? 1 : 0.32 }));
    rings.forEach((ring, i) => tween(ring, t, 0.4, { opacity: i === focus ? 1 : 0 }));
  });
  tween(s3, 25, 0, { opacity: 0 });
}

// ---------- Scene 4: Meet AiDA (24–28 s) ----------

function brandLockup(parent, t, cx, cy) {
  const disc = el(parent, 'a disc', { left: cx - 330, top: cy - 125, width: 250, height: 250 }, `<img src="${LOGO}" alt="">`);
  const word = el(parent, 'a h wordmark', { left: cx - 40, top: cy - 112 }, 'AiDA');
  tween(disc, t, 0.7, { opacity: [0, 1], scale: [0.4, 1], rotate: [-20, 0] }, 'back');
  tween(word, t + 0.35, 0.6, { opacity: [0, 1], x: [-40, 0] });
  cue(t + 0.1, (at) => sfx.chime(at));
}

function sceneMeetAida() {
  const s4 = layer();
  s4.style.zIndex = 40;
  const wipe = el(s4, 'a wipe', { left: 960 - 1150, top: 540 - 1150, width: 2300, height: 2300 });
  tween(wipe, 24.0, 0.7, { scale: [0, 1] }, 'inOut');
  cue(24.0, (at) => sfx.swish(at, 0.3));
  const group = layer(s4);
  brandLockup(group, 24.5, 960, 420);
  rise(el(group, 'a tagline', { top: 640 }, 'What you need, right now.<br><span class="on-purple">From across the EHR.</span>'), 25.5, 30);
  tween(group, 27.3, 0.5, { opacity: 0, y: -40 }, 'in');
  fadeOut(wipe, 27.5, 0.6);
}

// ---------- Scene 5: How it works (28–40 s) ----------

const SIDE = { x: 1280, y: 60 };
const CARD_TOP = 136;
const CARD_STEP = 186;
let side;
let cards = [];

function sceneHowItWorks() {
  // The EHR comes back, smaller, on the left
  tween(ehr, 27.9, 0, { scale: [0.72, 0.72], x: [-320, -320], y: [0, 0] });
  tween(ehr, 28.0, 0.6, { opacity: [0, 1] });

  const s5 = layer();
  const title = el(s5, 'a h s5-title', {}, 'AiDA brings the chart <span class="purple">to you.</span>');
  const sub = el(s5, 'a s5-sub', {}, 'It works out where Anne is in her stay, then pulls what matters right now from across the EHR.');
  rise(title, 28.8, 30);
  rise(sub, 33.8, 20);
  fadeOut(s5, 39.6, 0.4);

  // The sidebar slides in
  side = el(stage, 'a side');
  side.style.zIndex = 30;
  tween(side, 28.4, 0.9, { opacity: [0, 1], x: [700, 0] }, 'inOut');
  cue(28.4, (at) => sfx.swish(at, 0.25));
  const head = el(side, 'a side-head', {}, '<b>Anne Brooks</b><small>MRN 00482913 · 79 y · F</small>');
  const stages = ['Admitted', 'Treating', 'Planning', 'Ready'];
  stages.forEach((name, i) => {
    const t = 29.6 + i * 0.4;
    const label = el(head, 'a stage-label', {}, name);
    tween(label, t, 0.2, { opacity: [0, 1] });
    if (i < 3) tween(label, t + 0.4, 0.15, { opacity: 0 });
    el(head, 'a dot', { left: 580 - 28 - 12 - (3 - i) * 17 });
    const dot = el(head, 'a dot on', { left: 580 - 28 - 12 - (3 - i) * 17 });
    tween(dot, t, 0.25, { opacity: [0, 1], scale: [0.2, 1] }, 'back');
    cue(t, (at) => sfx.pop(at, 700 + i * 90));
  });

  // The cards, empty until their facts arrive
  cards = CARDS.map((card, i) => {
    const cat = CATEGORY[card.cat];
    const node = el(side, 'a card', { top: CARD_TOP + i * CARD_STEP }, `<div class="cat">${cat.label}</div><h3>${card.title}</h3><div class="a src">${card.src} ↗</div>`);
    node.style.setProperty('--c', cat.c);
    node.style.setProperty('--g', cat.g);
    const lines = [0, 1].map((l) => el(node, 'a line', { top: 92 + l * 36 }, FACTS.find((f) => f.card === i && f.line === l).text));
    return { node, lines };
  });

  // Chips reappear on the EHR, as AiDA finds them, then fly into the sidebar, card by card
  chips.forEach((chip, i) => {
    const [x, y, tilt] = FOUND[i];
    tween(chip, 28.9, 0, { x: x - HOME[0], y: y - HOME[1], rotate: tilt, scale: 0.8 });
    tween(chip, 29.0 + i * 0.12, 0.35, { opacity: [0, 1] });
    cue(29.0 + i * 0.12, (at) => sfx.pop(at, 500 + i * 40));
  });
  const order = FACTS.map((fact, i) => ({ ...fact, i })).sort((p, q) => p.card - q.card || p.line - q.line);
  const scale = 22 / 27;
  order.forEach((fact, n) => {
    const t = 31.0 + n * 0.3;
    const land = t + 0.75;
    const lineX = SIDE.x + 20 + 24;
    const lineY = SIDE.y + CARD_TOP + fact.card * CARD_STEP + 92 + fact.line * 36;
    const chip = chips[fact.i];
    tween(chip, t, 0.75, { x: lineX - 24 * scale - HOME[0], y: lineY - 40 * scale - HOME[1], rotate: 0, scale }, 'inOut');
    tween(chip, land - 0.12, 0.15, { opacity: 0 });
    fadeIn(cards[fact.card].lines[fact.line], land - 0.1, 0.2);
    if (fact.line === 0) tween(cards[fact.card].node, land - 0.35, 0.35, { opacity: [0, 1], scale: [0.95, 1] });
    cue(t, (at) => sfx.swish(at, 0.08));
    cue(land, (at) => sfx.lock(at));
  });
  return head;
}

// ---------- Scene 6: Built on what nurses said (40–52 s) ----------

function beat(t, finding, answer, body) {
  const node = el(stage, 'a beat', {}, `<div class="beat-q"><s>${finding}</s></div><div class="h beat-a">${answer}</div><div class="beat-b">${body}</div>`);
  rise(node, t, 30, 0.6);
  fadeOut(node, t + 3.5, 0.3);
}

function sceneBuiltOnResearch() {
  // One place: the EHR folds into the sidebar
  tween(ehr, 40.0, 0.8, { x: 620, scale: 0.08, opacity: 0 }, 'in');
  cue(40.1, (at) => sfx.swish(at, 0.25));
  beat(40.3, 'Scattered information', 'One place<span class="purple">.</span>', 'Notes, orders, labs, meds and flowsheets, gathered into cards for where Anne is in her stay.');
  cards.forEach(({ node }, i) => {
    tween(node, 41.0 + i * 0.12, 0.2, { scale: 1.03 });
    tween(node, 41.2 + i * 0.12, 0.3, { scale: 1 });
  });

  // You stay in control: Pin, Freeze, Add Card
  beat(44.2, 'AI overstep', 'You stay in control<span class="purple">.</span>', 'AiDA shows information, not recommendations. Use it when you want it: pin what matters, freeze the view, add what you need.');
  const bar = el(side, 'a bar');
  const buttons = [ICONS.stack, ICONS.freeze, ICONS.add].map((svg, i) => el(bar, 'a btn', { left: 580 - 20 - 48 - (2 - i) * 56 }, svg));
  const freezeOn = el(bar, 'a btn on', { left: buttons[1].style.left }, ICONS.freeze);
  tween(freezeOn, 0, 0, { opacity: [0, 0] });
  fadeIn(bar, 28.6, 0.4);
  const btnCenter = (i) => [SIDE.x + 580 - 20 - 24 - (2 - i) * 56, SIDE.y + 888 + 36];

  const watch = cards[1].node;
  const pin = el(watch, 'a pin', {}, `${ICONS.pin}Pinned`);
  tween(pin, 0, 0, { opacity: [0, 0] });
  fadeIn(cursor, 44.2, 0.3);
  cursorTo(44.2, 1100, 700, 0);
  cursorTo(44.4, SIDE.x + 540 - 40, SIDE.y + CARD_TOP + CARD_STEP + 66, 0.5);
  clickAt(44.95);
  tween(pin, 45.0, 0.3, { opacity: [0, 1], scale: [0.6, 1] }, 'back');
  tween(cards[1].node, 45.15, 0.6, { y: -CARD_STEP }, 'inOut');
  tween(cards[0].node, 45.15, 0.6, { y: CARD_STEP }, 'inOut');
  cue(45.15, (at) => sfx.swish(at, 0.12));

  cursorTo(45.9, ...btnCenter(1), 0.5);
  clickAt(46.45);
  fadeIn(freezeOn, 46.5, 0.15);
  const frozen = el(side, 'a frozen', {}, 'Frozen · these cards stay as they are until you unfreeze');
  tween(frozen, 46.55, 0.35, { opacity: [0, 1], y: [-40, 0] });
  const shift = 26;
  tween(cards[0].node, 46.55, 0.35, { y: CARD_STEP + shift });
  tween(cards[1].node, 46.55, 0.35, { y: -CARD_STEP + shift });
  tween(cards[2].node, 46.55, 0.35, { y: shift });
  tween(cards[3].node, 46.55, 0.35, { y: shift });

  cursorTo(46.9, ...btnCenter(2), 0.3);
  clickAt(47.25);
  const popover = el(side, 'a popover', {}, '<b>Add card</b><span>Mobility</span><span>Nutrition</span><span>Social work</span><span>Pain</span>');
  tween(popover, 47.3, 0.3, { opacity: [0, 1], scale: [0.85, 1] }, 'back');
  tween(popover, 47.95, 0.2, { opacity: 0, scale: 0.9 });
  cue(47.3, (at) => sfx.pop(at, 880));

  // Every fact shows its source; updates only when the chart changes
  beat(48.2, 'Trust violation', 'Always sourced<span class="purple">.</span>', 'Each card links back to its record. A card is marked updated only when the chart actually changes.');
  const care = cards[2];
  const careTop = SIDE.y + CARD_TOP + 2 * CARD_STEP + shift;
  const srcX = SIDE.x + 20 + 540 - 24 - 40;
  cursorTo(48.3, srcX, careTop + 30, 0.5);
  clickAt(48.85);
  const connector = el(stage, 'a connector', { right: 1920 - (srcX - 40), top: careTop + 30 });
  tween(connector, 48.9, 0.35, { opacity: [0, 1], width: [0, srcX - 40 - 1100] });
  // Behind the sidebar, so the line leaves the card at its edge
  connector.style.zIndex = 25;
  const record = el(stage, 'a record', { top: careTop - 10 }, '<div class="cat">ORDERS · EQUIPMENT</div><b>DME: front-wheeled walker</b><p>Deliver to bedside before discharge. Ordered by Dr. Raman.</p>');
  record.style.zIndex = 35;
  tween(record, 49.1, 0.5, { opacity: [0, 1], x: [60, 0] });
  cue(49.1, (at) => sfx.swish(at, 0.12));
  cursorTo(49.4, 1520, 880, 0.6);
  fadeOut(cursor, 49.8, 0.3);

  // The home health referral changes in the chart, so its line is marked updated
  const upd = el(care.node, 'a upd', { top: 92 + 36 - 2 });
  upd.style.zIndex = -1;
  const newLine = el(care.node, 'a line', { top: 92 + 36 }, 'Home health confirmed, starts Mon 11/2');
  const tag = el(care.node, 'a upd-tag', { top: 92 + 36 + 6 }, 'Updated');
  const ring = el(side, 'a card-ring', { top: CARD_TOP + 2 * CARD_STEP + shift });
  [upd, newLine, tag, ring].forEach((node) => tween(node, 0, 0, { opacity: [0, 0] }));
  tween(care.lines[1], 50.2, 0.25, { opacity: 0 });
  fadeIn(newLine, 50.3, 0.3);
  fadeIn(upd, 50.2, 0.3);
  fadeIn(tag, 50.4, 0.3);
  fadeIn(ring, 50.2, 0.4);
  cue(50.2, (at) => sfx.pop(at, 990));
  fadeOut(record, 51.6, 0.3);
  fadeOut(connector, 51.6, 0.3);
}

// ---------- Scene 7: Close (52–60 s) ----------

function sceneClose() {
  const s7 = layer();
  s7.style.zIndex = 80;
  const wipe = el(s7, 'a wipe', { left: 1570 - 1700, top: 540 - 1700, width: 3400, height: 3400 });
  tween(wipe, 52.0, 0.8, { scale: [0, 1] }, 'inOut');
  cue(52.0, (at) => sfx.swish(at, 0.3));
  const group = layer(s7);
  brandLockup(group, 52.7, 960, 400);
  rise(el(group, 'a close-line', {}, 'Designing for nurses in clinical discharge.'), 53.6, 30);
  rise(el(group, 'a credit', {}, 'Andrew Petersen · Lilian Mathis · Christine Ko · Tereese Bangayan · Ian Phan'), 54.6, 20);
  rise(el(group, 'a credit credit-2', {}, 'With Accenture'), 55.0, 20);
  fadeOut(group, 59.0, 0.8);
}

sceneDischargeDay();
sceneHunt();
sceneResearch();
sceneMeetAida();
sceneHowItWorks();
sceneBuiltOnResearch();
sceneClose();
music();
cues.sort((p, q) => p.t - q.t);

// ---------- Playback ----------

let now = Math.min(DURATION, Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0));
let playing = false;
let lastFrame = performance.now();
let scheduledTo = now;
const hint = document.getElementById('hint');

function fit() {
  const scale = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(${(innerWidth - 1920 * scale) / 2}px, ${(innerHeight - 1080 * scale) / 2}px) scale(${scale})`;
}
function updateHint() {
  hint.textContent = now >= DURATION
    ? 'End · R to replay'
    : `${now.toFixed(1)} s · Space to ${now > 0 ? 'resume' : 'play'} · ← → scenes · R to restart`;
  hint.classList.toggle('hidden', playing);
  document.body.classList.toggle('recording', playing);
}
// Plays any cue due in the next 300 ms at its exact time
function scheduleAudio() {
  if (!ctx || !bus) return;
  const horizon = now + 0.3;
  for (const { t, play } of cues) {
    if (t < scheduledTo) continue;
    if (t >= horizon) break;
    play(ctx.currentTime + Math.max(0, t - now));
  }
  scheduledTo = horizon;
}
function seek(t) {
  now = Math.min(DURATION, Math.max(0, t));
  scheduledTo = now;
  newBus();
  render(now);
  updateHint();
}
function play() {
  if (now >= DURATION) seek(0);
  startAudio();
  void ctx.resume();
  playing = true;
  scheduledTo = now;
  newBus();
  updateHint();
}
function pause() {
  playing = false;
  newBus();
  updateHint();
}

function frame(ms) {
  if (playing) {
    now = Math.min(DURATION, now + (ms - lastFrame) / 1000);
    scheduleAudio();
    if (now >= DURATION) pause();
  }
  lastFrame = ms;
  render(now);
  requestAnimationFrame(frame);
}

addEventListener('keydown', (event) => {
  if (event.key === ' ') {
    event.preventDefault();
    if (playing) pause();
    else play();
  } else if (event.key === 'r' || event.key === 'R') {
    seek(0);
  } else if (event.key === 'ArrowRight') {
    seek(SCENES.find((t) => t > now + 0.05) ?? DURATION);
  } else if (event.key === 'ArrowLeft') {
    seek(SCENES.findLast((t) => t < now - 0.5) ?? 0);
  }
});
addEventListener('resize', fit);

fit();
render(now);
updateHint();
hint.textContent = 'Loading fonts…';
document.fonts.ready.then(() => {
  updateHint();
  requestAnimationFrame(frame);
});
