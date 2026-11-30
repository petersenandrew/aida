// AiDA sizzle reel: 60 seconds, fully 2D, in the style of a product launch video. White canvas,
// black line art for the people, and the product itself as the hero, filmed by a moving camera.
//
// The story: Alex, a nurse, has to get Anne home by 1 PM and needs to know what's still left to do.
// He can't find it fast in the EHR. AiDA answers it, and he gets her home on time.
//
// Space plays and pauses, R restarts, ← → jump between scenes, C shows the voiceover as captions,
// ?t=34 opens at 34 seconds. Everything is on one seekable timeline: `tween` registers a property
// change at an absolute time, `render(t)` works out every element's state at time t, and `cue`
// schedules a Web Audio sound on the same timeline.

// ---------- Timeline ----------

const DURATION = 60;
// Where each beat starts, for ← and →
const SCENES = [0, 4.4, 8, 14, 16, 21.3, 28, 33, 39, 46.4, 52];

const tracks = new Map(); // element → property → segments, in time order
const hooks = []; // called every frame with t, for text that changes over time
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
// from where the previous tween of that property ended) or [from, to]. Before its first tween, a
// property holds that tween's starting value.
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
const hide = (node) => tween(node, 0, 0, { opacity: [0, 0] });
const fadeIn = (node, t, dur = 0.4) => tween(node, t, dur, { opacity: [0, 1] });
const fadeOut = (node, t, dur = 0.4) => tween(node, t, dur, { opacity: 0 });
const pop = (node, t, dur = 0.45) => tween(node, t, dur, { opacity: [0, 1], scale: [0.6, 1] }, 'back');
const rise = (node, t, dist = 30, dur = 0.6) => tween(node, t, dur, { opacity: [0, 1], y: [dist, 0] });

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
  hooks.forEach((hook) => hook(t));
}

// ---------- Building the stage ----------

const stage = document.getElementById('stage');
function el(parent, className, style = {}, html = '') {
  const node = document.createElement('div');
  node.className = className;
  for (const [key, value] of Object.entries(style)) {
    if (key.startsWith('--')) node.style.setProperty(key, value);
    else node.style[key] = typeof value === 'number' ? `${value}px` : value;
  }
  node.innerHTML = html;
  parent.append(node);
  return node;
}
const layer = (parent = stage, z = 0) => el(parent, 'layer', { zIndex: z });

const LOGO = '/sidebar/component/assets/ehr-logo-546-2882.png';
const icon = (paths, width = 2.4) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const ICONS = {
  check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 3),
  stack: icon('<rect x="4" y="9" width="16" height="11" rx="3"/><path d="M7 5.5h10"/>'),
  freeze: icon('<path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
  add: icon('<path d="M12 5v14M5 12h14"/>', 2.8),
  cursor: '<svg viewBox="0 0 28 28"><path d="M3 2l20 11-9 2-4 9z" fill="#fff" stroke="#141414" stroke-width="2.2" stroke-linejoin="round"/></svg>',
};

// Anne's discharge-day chart, as the real AiDA shows it at her Discharge execution stage
const TASKS = ['PCP follow-up scheduled by 11/6', 'After-visit summary reviewed with teach-back', 'Handoff to home health and PCP', 'Belongings inventory'];
// What Alex is asking himself, one question per task
const QUESTIONS = ['Follow-up <i>booked?</i>', 'Teach-back <i>done?</i>', 'Home health <i>handed off?</i>', 'Belongings <i>checked?</i>'];
const TICKED = [1, 3]; // the tasks Alex ticks in the demo
const MILESTONES = [
  ['Discharge order signed', 'Signed', 'Oct 31, 10:20'],
  ['Med reconciliation', 'Completed', 'Oct 31, 10:05'],
  ['Enoxaparin return demo', 'Completed', 'Oct 31, 10:28'],
  ['Home health start of care', 'Confirmed', 'Oct 31, 10:41'],
];

