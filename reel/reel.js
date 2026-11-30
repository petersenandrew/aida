// AiDA sizzle reel: 60 seconds, in the style of a product launch video. Short title cards on an
// off-white canvas tell the story; between them, the real product plays on saturated color. Every
// frame of UI is a capture of the running EHR and AiDA component (see capture.mjs), animated with a
// camera and a cursor that clicks where the real elements are (shots/shots.json).
//
// The story: Anne Brooks goes home today, and her nurse has to know what's still left to do. It's
// spread across the chart. AiDA brings it together, notices when the chart changes, saves ticks to
// the chart, links every fact to its source, and lets the nurse add what they need.
//
// Space plays and pauses, R restarts, ← → jump between beats, C shows the voiceover as captions,
// ?t=34 opens at 34 seconds. Everything is on one seekable timeline: `tween` registers a property
// change at an absolute time, `render(t)` works out every element's state at time t, and `cue`
// schedules a Web Audio sound on the same timeline.

// ---------- Timeline ----------

const DURATION = 60;
// Where each beat starts, for ← and →
const SCENES = [0, 2.2, 4.2, 6.2, 9.2, 10.6, 14, 15.6, 21, 22.6, 29.4, 31, 38, 39.6, 44.6, 46.2, 53, 55];

const tracks = new Map(); // element → property → segments, in time order
const hooks = []; // called every frame with t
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
const fadeIn = (node, t, dur = 0.3) => tween(node, t, dur, { opacity: [0, 1] });
const fadeOut = (node, t, dur = 0.3) => tween(node, t, dur, { opacity: 0 });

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
  for (const [key, value] of Object.entries(style)) node.style[key] = typeof value === 'number' ? `${value}px` : value;
  node.innerHTML = html;
  parent.append(node);
  return node;
}
const layer = (parent = stage, z = 0) => el(parent, 'layer', { zIndex: z });
const LOGO = '/sidebar/component/assets/ehr-logo-546-2882.png';
const CURSOR = '<svg viewBox="0 0 28 28"><path d="M4 2l19 11-8.5 1.8L10.6 23z" fill="#141414" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
// Saturated backdrops for the product demos
const COLOR = { purple: '#7500c0', coral: '#ff5a36', amber: '#ffb000', blue: '#2f6fed', green: '#12a37f' };

// The narration, for the voiceover recording and the C captions
const VOICEOVER = [
  [2.4, 'Meet AiDA.'],
  [4.4, 'Anne Brooks goes home today.'],
  [6.4, 'Before she leaves, her nurse has to know what is still left to do.'],
  [9.4, "And it's all over the chart."],
  [14.2, 'AiDA brings it together, right inside the EHR.'],
  [21.2, 'When the chart changes, AiDA notices, and shows exactly what is new.'],
  [29.6, 'Tick off a task, and it is saved to the chart.'],
  [38.2, 'Every card links to its source, one click away.'],
  [44.8, 'Add what you need, and freeze what you are using.'],
  [53.2, 'Anne goes home on time.'],
  [55.4, 'AiDA. What you need, right now, from across the EHR.'],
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
  kick: (at, peak = 0.5) => tone(at, 'sine', 150, 42, 0.13, peak, 0.3),
  hat: (at) => noiseSource(at, 0.06).connect(filtered('highpass', 8000)).connect(envelope(at, 0.05, 0.002, 0.05)),
  clap(at) {
    for (const offset of [0, 0.012, 0.024]) noiseSource(at + offset, 0.12).connect(filtered('bandpass', 1600, 1.4)).connect(envelope(at + offset, 0.14, 0.002, 0.09));
  },
  bass(at, note) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = mtof(note);
    const filter = filtered('lowpass', 600, 4);
    filter.frequency.setValueAtTime(900, at);
    filter.frequency.exponentialRampToValueAtTime(160, at + 0.2);
    osc.connect(filter).connect(envelope(at, 0.12, 0.006, 0.22));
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
  pop: (at, pitch = 620) => tone(at, 'triangle', pitch, pitch * 1.5, 0.07, 0.12, 0.12),
  chime(at) {
    [76, 83, 88].forEach((note, i) => tone(at + i * 0.06, 'sine', mtof(note), mtof(note), 0.01, 0.08, 1.6));
  },
  crash: (at) => noiseSource(at, 1.6).connect(filtered('highpass', 3000)).connect(envelope(at, 0.14, 0.005, 1.4)),
  riser(at, seconds) {
    const filter = filtered('bandpass', 300, 2);
    filter.frequency.setValueAtTime(300, at);
    filter.frequency.exponentialRampToValueAtTime(6000, at + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.22, at + seconds);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds + 0.06);
    gain.connect(bus);
    noiseSource(at, seconds + 0.1).connect(filter).connect(gain);
  },
};