// The narration, for the voiceover recording and the C captions
const VOICEOVER = [
  [0.3, "Alex just took over Anne's care. She goes home at one."],
  [4.5, "Before she leaves, he has to know what's still left to do."],
  [8.2, 'That means digging through orders, notes, meds and flowsheets. Tab by tab.'],
  [11.8, 'And the clock keeps running.'],
  [14.3, 'Or, he opens AiDA.'],
  [16.6, "AiDA reads Anne's whole chart, and knows she's ready to go home."],
  [21.6, "What's left comes first."],
  [23.8, 'Ticking a task saves it straight to the chart.'],
  [28.4, 'When the chart changes, AiDA flags exactly what is new.'],
  [33.4, 'Every card links to its source, so Alex can check it in one click.'],
  [39.4, 'And he stays in control: add what he needs, freeze what he is using.'],
  [46.8, "Every box ticked. Anne's home by one."],
  [52.6, 'AiDA. What you need, right now, from across the EHR.'],
];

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
function filtered(type, frequency, q = 1) {
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  return filter;
}
function tone(at, type, from, to, sweep, peak, release) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + sweep);
  osc.connect(envelope(at, peak, 0.004, release));
  osc.start(at);
  osc.stop(at + release + 0.1);
}
const sfx = {
  kick: (at, peak = 0.55) => tone(at, 'sine', 150, 42, 0.13, peak, 0.3),
  hat: (at) => noiseSource(at, 0.06).connect(filtered('highpass', 8000)).connect(envelope(at, 0.06, 0.002, 0.05)),
  clap(at) {
    for (const offset of [0, 0.012, 0.024]) noiseSource(at + offset, 0.12).connect(filtered('bandpass', 1600, 1.4)).connect(envelope(at + offset, 0.16, 0.002, 0.09));
  },
  bass(at, note) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = mtof(note);
    const filter = filtered('lowpass', 600, 4);
    filter.frequency.setValueAtTime(900, at);
    filter.frequency.exponentialRampToValueAtTime(160, at + 0.2);
    osc.connect(filter).connect(envelope(at, 0.13, 0.006, 0.22));
    osc.start(at);
    osc.stop(at + 0.35);
  },
  pad(at, notes, seconds, level = 0.02) {
    const filter = filtered('lowpass', 1300);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.5);
    gain.gain.setValueAtTime(level, at + Math.max(0.6, seconds - 0.6));
    gain.gain.linearRampToValueAtTime(0.0001, at + seconds + 0.3);
    filter.connect(gain).connect(bus);
    for (const note of notes) {
      for (const detune of [-8, 8]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = mtof(note);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(at);
        osc.stop(at + seconds + 0.4);
      }
    }
  },
  // A mouse click: a sharp press, then a softer release
  click(at) {
    for (const [offset, volume, frequency] of [[0, 0.9, 3400], [0.07, 0.45, 2600]]) {
      noiseSource(at + offset, 0.03).connect(filtered('bandpass', frequency, 1.4)).connect(envelope(at + offset, volume, 0.001, 0.025));
    }
  },
  // A swish of air: noise swept up then down through a band-pass filter
  swish(at, volume = 0.2) {
    const filter = filtered('bandpass', 400, 1.2);
    filter.frequency.setValueAtTime(400, at);
    filter.frequency.exponentialRampToValueAtTime(2600, at + 0.18);
    filter.frequency.exponentialRampToValueAtTime(600, at + 0.4);
    noiseSource(at, 0.45).connect(filter).connect(envelope(at, volume, 0.12, 0.28));
  },
  pop: (at, pitch = 620) => tone(at, 'triangle', pitch, pitch * 1.5, 0.07, 0.14, 0.12),
  tick: (at) => tone(at, 'square', 1800, 1700, 0.01, 0.03, 0.03),
  lock: (at) => tone(at, 'sine', 200, 90, 0.09, 0.28, 0.14),
  // A sticky note or stamp landing
  slap(at) {
    sfx.kick(at, 0.4);
    noiseSource(at, 0.15).connect(filtered('lowpass', 2200)).connect(envelope(at, 0.25, 0.002, 0.12));
  },
  chime(at) {
    [76, 83, 88].forEach((note, i) => tone(at + i * 0.06, 'sine', mtof(note), mtof(note), 0.01, 0.09, 1.6));
  },
  crash(at) {
    noiseSource(at, 1.6).connect(filtered('highpass', 3000)).connect(envelope(at, 0.16, 0.005, 1.4));
  },
  riser(at, seconds) {
    const filter = filtered('bandpass', 300, 2);
    filter.frequency.setValueAtTime(300, at);
    filter.frequency.exponentialRampToValueAtTime(6000, at + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.26, at + seconds);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds + 0.06);
    gain.connect(bus);
    noiseSource(at, seconds + 0.1).connect(filter).connect(gain);
  },
};

// The music bed, 120 bpm: pads from the start, drums once the clock is running, silence as Alex
// turns to AiDA, then a full groove with bass and claps through the demo
const CHORDS = [[53, 57, 60, 64], [48, 55, 60, 64], [45, 57, 60, 64], [43, 55, 59, 62]];
function music() {
  const chord = (t) => CHORDS[Math.round(t / 4) % 4];
  for (const t of [0, 4, 8]) cue(t, (at) => sfx.pad(at, chord(t), 4.1));
  cue(12, (at) => sfx.pad(at, chord(12), 2));
  for (let t = 16; t < 48; t += 4) cue(t, (at) => sfx.pad(at, chord(t), 4.1));
  cue(48, (at) => sfx.pad(at, chord(48), 4.1));
  cue(52, (at) => sfx.pad(at, [48, 55, 60, 64, 67, 74], 7.5, 0.026));
  for (let k = 0; k * 0.5 < 52; k++) {
    const t = k * 0.5;
    const groove = t >= 15.5 && t < 46;
    if ((t >= 4.5 && t < 14) || t >= 15.5) cue(t, (at) => sfx.kick(at));
    if (t >= 8 && t < 14 || t >= 15.5) cue(t + 0.25, (at) => sfx.hat(at));
    if (groove && k % 2 === 1) cue(t, (at) => sfx.clap(at));
    if (groove) cue(t + 0.25, (at) => sfx.bass(at, chord(t)[0] - 12));
  }
  cue(14.3, (at) => sfx.riser(at, 1.1));
  cue(15.4, (at) => { sfx.kick(at, 0.7); sfx.crash(at); });
}

// ---------- People, drawn as line art ----------