// The music bed, 120 bpm: a pad from the start, drums through the hunt, a breath before AiDA
// arrives, then a full groove with bass and claps under the demos
const CHORDS = [[53, 57, 60, 64], [48, 55, 60, 64], [45, 57, 60, 64], [43, 55, 59, 62]];
function music() {
  const chord = (t) => CHORDS[Math.round(t / 4) % 4];
  for (let t = 0; t < 52; t += 4) cue(t, (at) => sfx.pad(at, chord(t), t === 12 ? 2 : 4.1));
  cue(52, (at) => sfx.pad(at, [48, 55, 60, 64, 67, 74], 8, 0.026));
  for (let k = 0; k * 0.5 < 55; k++) {
    const t = k * 0.5;
    const groove = t >= 14.5 && t < 53;
    if ((t >= 4 && t < 13.5) || groove) cue(t, (at) => sfx.kick(at));
    if ((t >= 6 && t < 13.5) || groove) cue(t + 0.25, (at) => sfx.hat(at));
    if (groove && k % 2 === 1) cue(t, (at) => sfx.clap(at));
    if (groove) cue(t + 0.25, (at) => sfx.bass(at, chord(t)[0] - 12));
  }
  cue(13.2, (at) => sfx.riser(at, 0.8));
  cue(14.0, (at) => { sfx.kick(at, 0.7); sfx.crash(at); });
}

// ---------- Title cards ----------

const cards = layer(stage, 20);
// A centered title card, in from below and out upwards. `html` may hold <u> for a hand-drawn underline
function card(t, out, html, size = 112) {
  const node = el(cards, 'a title', { top: 0, fontSize: `${size}px` }, `<div>${html}</div>`);
  tween(node, t, 0.45, { opacity: [0, 1], y: [40, 0] });
  tween(node, out - 0.3, 0.3, { opacity: 0, y: -30 }, 'in');
  cue(t, (at) => sfx.pop(at, 520));
  // A hand-drawn underline that draws itself under <u>
  for (const word of node.querySelectorAll('u')) {
    word.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 200 20" preserveAspectRatio="none"><path d="M3 13 C 50 4, 120 18, 197 7" fill="none" stroke="#191919" stroke-width="7" stroke-linecap="round" stroke-dasharray="210"/></svg>');
    tween(word.querySelector('path'), t + 0.45, 0.45, { strokeDashoffset: [210, 0] }, 'inOut');
  }
  return node;
}
// The brand moment between scenes: the AiDA mark in a circle on purple, like a mascot
function mascot(t, out) {
  const back = el(stage, 'a backdrop', { background: COLOR.purple, zIndex: 25 });
  tween(back, t, 0.35, { opacity: [0, 1], scale: [0.85, 1] });
  fadeOut(back, out - 0.25, 0.25);
  const disc = el(back, 'a mascot', {}, `<img src="${LOGO}" alt="">`);
  tween(disc, t + 0.1, 0.5, { scale: [0.3, 1], rotate: [-25, 0] }, 'back');
  // A little nod, like a face reacting
  for (let k = 0; k < 2; k++) {
    tween(disc, t + 0.7 + k * 0.4, 0.2, { rotate: 8 }, 'inOut');
    tween(disc, t + 0.9 + k * 0.4, 0.2, { rotate: 0 }, 'inOut');
  }
  cue(t + 0.1, (at) => sfx.chime(at));
}

// ---------- The product, filmed by a camera ----------

const manifest = await (await fetch('./shots/shots.json')).json();
const R = (name) => manifest.rects[name];
const center = (name) => [R(name).x + R(name).w / 2, R(name).y + R(name).h / 2];

const backdrops = layer(stage, 5);
const camera = el(stage, 'camera', { zIndex: 10 });
const screen = el(camera, 'a screen');
const shots = {};
await Promise.all(Object.entries(manifest.shots).map(async ([name, file]) => {
  const img = new Image();
  img.src = `./shots/${file}`;
  img.alt = '';
  img.className = 'shot';
  await img.decode();
  screen.append(img);
  hide(img);
  shots[name] = img;
}));
hide(camera);

let camState = { x: 0, y: 0, s: 1 };
// Puts page point (cx, cy) at the center of the frame, zoomed by s
function cam(t, dur, cx, cy, s) {
  const next = { x: 960 - cx * s, y: 540 - cy * s, s };
  tween(camera, t, dur, { x: [camState.x, next.x], y: [camState.y, next.y], scale: [camState.s, next.s] }, 'inOut');
  camState = next;
}
// Cuts or dissolves from one shot to another. The shot coming in always stacks on top.
let current = null;
const shown = []; // [t, img], in time order
hooks.push((t) => {
  const recent = shown.filter(([at]) => at <= t).slice(-2).map(([, img]) => img);
  for (const img of Object.values(shots)) img.style.zIndex = String(recent.indexOf(img) + 1);
});
function show(t, name, dur = 0.18) {
  const next = shots[name];
  if (next === current) return;
  shown.push([t, next]);
  shown.sort((p, q) => p[0] - q[0]);
  tween(next, t, dur, { opacity: [0, 1] });
  if (current) tween(current, t + dur, 0, { opacity: 0 });
  current = next;
}
function endShot(t) {
  if (current) tween(current, t, 0, { opacity: 0 });
  current = null;
}
// A demo: color fills the frame, then the product slides up into it
function demo(t, out, color, shot, [cx, cy, s]) {
  const back = el(backdrops, 'a backdrop', { background: color });
  fadeIn(back, t, 0.25);
  fadeOut(back, out - 0.2, 0.2);
  cam(t, 0, cx, cy, s);
  tween(camera, t, 0.6, { opacity: [0, 1] });
  tween(screen, t, 0.6, { y: [140, 0] });
  show(t, shot, 0);
  cue(t, (at) => sfx.swish(at, 0.2));
  tween(camera, out - 0.25, 0.25, { opacity: 0 });
  tween(screen, out - 0.25, 0.25, { y: -60 }, 'in');
  endShot(out);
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
  cue(t, (at) => sfx.click(at));
}

// ---------- The story ----------

// 0–4: the AiDA mark, then its name
const intro = el(stage, 'a mascot', { zIndex: 24 }, `<img src="${LOGO}" alt="">`);
tween(intro, 0.2, 0.6, { opacity: [0, 1], scale: [0.4, 1] }, 'back');
fadeOut(intro, 1.0, 0.2);
mascot(1.0, 2.2);
card(2.2, 4.2, 'Meet <u>AiDA</u>');

// 4–10: the goal, and what stands in the way
card(4.2, 6.2, 'Anne Brooks goes home today.');
const before = card(6.2, 9.2, '<span class="lead">Before she leaves:</span><span class="chips"></span>', 96);
const chips = before.querySelector('.chips');
const TASKS = ['PCP follow-up scheduled', 'After-visit summary teach-back', 'Handoff to home health', 'Belongings inventory'];
const chipList = el(chips, 'a chip-list');
TASKS.forEach((text) => el(chipList, 'chip', {}, `<span class="ring"></span>${text}`));
TASKS.forEach((_, i) => {
  tween(chipList, 6.6 + i * 0.6, 0.3, { y: -i * 84 }, 'inOut');
  if (i) cue(6.6 + i * 0.6, (at) => sfx.pop(at, 820));
});
card(9.2, 10.6, 'And it’s all over the chart.');

// 10.6–14: tab after tab in the EHR
const HUNT = [['Orders', 'hunt-orders'], ['Notes', 'hunt-notes'], ['Results', 'hunt-results'], ['Chart Review', 'hunt-chart-review'], ['Intake/Output', 'hunt-intake-output'], ['Navigators', 'hunt-navigators']];
demo(10.6, 14.0, COLOR.blue, 'hunt-summary', [700, 420, 1.15]);
fadeIn(cursor, 10.9, 0.2);
cursorTo(10.9, [700, 300], 0);
HUNT.forEach(([tab, shot], i) => {
  const t = 11.0 + i * 0.48;
  cursorTo(t, center(`tab:${tab}`), 0.25);
  clickAt(t + 0.26);
  show(t + 0.3, shot, 0);
  cam(t + 0.3, 0.4, 700 + (i % 2 ? 30 : -30), 420 + (i % 3) * 20, 1.15 + i * 0.02);
});
fadeOut(cursor, 13.7, 0.2);

// 14–21: AiDA, right inside the EHR
mascot(14.0, 15.6);
demo(15.6, 21.0, COLOR.purple, 'hunt-summary', [960, 540, 0.86]);
fadeIn(cursor, 15.8, 0.2);
cursorTo(15.8, [1100, 400], 0);
cursorTo(16.0, center('launcher'), 0.6);
clickAt(16.7);
show(16.8, 'open', 0.3);
cam(17.3, 1.1, 1610, 560, 1.45);
fadeOut(cursor, 17.3, 0.2);
card(21.0, 22.6, 'It notices when the chart changes.', 100);