const INK = '#141414';
const LINE = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
// Alex at his workstation, worried, with a sweat drop
const ALEX_BUST = `<svg viewBox="0 0 400 420">
  <path d="M60 420 C60 330 110 292 200 292 C290 292 340 330 340 420 Z" fill="#e6dcff" ${LINE}/>
  <path d="M170 294 L200 342 L230 294" fill="none" ${LINE}/>
  <path d="M176 245 L176 296 Q200 306 224 296 L224 245 Z" fill="#fff" ${LINE}/>
  <path d="M130 200 q-16 -4 -14 16 q4 16 18 10" fill="#fff" ${LINE}/>
  <path d="M270 200 q16 -4 14 16 q-4 16 -18 10" fill="#fff" ${LINE}/>
  <ellipse cx="200" cy="192" rx="70" ry="78" fill="#fff" ${LINE}/>
  <path d="M130 186 C122 112 176 96 206 104 C248 96 284 128 272 184 C258 150 230 140 200 148 C170 140 146 158 130 186 Z" fill="${INK}" ${LINE}/>
  <circle cx="176" cy="200" r="6" fill="${INK}"/><circle cx="226" cy="200" r="6" fill="${INK}"/>
  <path d="M158 176 L190 184 M244 176 L212 184" fill="none" ${LINE}/>
  <path d="M184 240 Q200 232 216 240" fill="none" ${LINE}/>
  <path d="M286 138 C298 156 300 168 291 175 C282 180 272 170 277 158 Z" fill="#bfe3ff" ${LINE}/>
  <path d="M150 300 C146 366 202 378 208 342" fill="none" ${LINE}/>
  <circle cx="208" cy="338" r="11" fill="#fff" ${LINE}/>
  <rect x="250" y="340" width="40" height="50" rx="6" fill="#fff" ${LINE}/>
  <path d="M260 356 h20 M260 370 h14" fill="none" ${LINE}/>
  <path d="M305 96 l26 -22 M318 128 l34 -8 M290 70 l8 -30" fill="none" ${LINE}/>
</svg>`;
// A wall clock at 7:00
const CLOCK = `<svg viewBox="0 0 200 200">
  <circle cx="100" cy="100" r="86" fill="#fff" stroke="${INK}" stroke-width="7"/>
  <path d="M100 26v14M100 160v14M26 100h14M160 100h14" ${LINE}/>
  <line class="hour" x1="100" y1="100" x2="100" y2="58" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
  <line class="minute" x1="100" y1="100" x2="100" y2="34" stroke="#7500c0" stroke-width="6" stroke-linecap="round"/>
  <circle cx="100" cy="100" r="8" fill="${INK}"/>
</svg>`;
// Alex wheels Anne out, both smiling
const GOING_HOME = `<svg viewBox="0 0 640 560">
  <path d="M10 300 h60 M0 345 h55 M20 390 h60" fill="none" ${LINE}/>
  <path d="M40 540 H620" fill="none" ${LINE}/>
  <rect x="128" y="440" width="38" height="96" rx="8" fill="#e6dcff" ${LINE}/>
  <rect x="186" y="440" width="38" height="96" rx="8" fill="#e6dcff" ${LINE}/>
  <path d="M118 450 C112 300 134 246 176 246 C218 246 238 300 234 450 Z" fill="#e6dcff" ${LINE}/>
  <path d="M158 248 L176 286 L194 248" fill="none" ${LINE}/>
  <circle cx="176" cy="196" r="46" fill="#fff" ${LINE}/>
  <path d="M132 192 C126 146 166 132 192 140 C220 136 232 164 222 184 C202 166 170 166 134 200 Z" fill="${INK}" ${LINE}/>
  <circle cx="198" cy="194" r="5" fill="${INK}"/>
  <path d="M186 216 Q200 228 214 214" fill="none" ${LINE}/>
  <path d="M206 286 Q250 270 262 232" fill="none" ${LINE}/>
  <circle cx="262" cy="230" r="10" fill="#fff" ${LINE}/>
  <circle cx="330" cy="440" r="78" fill="none" ${LINE}/>
  <path d="M330 362 V518 M252 440 H408 M275 385 L385 495 M385 385 L275 495" fill="none" stroke="${INK}" stroke-width="3"/>
  <circle cx="330" cy="440" r="10" fill="${INK}"/>
  <circle cx="478" cy="510" r="24" fill="#fff" ${LINE}/>
  <path d="M262 230 L278 360 L430 360 L470 490 L500 490" fill="none" ${LINE}/>
  <path d="M290 360 C284 290 304 262 344 262 C384 262 398 292 396 360 Z" fill="#ffe5f3" ${LINE}/>
  <path d="M372 356 L440 360 L456 440" fill="none" stroke="#5b6b9a" stroke-width="28" stroke-linecap="round"/>
  <path d="M440 446 h30" fill="none" ${LINE}/>
  <rect x="368" y="300" width="58" height="44" rx="8" fill="#fff3a8" ${LINE}/>
  <path d="M384 300 q13 -18 26 0" fill="none" ${LINE}/>
  <circle cx="350" cy="216" r="44" fill="#fff" ${LINE}/>
  <circle cx="312" cy="190" r="20" fill="#e9e6ee" ${LINE}/>
  <path d="M308 216 C304 176 334 166 364 174 C384 180 392 196 391 206 C364 192 334 194 312 224 Z" fill="#e9e6ee" ${LINE}/>
  <circle cx="372" cy="214" r="11" fill="none" stroke="${INK}" stroke-width="4"/>
  <path d="M362 236 Q374 246 386 234" fill="none" ${LINE}/>
  <path d="M318 290 C318 330 348 336 372 322" fill="none" ${LINE}/>
</svg>`;

// ---------- The product world, filmed by a camera ----------

const world = el(stage, 'world');
let camState = { x: 960 - 650 * 0.85, y: 540 - 520 * 0.85, s: 0.85 };
// Moves the camera so world point (cx, cy) is at the center of the screen, zoomed by s
function cam(t, dur, cx, cy, s) {
  const next = { x: 960 - cx * s, y: 540 - cy * s, s };
  tween(world, t, dur, { x: [camState.x, next.x], y: [camState.y, next.y], scale: [camState.s, next.s] }, 'inOut');
  camState = next;
}
// Where a world point lands on screen with the camera at rest at its current state
const toScreen = (x, y) => [camState.x + x * camState.s, camState.y + y * camState.s];
tween(world, 0, 0, { x: [camState.x, camState.x], y: [camState.y, camState.y], scale: [0.85, 0.85] });

// The cursor and its click ripple live in the world, so they zoom with the product
const cursor = el(world, 'a cursor');
const cursorIn = el(cursor, 'cursor-in', {}, ICONS.cursor);
let cursorAt = [700, 700];
function cursorTo(t, x, y, dur = 0.45) {
  tween(cursor, t, dur, { x: [cursorAt[0], x], y: [cursorAt[1], y] }, 'inOut');
  cursorAt = [x, y];
}
function clickAt(t) {
  tween(cursorIn, t, 0.07, { scale: [1, 0.8] });
  tween(cursorIn, t + 0.07, 0.14, { scale: 1 });
  const ripple = el(world, 'a ripple', { left: cursorAt[0] - 25, top: cursorAt[1] - 25 });
  hide(ripple);
  tween(ripple, t, 0.4, { opacity: [0.9, 0], scale: [0.3, 1.4] });
  cue(t, (at) => sfx.click(at));
}
// A label that ends at world x (its right edge), the same size on screen at any zoom. Call it
// after the camera move it appears in.
function callout(t, x, y, text, out) {
  const node = el(world, 'a callout', { right: 1920 - x, top: y, zIndex: 60, transformOrigin: '100% 0' }, text);
  const s = 1 / camState.s;
  tween(node, t, 0.45, { opacity: [0, 1], scale: [0.6 * s, s] }, 'back');
  cue(t, (at) => sfx.pop(at, 760));
  tween(node, out, 0.3, { opacity: 0, scale: 0.9 * s });
}

// The EHR, with a generic look
const EHR_TABS = ['Summary', 'Chart Review', 'Results', 'Notes', 'Orders', 'MAR', 'Flowsheets', 'Navigators'];
const tabCenter = (i) => [40 + 20 + i * 140 + 70, 40 + 138 + 25];
const ehr = el(world, 'a ehr');
el(ehr, 'a ehr-bar', {}, '<span>EHR</span>');
const launcher = el(ehr, 'a launcher', {}, `<img src="${LOGO}" alt="">`);
el(ehr, 'a ehr-banner', {}, '<b>Brooks, Anne</b><small>79 y · F · 4 West, Rm 412A · Discharge order signed: home at 13:00</small>');
EHR_TABS.forEach((name, i) => el(ehr, 'a ehr-tab', { left: 20 + i * 140 }, name));
el(ehr, 'a ehr-line');
const underline = el(ehr, 'a ehr-underline');
const page = el(ehr, 'a ehr-page');
el(page, 'a nav-col');
for (let i = 0; i < 10; i++) el(page, `a sk${i % 3 ? '' : ' dark'}`, { left: 28, top: 36 + i * 56, width: 140 + ((i * 37) % 40) });
for (let i = 0; i < 14; i++) {
  el(page, `a sk${i % 4 ? '' : ' dark'}`, { left: 270, top: 40 + i * 52, width: 240 + ((i * 131) % 380) });
  el(page, 'a sk', { left: 930, top: 40 + i * 52, width: 110 + ((i * 53) % 150) });
}
// The Discharge navigator, where the source link lands; Alex's ticks are already there
const discharge = el(ehr, 'a ehr-page', { background: '#fff' });
hide(discharge);
el(discharge, 'a dc-title', {}, 'Discharge');
el(discharge, 'a dc-sub', {}, 'Discharge checklist · Brooks, Anne');
TASKS.forEach((task, i) => {
  const done = TICKED.includes(i);
  el(discharge, 'a dc-row', { top: 120 + i * 64 }, `<span class="box${done ? ' on' : ''}">${done ? ICONS.check : ''}</span>${task}<em>${done ? 'Done · Alex Rivera, RN' : 'Open'}</em>`);
});
const rowHighlight = el(discharge, 'a dc-hl', { top: 120 + 2 * 64 - 2 });

// The AiDA sidebar, laid out like the aida component on Anne's discharge day
const side = el(world, 'a side');
const head = el(side, 'a side-head', {}, '<b>Anne Brooks</b><small>MRN 00482913</small>');
const STAGES = ['Admitted', 'Treating', 'Planning', 'Ready'];
const stageLabels = STAGES.map((name) => el(head, 'a stage-label', {}, name));
const dots = STAGES.map((_, i) => {
  el(head, 'a dot', { left: 590 - 28 - 11 - (3 - i) * 16 });
  return el(head, 'a dot on', { left: 590 - 28 - 11 - (3 - i) * 16 });
});
const frozen = el(side, 'a frozen', {}, 'Frozen · these cards hold still until you unfreeze');
const viewport = el(side, 'a viewport');
const list = el(viewport, 'a list');
const LIST_TOP = 40 + 130; // world y of the list's top
const CARD_A = 20;
const CARD_B = 480;
const CARD_C = 790;

const cardA = el(list, 'a card', { top: CARD_A, height: 440 }, `
  <div class="cat">Discharge &amp; Coordination</div><h3>Open tasks</h3><div class="sub" style="top:136px">Tasks</div>
  <div class="rule" style="top:384px"></div><div class="src" style="top:400px">Source: Navigators › Discharge ↗</div>`);