// 22.6–29.4: a new care stage; the nurse decides, and only what's new is marked
demo(22.6, 29.4, COLOR.coral, 'open', [1610, 560, 1.45]);
show(23.2, 'notice', 0.3);
cam(23.2, 0.8, 1603, 310, 2.0);
fadeIn(cursor, 23.6, 0.2);
cursorTo(23.6, [1700, 420], 0);
cursorTo(23.8, center('regenerate'), 0.6);
clickAt(24.6);
show(24.75, 'regen-1', 0.15);
cam(24.8, 0.9, 1610, 560, 1.45);
fadeOut(cursor, 24.9, 0.2);
show(25.6, 'updated', 0.3);
cam(25.9, 1.0, 1640, 600, 1.6);
card(29.4, 31.0, 'Tick it off. It’s saved to the chart.', 100);

// 31–38: ticking tasks writes to the EHR's own checklist
demo(31.0, 38.0, COLOR.amber, 'tasks-0', [1603, 440, 1.8]);
fadeIn(cursor, 31.5, 0.2);
cursorTo(31.5, [1700, 640], 0);
[['task-0', 'tasks-1'], ['task-1', 'tasks-2']].forEach(([target, shot], i) => {
  const t = 31.7 + i * 1.3;
  const r = R(target);
  cursorTo(t, [r.x + 12, r.y + r.h / 2], 0.5);
  clickAt(t + 0.6);
  show(t + 0.65, shot, 0.15);
});
// Pull back to show the same tasks moved to Completed in the EHR
cam(34.6, 1.4, 1290, 700, 1.0);
fadeOut(cursor, 34.6, 0.2);
card(38.0, 39.6, 'Every fact, one click from its source.', 96);

// 39.6–44.6: a source link opens the record in the EHR
demo(39.6, 44.6, COLOR.blue, 'tasks-2', [1500, 520, 1.7]);
fadeIn(cursor, 39.9, 0.2);
cursorTo(39.9, [1600, 700], 0);
cursorTo(40.0, center('source'), 0.6);
clickAt(40.8);
show(40.95, 'source', 0.2);
cam(41.2, 1.2, 1000, 560, 0.95);
fadeOut(cursor, 41.2, 0.2);
card(44.6, 46.2, 'Add what you need. Freeze the rest.', 100);

// 46.2–53: Add Card, then Freeze
demo(46.2, 53.0, COLOR.green, 'source', [1610, 640, 1.35]);
fadeIn(cursor, 46.5, 0.2);
cursorTo(46.5, [1600, 800], 0);
cursorTo(46.6, center('add-card'), 0.6);
clickAt(47.3);
show(47.45, 'add-open', 0.2);
cursorTo(47.8, center('add-choice'), 0.5);
clickAt(48.4);
show(48.5, 'add-picked', 0.1);
cursorTo(48.7, center('add-submit'), 0.5);
clickAt(49.3);
show(49.4, 'add-writing', 0.15);
show(50.1, 'add-done', 0.3);
cam(50.1, 0.9, 1610, 560, 1.4);
// In close on the footer: hovering shows the label, and Freeze turns into Unfreeze
cam(51.0, 0.7, 1760, 1000, 2.2);
cursorTo(51.0, center('freeze'), 0.6);
show(51.6, 'freeze-hover', 0.15);
clickAt(52.0);
show(52.1, 'freeze', 0.15);
fadeOut(cursor, 52.7, 0.2);

// 53–60: the payoff, then the end card
card(53.0, 55.0, 'Anne goes home on time.');
const end = layer(stage, 30);
const endMark = el(end, 'a end-mark', {}, `<span class="mascot-sm"><img src="${LOGO}" alt=""></span><span>AiDA</span>`);
tween(endMark, 55.2, 0.6, { opacity: [0, 1], scale: [0.85, 1] }, 'back');
cue(55.2, (at) => sfx.chime(at));
const tag = el(end, 'a end-line', {}, 'What you need, right now. From across the EHR.');
tween(tag, 55.9, 0.5, { opacity: [0, 1], y: [20, 0] });
const credit = el(end, 'a end-credit', {}, 'Andrew Petersen · Lilian Mathis · Christine Ko · Tereese Bangayan · Ian Phan<br><small>UCSC HCI MS · Accenture Capstone 2026</small>');
tween(credit, 56.8, 0.5, { opacity: [0, 1], y: [16, 0] });
fadeOut(end, 59.2, 0.8);

music();
cues.sort((p, q) => p.t - q.t);

// Captions show the line of narration being spoken
const captions = el(stage, 'a captions');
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
    : `${now.toFixed(1)} s · Space to ${now > 0 ? 'resume' : 'play'} · ← → beats · C captions ${showCaptions ? 'on' : 'off'} · R to restart`;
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
hint.textContent = 'Loading…';
document.fonts.ready.then(() => {
  updateHint();
  requestAnimationFrame(frame);
});