const ring = el(cardA, 'a ring', {}, `<svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="none" stroke="#efe6fb" stroke-width="7"/>
  <circle class="arc" cx="48" cy="48" r="40" fill="none" stroke="#7500c0" stroke-width="7" stroke-linecap="round" stroke-dasharray="251.3" stroke-dashoffset="251.3" transform="rotate(-90 48 48)"/></svg>`);
const arc = ring.querySelector('.arc');
const ringNums = [0, 1, 2].map((n) => el(ring, 'a ring-num', {}, String(n)));
el(ring, 'a ring-of', {}, '/ 4');
const taskRows = TASKS.map((task, i) => {
  const glow = el(cardA, 'a task-glow', { top: 172 + i * 52 - 7 });
  hide(glow);
  const row = el(cardA, 'a task', { top: 172 + i * 52 }, `<span class="box"></span>${task}`);
  const check = el(row, 'a check', {}, ICONS.check);
  hide(check);
  return { glow, row, check };
});

const cardB = el(list, 'a card', { top: CARD_B, height: 290 }, '<div class="cat">Discharge &amp; Coordination</div><h3>Milestones</h3>');
el(cardB, 'a ms-line', { left: 89, top: 132, width: 390 });
const msUpd = el(cardB, 'a ms-upd', { left: 24 + 3 * 130 - 5, top: 108 });
hide(msUpd);
const msCols = MILESTONES.map(([name, status, time], i) => {
  const last = i === 3;
  return el(cardB, 'a ms', { left: 24 + i * 130, top: 118 }, `<div class="pt${last ? '' : ' on'}">${last ? '' : ICONS.check}</div><b>${name}</b><span>${last ? 'Pending' : status}</span><small>${last ? '—' : time}</small>`);
});
const msDone = el(cardB, 'a ms', { left: 24 + 3 * 130, top: 118 }, `<div class="pt on">${ICONS.check}</div><b>${MILESTONES[3][0]}</b><span style="color:#8a6800">${MILESTONES[3][1]}</span><small>${MILESTONES[3][2]}</small>`);
hide(msDone);
const updTag = el(cardB, 'a upd-tag', { right: 24, top: 22 }, 'Updated');
hide(updTag);
const cardBRing = el(list, 'a card-ring', { top: CARD_B, height: 290 });
hide(cardBRing);

const cardC = el(list, 'a card', { top: CARD_C, height: 260, '--c': '#175190', '--g': '#D5E9FF' }, '<div class="cat">Clinical Status &amp; Safety</div><h3>Vital signs</h3>');
el(cardC, 'a tile', { left: 24, top: 108 }, '<b>98.6</b> °F<span>Temperature · 10:15</span>');
el(cardC, 'a tile', { left: 286, top: 108 }, '<b>74</b> bpm<span>Heart rate · 10:15</span>');

const painCard = el(list, 'a card', { top: CARD_A, height: 230, '--c': '#175190', '--g': '#D5E9FF' }, `
  <div class="cat">Clinical Status &amp; Safety</div><h3>Pain</h3>
  <div class="a pain-line" style="top:104px">Pain score 2/10<small>Oct 31, 10:15</small></div>
  <div class="a pain-line" style="top:156px">Oxycodone 2.5 mg PO before the stairs trial<small>Given Oct 31, 07:50</small></div>`);
hide(painCard);

const loader = el(side, 'a loader', { top: 130 + 220 });
const orbs = [0, 1, 2].map((i) => el(loader, 'a orb', { left: 295 - 50 + i * 40 - 11 }));
el(loader, 'a loader-text', {}, 'Reading Anne’s chart');
hide(loader);

const foot = el(side, 'a foot', {}, '<span>Generated by <b>AiDA AI</b></span>');
const footButtons = [ICONS.stack, ICONS.freeze, ICONS.add].map((svg, i) => el(foot, 'a fbtn', { left: 590 - 24 - 38 - (2 - i) * 44 }, svg));
const freezeOn = el(foot, 'a fbtn on', { left: 590 - 24 - 38 - 44 }, ICONS.freeze);
hide(freezeOn);
const footCenter = (i) => [1290 + 590 - 24 - 19 - (2 - i) * 44, 40 + 930 + 16 + 19];

const picker = el(side, 'a picker', {}, '<b>Add card</b><span>Pain</span><span>Mobility</span><span>Nutrition</span><span>Social work</span>');
const pickOn = el(picker, 'a pick', { top: 64 }, 'Pain');
hide(picker);
hide(pickOn);

// The connector from a card's source link to the record it came from
const linkLayer = el(world, 'layer', { zIndex: 40 },
  '<svg width="1920" height="1080" style="position:absolute;inset:0;overflow:visible"><path class="link" d="M1330 600 C1100 600 1000 504 786 504" fill="none" stroke="#9d5ac2" stroke-width="4" stroke-linecap="round"/><circle class="end" cx="786" cy="504" r="8" fill="#9d5ac2"/></svg>');
const link = linkLayer.querySelector('.link');
const linkEnd = linkLayer.querySelector('.end');

// ---------- The story layer, in screen space above the world ----------

const story = layer(stage, 50);
const alex = el(story, 'a art', { left: 470, top: 300, width: 520, height: 546 }, ALEX_BUST);
const clock = el(story, 'a art', { left: 230, top: 160, width: 210, height: 210 }, CLOCK);
// The hands sweep up to 7:00
for (const [hand, from, to] of [['.hour', 180, 210], ['.minute', -360, 0]]) {
  const node = clock.querySelector(hand);
  node.style.transformOrigin = '100px 100px';
  tween(node, 0.4, 3.6, { rotate: [from, to] }, 'out');
}
const sticky = el(story, 'a sticky', { left: 1130, top: 300 }, '<small>ANNE BROOKS · RM 412A</small><b>Home by<br>1:00 PM</b>');
const stamp = el(sticky, 'a stamp', {}, `<span style="color:#fff">${ICONS.check}</span>`);
hide(stamp);
const bubbles = QUESTIONS.map((q) => el(story, 'a bubble', { left: 0, top: 0 }, q));
const timeChip = el(story, 'a clock-chip', {}, '7:00');
hide(timeChip);
const captions = el(stage, 'a captions');

// ---------- Scene 1: The goal (0–8 s) ----------

function sceneGoal() {
  pop(alex, 0.1, 0.5);
  tween(alex, 0.1, 0.5, { x: [-60, 0] });
  pop(clock, 0.3, 0.5);
  cue(0.1, (at) => sfx.pop(at, 520));
  // The sticky note slaps on: the goal
  tween(sticky, 1.0, 0.35, { opacity: [0, 1], scale: [1.6, 1], rotate: [-12, 3] }, 'out');
  cue(1.25, (at) => sfx.slap(at));

  // Four questions he can't answer yet; the note moves up to the corner and stays as a reminder
  tween(sticky, 4.4, 0.6, { x: -1100, y: -276, scale: 0.45, rotate: -2 }, 'inOut');
  const spots = [[1080, 250], [1170, 390], [1080, 530], [1170, 670]];
  bubbles.forEach((bubble, i) => {
    const [x, y] = spots[i];
    tween(bubble, 4.9 + i * 0.4, 0.45, { opacity: [0, 1], scale: [0.5, 1], x: [x, x], y: [y, y] }, 'back');
    cue(4.9 + i * 0.4, (at) => sfx.pop(at, 560 + i * 90));
  });
}

// ---------- Scene 2: The hunt (8–14 s) ----------

function sceneHunt() {
  // Alex shrinks to the corner and the clock leaves; the questions line up along the top
  tween(alex, 8.0, 0.6, { x: -450, y: 520, scale: 0.42 }, 'inOut');
  tween(clock, 8.0, 0.4, { opacity: 0, scale: 0.6 });
  bubbles.forEach((bubble, i) => tween(bubble, 8.0 + i * 0.05, 0.6, { x: 300 + i * 350, y: 30, scale: 0.62 }, 'inOut'));
  hide(world);
  fadeIn(world, 8.1, 0.5);
  fadeIn(timeChip, 8.3, 0.3);
  const times = ['7:00', '7:20', '7:45', '8:05', '8:30', '8:50', '9:15', '9:40', '10:05', '10:30'];
  hooks.push((t) => {
    if (t >= 46) return;
    timeChip.textContent = times[Math.max(0, Math.min(times.length - 1, Math.floor((t - 8.6) / 0.55)))];
  });

  // Tab after tab, faster and faster, and the questions stay open
  fadeIn(cursor, 8.4, 0.2);
  cursorTo(8.4, 700, 400, 0);
  const order = [4, 3, 5, 6, 1, 7, 3, 2, 4, 5];
  let t = 8.6;
  order.forEach((tab, i) => {
    const [x, y] = tabCenter(tab);
    cursorTo(t, x - 10, y - 4, 0.28);
    clickAt(t + 0.28);
    tween(underline, t + 0.3, 0.15, { x: tab * 140 }, 'inOut');
    tween(page, t + 0.3, 0.05, { opacity: 0.15 });
    tween(page, t + 0.35, 0.18, { opacity: 1 });
    // Each question shakes: still no answer
    const bubble = bubbles[i % 4];
    tween(bubble, t + 0.35, 0.06, { rotate: -4 });
    tween(bubble, t + 0.41, 0.06, { rotate: 4 });
    tween(bubble, t + 0.47, 0.08, { rotate: 0 });
    t += Math.max(0.42, 0.62 - i * 0.03);
  });
  for (let k = 0; k < 10; k++) cue(11.8 + k * 0.2, (at) => sfx.tick(at));
}

// ---------- Scene 3: The turn (14–16 s) ----------

function sceneTurn() {
  // Everything stops. The camera finds the AiDA logo in the EHR toolbar, and Alex clicks it
  cam(14.2, 1.0, 1218, 68, 2.6);
  cursorTo(14.3, 1230, 82, 0.8);
  clickAt(15.3);
  tween(launcher, 15.3, 0.12, { scale: 0.85 });
  tween(launcher, 15.42, 0.4, { scale: 1 }, 'back');
  fadeOut(alex, 15.6, 0.3);
}

// ---------- Scene 4: AiDA opens and knows the stage (16–21 s) ----------

function sceneOpen() {
  cam(15.9, 0.9, 960, 540, 1);
  tween(side, 16.0, 0.8, { opacity: [0, 1], x: [620, 0] }, 'inOut');
  cue(16.0, (at) => sfx.swish(at, 0.25));
  fadeOut(cursor, 16.2, 0.2);
  fadeOut(timeChip, 16.0, 0.3);
  // The questions step aside, down the left, so the sidebar header stays clear
  bubbles.forEach((bubble, i) => tween(bubble, 16.0 + i * 0.05, 0.6, { x: 40, y: 250 + i * 72 }, 'inOut'));
  // AiDA reads the chart, then works out where Anne is in her stay
  fadeIn(loader, 16.9, 0.3);
  orbs.forEach((orb, i) => {
    for (let k = 0; k < 7; k++) {
      tween(orb, 16.9 + i * 0.12 + k * 0.5, 0.25, { y: -14, scale: 1.2 }, 'out');
      tween(orb, 17.15 + i * 0.12 + k * 0.5, 0.25, { y: 0, scale: 1 }, 'in');
    }
  });
  cam(17.4, 0.9, 1585, 330, 1.55);
  STAGES.forEach((_, i) => {
    const t = 18.4 + i * 0.4;
    tween(stageLabels[i], t, 0.15, { opacity: [0, 1] });
    if (i < 3) tween(stageLabels[i], t + 0.4, 0.12, { opacity: 0 });
    tween(dots[i], t, 0.25, { opacity: [0, 1], scale: [0.2, 1] }, 'back');
    cue(t, (at) => sfx.pop(at, 700 + i * 90));
  });
  tween(stageLabels[3], 19.6, 0.3, { scale: [1, 1.25] }, 'back');
  tween(stageLabels[3], 19.9, 0.3, { scale: 1 });
  callout(19.8, 1880, 186, 'Knows where she is', 21.2);
  fadeOut(loader, 20.6, 0.3);
  [cardA, cardB, cardC].forEach((card, i) => rise(card, 20.8 + i * 0.15, 40, 0.5));
}

// ---------- Scene 5: What's left comes first (21–28 s) ----------

function sceneTasks() {
  cam(21.3, 0.8, 1585, 405, 1.7);
  // Alex's four questions fly into the four open tasks
  bubbles.forEach((bubble, i) => {
    const t = 22.2 + i * 0.18;
    const [sx, sy] = toScreen(1374, LIST_TOP + CARD_A + 172 + i * 52 + 13);
    tween(bubble, t, 0.6, { x: sx - 14, y: sy - 25 }, 'inOut');
    tween(bubble, t + 0.5, 0.15, { opacity: 0 });
    tween(taskRows[i].glow, t + 0.5, 0.15, { opacity: [0, 1] });
    tween(taskRows[i].glow, t + 1.0, 0.5, { opacity: 0 });
    cue(t, (at) => sfx.swish(at, 0.08));
    cue(t + 0.55, (at) => sfx.lock(at));
  });
  callout(23.3, 1296, 196, 'What’s left, first', 27.6);

  // He ticks two tasks; each tick is written to the EHR checklist
  fadeIn(cursor, 24.0, 0.2);
  cursorTo(24.0, 1520, 640, 0);
  const box = (i) => [1310 + 24 + 13, LIST_TOP + CARD_A + 172 + i * 52 + 13];
  TICKED.forEach((row, n) => {
    const t = 24.2 + n * 1.6;
    cursorTo(t, ...box(row), 0.5);
    clickAt(t + 0.6);
    tween(taskRows[row].check, t + 0.62, 0.3, { opacity: [0, 1], scale: [0.3, 1] }, 'back');
    tween(arc, t + 0.65, 0.5, { strokeDashoffset: [251.3 - 62.8 * n, 251.3 - 62.8 * (n + 1)] });
    tween(ringNums[n], t + 0.65, 0.15, { opacity: 0 });
    tween(ringNums[n + 1], t + 0.7, 0.2, { opacity: [0, 1], scale: [1.4, 1] });
    cue(t + 0.65, (at) => sfx.pop(at, 900 + n * 120));
  });
  hide(ringNums[1]);
  hide(ringNums[2]);
  const toast = el(world, 'a toast', { left: 1560, top: 318, zIndex: 50 }, `${ICONS.check}Saved to the EHR checklist`);
  rise(toast, 25.0, 12, 0.3);
  fadeOut(toast, 27.4, 0.3);
}

// ---------- Scene 6: Only what's new (28–33 s) ----------

function sceneUpdate() {
  fadeOut(cursor, 27.6, 0.2);
  cam(28.0, 0.8, 1585, 790, 1.7);
  // The home health agency confirms in the chart, so AiDA marks just that milestone
  const t = 29.7;
  fadeIn(msUpd, t, 0.3);
  fadeIn(msDone, t, 0.3);
  fadeOut(msCols[3], t, 0.15);
  tween(msDone, t, 0.4, { scale: [1.2, 1] }, 'back');
  pop(updTag, t + 0.2, 0.35);
  fadeIn(cardBRing, t, 0.4);
  cue(t, (at) => sfx.pop(at, 990));
  callout(30.3, 1296, 668, 'Flags only what’s new', 32.6);
  // Like the component, the marking fades once it has been on screen a few seconds
  [msUpd, cardBRing, updTag].forEach((node) => fadeOut(node, 32.9, 0.6));
}

// ---------- Scene 7: One click to the source (33–39 s) ----------

function sceneSource() {
  cam(33.0, 0.9, 960, 540, 1);
  fadeIn(cursor, 33.5, 0.2);
  cursorTo(33.5, 1500, 760, 0);
  cursorTo(33.7, 1450, LIST_TOP + CARD_A + 410, 0.6);
  clickAt(34.4);
  tween(underline, 34.5, 0.2, { x: 7 * 140 }, 'inOut');
  fadeIn(discharge, 34.6, 0.3);
  const length = Math.ceil(link.getTotalLength());
  link.setAttribute('stroke-dasharray', String(length));
  tween(link, 34.5, 0.6, { strokeDashoffset: [length, 0] }, 'inOut');
  tween(linkEnd, 0, 0, { opacity: [0, 0] });
  pop(linkEnd, 35.0, 0.3);
  hide(rowHighlight);
  tween(rowHighlight, 35.0, 0.3, { opacity: [0, 1], scale: [1.04, 1] });
  cue(34.5, (at) => sfx.swish(at, 0.15));
  cam(35.6, 1.0, 640, 500, 1.25);
  fadeOut(cursor, 35.6, 0.3);
  callout(36.0, 780, 600, 'One click to the source', 38.6);
  fadeOut(link, 38.6, 0.3);
  fadeOut(linkEnd, 38.6, 0.3);
}

// ---------- Scene 8: He stays in control (39–46 s) ----------

function sceneControl() {
  cam(39.0, 0.9, 1585, 600, 1.15);
  fadeIn(cursor, 39.4, 0.2);
  cursorTo(39.4, 1600, 820, 0);
  // Add Card: he picks Pain, and AiDA adds it to the top
  cursorTo(39.6, ...footCenter(2), 0.6);
  clickAt(40.3);
  tween(picker, 40.4, 0.3, { opacity: [0, 1], scale: [0.85, 1] }, 'back');
  cue(40.4, (at) => sfx.pop(at, 880));
  cursorTo(40.9, 1584, 781, 0.4);
  clickAt(41.4);
  fadeIn(pickOn, 41.45, 0.1);
  tween(picker, 41.7, 0.2, { opacity: 0, scale: 0.9 });
  tween(list, 41.8, 0.5, { y: [0, 250] }, 'inOut');
  tween(painCard, 42.1, 0.45, { opacity: [0, 1], y: [-250 - 30, -250], scale: [0.96, 1] });
  cue(42.1, (at) => sfx.lock(at));
  callout(40.6, 1270, 520, 'You stay in control', 45.8);
  // Freeze: the cards hold still while he works
  cursorTo(42.9, ...footCenter(1), 0.5);
  clickAt(43.5);
  fadeIn(freezeOn, 43.55, 0.15);
  tween(frozen, 43.6, 0.35, { opacity: [0, 1], y: [-42, 0] });
  tween(list, 43.6, 0.35, { y: 292 });
  cue(43.55, (at) => sfx.pop(at, 660));
  cursorTo(44.2, 1700, 700, 0.6);
  fadeOut(cursor, 44.8, 0.3);
}

// ---------- Scene 9: Home by one (46–52 s) ----------

function sceneHome() {
  fadeOut(world, 46.0, 0.4);
  const home = el(story, 'a art', { left: 300, top: 360, width: 704, height: 616 }, GOING_HOME);
  tween(home, 46.4, 1.0, { opacity: [0, 1], x: [-900, 0] }, 'out');
  cue(46.4, (at) => sfx.swish(at, 0.25));
  // Every question answered: the note comes back with a check
  tween(sticky, 46.6, 0.7, { x: 0, y: -40, scale: 1, rotate: 3 }, 'inOut');
  tween(stamp, 47.6, 0.35, { opacity: [0, 1], scale: [2, 1], rotate: [-30, -8] }, 'out');
  cue(47.8, (at) => { sfx.slap(at); sfx.chime(at); });
  const times = el(story, 'a clock-chip', {}, '12:45');
  hide(times);
  fadeIn(times, 46.6, 0.3);
  tween(home, 51.0, 0.9, { x: 1800 }, 'in');
  fadeOut(home, 51.7, 0.2);
  [sticky, times].forEach((node) => fadeOut(node, 51.3, 0.4));
}

// ---------- Scene 10: End card (52–60 s) ----------

function sceneEnd() {
  const end = layer(stage, 70);
  const disc = el(end, 'a disc', { left: 960 - 330, top: 280, width: 240, height: 240 }, `<img src="${LOGO}" alt="">`);
  const word = el(end, 'a h wordmark', { left: 960 - 50, top: 296 }, 'AiDA');
  tween(disc, 52.2, 0.6, { opacity: [0, 1], scale: [0.4, 1], rotate: [-20, 0] }, 'back');
  tween(word, 52.5, 0.5, { opacity: [0, 1], x: [-40, 0] });
  cue(52.3, (at) => sfx.chime(at));
  rise(el(end, 'a tagline', { top: 600 }, 'What you need, right now.<br><span class="purple">From across the EHR.</span>'), 53.2, 24);
  rise(el(end, 'a credit', { top: 800 }, 'Andrew Petersen · Lilian Mathis · Christine Ko · Tereese Bangayan · Ian Phan'), 54.4, 16);
  rise(el(end, 'a credit', { top: 846, fontSize: '22px' }, 'UCSC HCI MS · Accenture Capstone 2026'), 54.7, 16);
  fadeOut(end, 59.2, 0.8);
}

sceneGoal();
sceneHunt();
sceneTurn();
sceneOpen();
sceneTasks();
sceneUpdate();
sceneSource();
sceneControl();
sceneHome();
sceneEnd();
music();
cues.sort((p, q) => p.t - q.t);
hide(side);
hide(frozen);

// Captions show the line of narration being spoken
let showCaptions = new URLSearchParams(location.search).has('captions');
hooks.push((t) => {
  const line = showCaptions ? VOICEOVER.findLast(([start]) => start <= t && t < start + 4.2) : null;
  const text = line ? `<span>${line[1]}</span>` : '';
  if (captions.innerHTML !== text) captions.innerHTML = text;
});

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
    : `${now.toFixed(1)} s · Space to ${now > 0 ? 'resume' : 'play'} · ← → scenes · C captions ${showCaptions ? 'on' : 'off'} · R to restart`;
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
  } else if (event.key === 'c' || event.key === 'C') {
    showCaptions = !showCaptions;
    render(now);
    updateHint();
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
