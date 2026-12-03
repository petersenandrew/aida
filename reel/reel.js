// AiDA sizzle reel, text-led: 86 seconds in 13 scenes, built to docs/AiDA Sizzle Reel Text-Led
// Revision (Build Spec).pdf. On-screen text carries every key message, so the reel works muted; the
// voiceover only adds personality. Every frame of UI is a capture of the running EHR and AiDA
// component (see capture.mjs), animated with a camera and a cursor that lands where the real elements
// are (shots/shots.json).
//
// Space plays and pauses, R restarts, ← → jump between scenes, C shows the voiceover as captions,
// ?t=34 opens at 34 seconds. Everything is on one seekable timeline: `tween` registers a property
// change at an absolute time, `render(t)` works out every element's state at time t, and `cue`
// schedules a Web Audio sound on the same timeline.

// ---------- Timeline ----------

// Scene 11's call was re-timed around the recorded voiceover, so everything from its last exchange on
// (the pin, Scenes 12 and 13) runs LATE seconds after the times it was first written at. Scenes 12-13
// keep their written times and are placed as a block with SHIFT.
const LATE = 3.3; // 2.7 for the re-timed call, and 0.6 more so "Pin what matters." holds before Scene 12's zoom
// Added to the time of every tween and cue while it is set (only around Scenes 12-13)
let SHIFT = 0;
const DURATION = 95.5 + LATE; // the tagline's second half lands at 93.5 (written time), then about 2 s of hold
// A product beat plays between Scenes 01 and 02. It is written on its own stretch of the timeline,
// BEAT_START to 0, and playback splices it in at BEAT_AT, so every scene keeps its time.
// The beat is hidden for now (SHOW_BEAT): playback goes straight from Scene 01 to Scene 02, and the
// beat's sounds don't play. Set it to true to splice the beat back in.
const SHOW_BEAT = false;
// The voiceover (with the caller's murmur) and the music bed are produced separately for now, so the
// reel plays only its interface sound effects (clicks, swishes, pops, the phone ring). Set these to
// true to hear the drafts again.
const PLAY_VO = false;
const PLAY_MUSIC = false;
const PLAY_AMBIENCE = false; // the hospital bed, monitor beeps and overhead page
// The interface sounds other than the mouse click (swishes, pops, chimes, the phone ring, ...) are
// muted for now; their cues stay in place. Set it to true to hear them again (music and ambience use
// the same sounds, so they also need it).
const PLAY_SFX = false;
const BEAT_AT = 6;
const BEAT_START = -5;
const BEAT = SHOW_BEAT ? -BEAT_START : 0;
// Where each scene starts (spec timing table), for ← and →
const SCENES = [0, ...(SHOW_BEAT ? [BEAT_START] : []), 6, 15, 24, 31, 35, 40, 45, 56, 62.5, 68.5, 84.5 + LATE, 87.5 + LATE];

const tracks = new Map(); // element → property → segments, in time order
const hooks = []; // called every frame with t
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

// Animates `props` of `node` from time t over dur seconds. A value is either the target (starting
// from where the previous tween of that property ended) or [from, to]. Before its first tween, a
// property holds that tween's starting value.
function tween(node, t, dur, props, ease = 'out') {
  t += SHIFT;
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
      // A flip is 3D only while it turns: at rest (a multiple of 180°) it is drawn flat, front or back
      // up, so the browser draws it sharp at its real size instead of keeping a 3D layer's blurry copy
      const resting = 'rotateY' in v && v.rotateY % 180 === 0;
      if ('rotateY' in v) {
        node.classList.toggle('flat', resting);
        node.classList.toggle('flipped', resting && (v.rotateY / 180) % 2 === 1);
      }
      const turn = 'rotateY' in v && !resting ? `perspective(2400px) rotateY(${v.rotateY}deg) ` : '';
      // A stacked card tilts back from its top edge (styles.css .stacked .card: perspective(1100px) rotateX(-20deg)),
      // applied after the move so the card tilts in place instead of moving toward the camera
      const tilt = v.rotateX ? `perspective(1100px) rotateX(${v.rotateX}deg) ` : '';
      node.style.transform = `${turn}translate(${v.x ?? 0}px, ${v.y ?? 0}px) rotate(${v.rotate ?? 0}deg) scale(${v.scale ?? 1}) ${tilt}`;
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
  for (const [key, value] of Object.entries(style)) node.style[key] = typeof value === 'number' && key !== 'zIndex' ? `${value}px` : value;
  node.innerHTML = html;
  parent.append(node);
  return node;
}
const layer = (parent = stage, z = 0) => el(parent, 'layer', { zIndex: z });
const CURSOR = '<svg viewBox="0 0 28 28"><path d="M4 2l19 11-8.5 1.8L10.6 23z" fill="#141414" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
// The sidebar's category colors (aida-sidebar.js), for the glows in Scene 06
const CATEGORY = {
  background: { ink: '#DE4690', glow: '#FFE5F3' },
  clinical: { ink: '#175190', glow: '#D5E9FF' },
  care: { ink: '#566B32', glow: '#E5F8BF' },
  discharge: { ink: '#7500C0', glow: '#E6DCFF' },
};

// The voiceover: [start, file in reel/vo/, speaker, line]. It is optional audio: each file plays if it
// exists, and every scene is timed to its on-screen text, so the reel works without them. It never
// reads the on-screen text aloud. Scene 11's lines also show in the call transcript.
const VOICEOVER = [
  [0.8, 'vo_s01_nurse.wav', 'Nurse', 'Hi, I’m a nurse. This is where I live most of my day.'],
  [6.2, 'vo_s02_nurse_1.wav', 'Nurse', 'Take discharge, for example.'],
  [8.0, 'vo_s02_nurse_2.wav', 'Nurse', 'Orders, flowsheets, results, notes…'],
  [11.6, 'vo_s02_nurse.wav', 'Nurse', 'One patient. So many tabs.'],
  [24.8, 'vo_s04_nurse.wav', 'Nurse', 'Oh, what’s this?'],
  [26.0, 'vo_s04_aida_1.wav', 'AiDA', 'Hi, I’m AiDA. I adapt to how you work, right inside your EHR.'],
  [30.6, 'vo_s04_aida_2.wav', 'AiDA', 'Let me bring everything a little closer.'],
  [32.3, 'vo_s05_aida.wav', 'AiDA', 'First, I see where your patient is in their care.'],
  [35.3, 'vo_s06_aida.wav', 'AiDA', 'Then I gather what’s relevant from across the chart,'],
  [40.5, 'vo_s07_aida.wav', 'AiDA', 'and put it all in one place, easy to scan.'],
  [45.3, 'vo_s08_aida_1.wav', 'AiDA', 'But I don’t just bring it together.'],
  [47.5, 'vo_s08_aida_2.wav', 'AiDA', 'I read what kind of information it is,'],
  [49.9, 'vo_s08_aida_3.wav', 'AiDA', 'and build the interface that fits it best.'],
  [52.6, 'vo_s08_aida_4.wav', 'AiDA', 'So every card gets the layout that suits it.'],
  [56.5, 'vo_s09_aida.wav', 'AiDA', 'As you move through the chart, I adapt to the task at hand.'],
  [62.7, 'vo_s10_aida_1.wav', 'AiDA', 'Curious where something came from?'],
  [64.6, 'vo_s10_aida_2.wav', 'AiDA', 'Just click to see the original record, right in your EHR.'],
  [70.5, 'vo_s11_nurse_1.wav', 'Nurse', 'Hello?'],
  [73.6, 'vo_s11_nurse_2.wav', 'Nurse', 'An update on discharge readiness?'],
  [77.4, 'vo_s11_nurse_3.wav', 'Nurse', 'I’ve got it right here.'],
  [79.95, 'vo_s11_nurse_4.wav', 'Nurse', 'Looks like three main things left.'],
  [85.45, 'vo_s11_nurse_5.wav', 'Nurse', 'I’ll keep an eye on it.'],
  [85.2 + LATE, 'vo_s12_nurse.wav', 'Nurse', 'Thanks, AiDA!'],
  [86.2 + LATE, 'vo_s12_aida.wav', 'AiDA', 'Anytime!'],
  // The tagline is said as it is revealed: its first half by AiDA, its second by the nurse
  [91.4 + LATE, 'vo_s13_aida.wav', 'AiDA', 'Adaptive by design,'],
  [93.05 + LATE, 'vo_s13_nurse.wav', 'Nurse', 'nurse-led by choice.'],
];

// ---------- Audio ----------

let ctx = null;
let bus = null;
let noise = null;
const cues = [];
const cue = (t, play) => cues.push({ t: t + SHIFT, play });
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const voice = {}; // VO file → decoded buffer, for the files that exist
let clickSample = null;

function startAudio() {
  if (ctx) return;
  ctx = new AudioContext();
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  fetch('./sfx/click.wav').then((response) => response.arrayBuffer()).then((data) => ctx.decodeAudioData(data)).then((buffer) => { clickSample = buffer; }, () => {});
  const missing = [];
  Promise.all((PLAY_VO ? VOICEOVER : []).map(async ([, file]) => {
    try {
      const response = await fetch(`./vo/${file}`);
      if (!response.ok || !/audio/.test(response.headers.get('content-type') ?? '')) throw new Error();
      voice[file] = await ctx.decodeAudioData(await response.arrayBuffer());
    } catch {
      missing.push(file);
    }
  })).then(() => missing.length && console.info(`Voiceover not recorded yet (the reel plays without it): ${missing.join(', ')}`));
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
// A gain that fades in, holds and fades out, for sustained sounds
function held(at, level, seconds, fade = 0.3) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + fade);
  gain.gain.setValueAtTime(level, at + seconds - fade);
  gain.gain.linearRampToValueAtTime(0, at + seconds);
  gain.connect(bus);
  return gain;
}
function noiseSource(at, seconds, loop = false) {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = loop;
  if (loop) {
    source.start(at, Math.random());
    source.stop(at + seconds);
  } else source.start(at, Math.random(), seconds);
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
  hat: (at, peak = 0.05) => noiseSource(at, 0.06).connect(filtered('highpass', 8000)).connect(envelope(at, peak, 0.002, 0.05)),
  clap(at) {
    for (const offset of [0, 0.012, 0.024]) noiseSource(at + offset, 0.12).connect(filtered('bandpass', 1600, 1.4)).connect(envelope(at + offset, 0.12, 0.002, 0.09));
  },
  bass(at, note) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = mtof(note);
    const filter = filtered('lowpass', 600, 4);
    filter.frequency.setValueAtTime(900, at);
    filter.frequency.exponentialRampToValueAtTime(160, at + 0.2);
    osc.connect(filter).connect(envelope(at, 0.1, 0.006, 0.22));
    osc.start(at);
    osc.stop(at + 0.35);
  },
  pad(at, notes, seconds, level = 0.018, fade = 0.5) {
    const filter = filtered('lowpass', 1300);
    filter.connect(held(at, level, seconds + 0.3, fade));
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
    // The recorded mouse click (sfx/click.wav, cut from docs/clicking.wav so its transient is 1 ms in)
    if (clickSample) {
      const source = ctx.createBufferSource();
      source.buffer = clickSample;
      const level = ctx.createGain();
      level.gain.value = 0.45;
      source.connect(level).connect(bus);
      source.start(Math.max(ctx.currentTime, at - 0.001));
      return;
    }
    for (const [offset, volume, frequency] of [[0, 0.9, 3400], [0.07, 0.45, 2600]]) {
      noiseSource(at + offset, 0.03).connect(filtered('bandpass', frequency, 1.4)).connect(envelope(at + offset, volume, 0.001, 0.025));
    }
  },
  key: (at) => noiseSource(at, 0.03).connect(filtered('bandpass', 1900, 1.2)).connect(envelope(at, 0.12, 0.001, 0.03)),
  // A swish of air: noise swept up then down through a band-pass filter
  swish(at, volume = 0.2) {
    const filter = filtered('bandpass', 400, 1.2);
    filter.frequency.setValueAtTime(400, at);
    filter.frequency.exponentialRampToValueAtTime(2600, at + 0.18);
    filter.frequency.exponentialRampToValueAtTime(600, at + 0.4);
    noiseSource(at, 0.45).connect(filter).connect(envelope(at, volume, 0.12, 0.28));
  },
  pop: (at, pitch = 620, peak = 0.12) => tone(at, 'triangle', pitch, pitch * 1.5, 0.07, peak, 0.12),
  // The light UI sound each headline lands on
  tick: (at) => tone(at, 'sine', 1600, 2300, 0.04, 0.035, 0.1),
  chime(at, peak = 0.08) {
    [76, 83, 88].forEach((note, i) => tone(at + i * 0.06, 'sine', mtof(note), mtof(note), 0.01, peak, 1.6));
  },
  // AiDA's signature: a pop with a short bright tail
  signature(at) {
    sfx.pop(at, 700, 0.14);
    [88, 95].forEach((note, i) => tone(at + 0.05 + i * 0.05, 'sine', mtof(note), mtof(note), 0.01, 0.05, 0.7));
  },
  shimmer(at) {
    for (let i = 0; i < 9; i++) tone(at + i * 0.045, 'sine', 2200 + i * 330, 2200 + i * 330, 0.01, 0.025, 0.6);
  },
  crash: (at) => noiseSource(at, 1.6).connect(filtered('highpass', 3000)).connect(envelope(at, 0.1, 0.005, 1.4)),
  riser(at, seconds) {
    const filter = filtered('bandpass', 300, 2);
    filter.frequency.setValueAtTime(300, at);
    filter.frequency.exponentialRampToValueAtTime(6000, at + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.18, at + seconds);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds + 0.06);
    gain.connect(bus);
    noiseSource(at, seconds + 0.1).connect(filter).connect(gain);
  },
  // Hospital ambience, in short overlapping pieces so it survives seeking: a room hum and far-off talk.
  // The level ramps from `from` to `to` across the piece, and each piece fades in and out on an
  // equal-power curve, so overlapping pieces add up to a steady bed with no dip at the seams.
  ambience(at, seconds, from, to, fade = 0.6) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(from, at);
    out.gain.linearRampToValueAtTime(to, at + seconds);
    out.connect(bus);
    const curve = (f) => Float32Array.from({ length: 32 }, (_, i) => f((i / 31) * (Math.PI / 2)));
    const shape = ctx.createGain();
    shape.gain.value = 0;
    shape.gain.setValueCurveAtTime(curve(Math.sin), at, fade);
    shape.gain.setValueCurveAtTime(curve(Math.cos), at + seconds - fade, fade);
    shape.connect(out);
    noiseSource(at, seconds, true).connect(filtered('lowpass', 500)).connect(shape);
    // the talk swells and fades smoothly instead of jumping, which clicked
    const swell = ctx.createGain();
    swell.gain.value = 0.3;
    for (let k = 0; k < seconds / 0.16; k++) swell.gain.setTargetAtTime(Math.random() ** 2, at + k * 0.16, 0.06);
    const talk = ctx.createGain();
    talk.gain.value = 0.9;
    noiseSource(at, seconds, true).connect(filtered('bandpass', 520, 1.6)).connect(swell).connect(talk).connect(shape);
  },
  monitor: (at) => tone(at, 'sine', 980, 980, 0.01, 0.018, 0.14),
  overhead(at) {
    tone(at, 'sine', mtof(79), mtof(79), 0.01, 0.025, 0.9);
    tone(at + 0.45, 'sine', mtof(75), mtof(75), 0.01, 0.025, 1.1);
  },
  // A phone ringing in the room: a soft two-note chime, like a smartphone's, not a landline buzz
  ring(at) {
    [88, 83, 88, 83].forEach((note, i) => {
      const t = at + i * 0.15;
      tone(t, 'sine', mtof(note), mtof(note), 0.01, 0.04, 0.35);
      tone(t, 'triangle', mtof(note + 12), mtof(note + 12), 0.01, 0.006, 0.2);
    });
  },
  // The caller, muffled through the handset: a buzzy voice-like tone in syllables, no words
  caller(at, seconds) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const syllables = ctx.createGain();
    for (let k = 0; k < seconds / 0.13; k++) {
      const t = at + k * 0.13;
      osc.frequency.setValueAtTime(170 + Math.random() * 60, t);
      syllables.gain.setTargetAtTime(Math.random() < 0.25 ? 0 : 0.4 + Math.random() * 0.6, t, 0.03);
    }
    osc.connect(filtered('bandpass', 650, 1.3)).connect(filtered('lowpass', 1100)).connect(syllables).connect(held(at, 0.11, seconds, 0.05));
    osc.start(at);
    osc.stop(at + seconds);
  },
  hangUp(at) {
    tone(at, 'sine', 660, 660, 0.01, 0.04, 0.1);
    tone(at + 0.12, 'sine', 495, 495, 0.01, 0.04, 0.14);
  },
};
if (!PLAY_SFX) for (const name of Object.keys(sfx)) if (name !== 'click') sfx[name] = () => {};

// The music bed, 120 bpm. It starts at AiDA's reveal, plays a full groove under the quick feature
// scenes, thins out for the source link, and drops out for the phone call.
const CHORDS = [[53, 57, 60, 64], [48, 55, 60, 64], [45, 57, 60, 64], [43, 55, 59, 62]];
function music() {
  const chord = (t) => CHORDS[Math.floor((t - 26) / 4) % 4];
  // The last of these holds a little longer, through the longer Scene 09
  for (let t = 26; t < 62; t += 4) cue(t, (at) => sfx.pad(at, chord(t), t === 58 ? 5.6 : 4.1));
  // Into the call, the last chord rings out over a slow fade instead of stopping
  cue(63.5, (at) => sfx.pad(at, chord(62), 5.8, 0.018, 2.4));
  for (let t = 26; t < 68.4; t += 0.5) {
    const groove = t >= 31 && t < 62.5;
    if (groove || (t < 31 && t % 1 === 0)) cue(t, (at) => sfx.kick(at, groove ? 0.32 : 0.21));
    // After the groove the hi-hats thin out, then fade away by the time the phone rings
    const hat = t >= 62.5 ? 0.03 * Math.min(1, Math.max(0, (68.3 - t) / 2.3)) : 0.045;
    if (t >= 27 && hat > 0.003) cue(t + 0.25, (at) => sfx.hat(at, hat));
    if (groove && t % 1 === 0.5) cue(t, (at) => sfx.clap(at));
    if (groove) cue(t + 0.25, (at) => sfx.bass(at, chord(t)[0] - 12));
  }
  cue(30.2, (at) => sfx.riser(at, 0.8));
  cue(31.0, (at) => { sfx.kick(at, 0.42); sfx.crash(at); });
  // The outro: after the call hangs up, the G chord comes back quietly under "Thanks, AiDA!" and
  // resolves to C as the logo draws, with a bell note climbing the C chord on each of the logo's
  // beats; it all rings out under the final hold
  // (the ending plays LATE seconds after its written times, like Scenes 12-13)
  cue(85.2 + LATE, (at) => sfx.pad(at, CHORDS[3], 2.6, 0.012, 1.2));
  cue(87.5 + LATE, (at) => sfx.pad(at, CHORDS[1], 7.2, 0.017, 2.8));
  [[87.75, 72], [88.5, 76], [89.3, 79], [90.7, 84], [93.05, 88]].forEach(([t, note], i) => cue(t + LATE, (at) => {
    tone(at, 'sine', mtof(note), mtof(note), 0.01, 0.028 - i * 0.003, 1.8);
    tone(at, 'triangle', mtof(note + 12), mtof(note + 12), 0.01, 0.005, 0.9);
  }));
}
// Hospital ambience through Act 1 (and the product beat), lighter under the call, gone by the logo.
// Its pieces are laid every 2 s on the video's clock, so the bed runs straight through the beat.
function ambience() {
  const level = (t) => (t < 14 ? 0.035 : t < 17 ? 0.035 * (17 - t) / 3 : t < 68.5 ? 0 : t < 84.5 + LATE ? 0.022 : 0.022 * Math.max(0, 87.5 + LATE - t) / 3);
  const fromVideo = (v) => (v < BEAT_AT ? v : v < BEAT_AT + BEAT ? v - BEAT_AT + BEAT_START : v - BEAT);
  for (let v = 0.4; v < 87.5 + LATE + BEAT; v += 2) {
    const [from, to] = [level(fromVideo(v)), level(fromVideo(v + 2.6))];
    if (Math.max(from, to) > 0.002) cue(fromVideo(v), (at) => sfx.ambience(at, 2.6, from, to));
  }
  [2.2, 5.1, 7.9, 13.0].forEach((t) => cue(t, (at) => sfx.monitor(at)));
  cue(11.2, (at) => sfx.overhead(at));
}

// ---------- The product, filmed by a camera ----------

const manifest = await (await fetch('./shots/shots.json')).json();
const R = (name) => manifest.rects[name];
const center = (name) => [R(name).x + R(name).w / 2, R(name).y + R(name).h / 2];

const camera = el(stage, 'camera', { zIndex: 10 });
const lens = el(camera, 'a', { left: 0, top: 0, width: 1920, height: 1080, transformOrigin: '0 0' }); // carries the camera's zoom (see camTo)
const screen = el(lens, 'a screen');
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

let camState = { x: 0, y: 0, s: 1 };
// Sets the camera's transform directly: page point p shows at frame point x + p·s
function camTo(t, dur, next, ease = 'inOut') {
  tween(camera, t, dur, { x: [camState.x, next.x], y: [camState.y, next.y], scale: [camState.s, next.s] }, ease);
  camState = next;
}
// The camera is one GPU layer (.camera, will-change), so its moves are smooth. A layer that scales itself
// up is drawn at 1x and stretched, which blurs zoomed shots, so the zoom is drawn inside the layer
// instead (on `lens`), at the largest scale of the current move (the current scale at rest), and the
// layer itself only ever scales down, which keeps every detail. Chrome redraws the layer only when
// that inner scale changes: as a zoom-in starts, and as a move ends.
let cameraTracks = null;
hooks.push((t) => {
  cameraTracks ??= tracks.get(camera);
  const scales = cameraTracks.get('scale');
  const s = valueAt(scales, t);
  const move = scales.find((seg) => t >= seg.t0 && t < seg.t1);
  const k = move ? Math.max(move.a, move.b) : s;
  camera.style.transform = `translate(${valueAt(cameraTracks.get('x'), t)}px, ${valueAt(cameraTracks.get('y'), t)}px) scale(${s / k})`;
  lens.style.transform = `scale(${k})`;
});
// Puts page point (cx, cy) at the center of the frame, zoomed by s
const cam = (t, dur, cx, cy, s, ease) => camTo(t, dur, { x: 960 - cx * s, y: 540 - cy * s, s }, ease);
// Framings: the product full screen, or smaller under the headline band (Notion-style)
const FULL = [960, 540, 1];
const BAND = [960, 408, 0.76];
// The headline band leaves the top 230 px of the frame clear; this zooms in without crossing it
const bandAt = (cx, s) => [cx, (540 - 230) / s, s];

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

// A piece of a capture, placed where it is on the page (or relative to `origin` inside `parent`)
function crop(shot, r, { parent = screen, origin = [0, 0], z = 6, className = '' } = {}) {
  const h = Math.min(r.h, 1080 - r.y);
  const node = el(parent, `a crop ${className}`, {
    left: r.x - origin[0], top: r.y - origin[1], width: r.w, height: h, zIndex: z,
    backgroundImage: `url(./shots/${manifest.shots[shot]})`, backgroundPosition: `${-r.x}px ${-r.y}px`,
  });
  hide(node);
  return node;
}
const rect = (x, y, w, h) => ({ x, y, w, h });
// Softly blurs part of the page under a headline, so the text reads and the EHR stays recognizable
function blurOver(t, out, r = rect(0, 0, 1920, 1080)) {
  const pane = el(screen, 'a blur-pane', { left: r.x, top: r.y, width: r.w, height: r.h, zIndex: 4 });
  tween(pane, t, 0.45, { opacity: [0, 1] });
  fadeOut(pane, out, 0.4);
  return pane;
}
// A blur that stops at the sidebar's edge (x 1286) leaves the EHR's sidebar pull tab, right on that
// edge, bunched up and peeking out, since a blur can't spread past its own edge. So such a blur runs on
// 24 px under the sidebar (BLUR_TO), and sharp copies of the sidebar, from whichever capture is showing
// ([time, shot, dissolve] as show() was given them), cover the overlap. They start 1 px in, since at
// x 1286 the 2x captures' smoothing pulls in the tab's dark rim as a thin line.
const BLUR_TO = 1310;
function sharpSidebar(off, changes, r = rect(1287, 60, 633, 1020)) {
  changes.forEach(([t, shot, dur = 0], i) => {
    const node = crop(shot, r, { z: 5 });
    tween(node, t, Math.max(dur, 0.01), { opacity: [0, 1] });
    const next = changes[i + 1];
    fadeOut(node, next ? next[0] + (next[2] ?? 0) : off, 0);
  });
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
function clickAt(t, sound = true) {
  tween(cursorIn, t, 0.07, { scale: [1, 0.8] });
  tween(cursorIn, t + 0.07, 0.14, { scale: 1 });
  const ripple = el(screen, 'a ripple', { left: cursorAt[0] - 25, top: cursorAt[1] - 25 });
  hide(ripple);
  const s = 1 / camState.s;
  tween(ripple, t, 0.4, { opacity: [0.9, 0], scale: [0.3 * s, 1.4 * s] });
  if (sound) cue(t, (at) => sfx.click(at));
}
// A soft purple outline that pulses around a page rect, to point at a real element
function highlight(t, out, r, pad = 6) {
  const ring = el(screen, 'a ring-hl', { left: r.x - pad, top: r.y - pad, width: r.w + pad * 2, height: r.h + pad * 2, zIndex: 15 });
  tween(ring, t, 0.35, { opacity: [0, 1], scale: [1.08, 1] }, 'back');
  fadeOut(ring, out - 0.3, 0.3);
}

// ---------- On-screen text ----------

const overlay = layer(stage, 40);
const TOP = [960, 118]; // the headline band above the product
const CENTER = [960, 540];

// The one headline component every scene uses: one short line, sentence case, with the key phrase
// in <b> (AiDA purple), and an optional smaller subline. It slides up and fades in, holds, and fades
// out. `at` is its center on the frame.
function headline(t, out, html, { at = TOP, sub = '', size = 64, layer = overlay } = {}) {
  const wrap = el(layer, 'a hl-wrap', { left: at[0] - 900, top: at[1], width: 1800 });
  const node = el(wrap, 'headline', {}, `<div class="hl" style="font-size:${size}px">${html}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`);
  tween(node, t, 0.38, { opacity: [0, 1], y: [28, 0] }, 'back');
  tween(node, out - 0.25, 0.25, { opacity: 0 });
  if (sub) tween(node.querySelector('.sub'), t + 0.25, 0.38, { opacity: [0, 1], y: [16, 0] }, 'back');
  cue(t, (at) => sfx.tick(at));
  // Readability: hold at least 1.5 s, or 0.3 s a word
  const words = node.querySelector('.hl').textContent.trim().split(/\s+/).length;
  const hold = out - 0.25 - (t + 0.38);
  if (hold < Math.max(1.5, 0.3 * words) - 0.01) console.warn(`Headline holds ${hold.toFixed(2)} s: ${node.textContent}`);
  return node;
}

// A burned-in caption in a dark pill in the lower third, for a line said on screen (Scene 12)
function caption(t, out, text, { x = 960 } = {}) {
  const wrap = el(overlay, 'a hl-wrap', { left: x - 700, top: 962, width: 1400 });
  const node = el(wrap, 'caption', {}, text);
  tween(node, t, 0.2, { opacity: [0, 1], y: [10, 0] });
  fadeOut(node, out - 0.2, 0.2);
}

// ---------- Product beat (after Scene 01): how AiDA fixes it ----------

// Right after "Where nurses spend hours every shift.", a brief look at AiDA and what it does before
// the story dives into the problem. It stays in the EHR so nothing cuts: it opens on the frame Scene 01
// ends on (the Summary page, full screen), the page softens and AiDA's sidebar slides in at its place
// on the right while the line comes up on the left, then the sidebar slides away and the page clears,
// back on the frame Scene 02 starts from. It is written at BEAT_START–0 and spliced in after Scene 01
// (see Playback); the sidebar holds still, with no slow zoom.
const beat = el(stage, 'a teaser', { zIndex: 80, background: 'var(--paper)' });
tween(beat, BEAT_START, 0, { opacity: [1, 1] });
tween(beat, 0, 0, { opacity: [0, 0] });
const beatPage = el(beat, 'a beat-page', { backgroundImage: `url(./shots/${manifest.shots['hunt-summary']})` });
const beatBlur = el(beatPage, 'a blur-pane', { left: 0, top: 0, width: 1920, height: 1080 });
tween(beatBlur, BEAT_START + 0.1, 0.45, { opacity: [0, 1] });
tween(beatBlur, -0.5, 0.45, { opacity: 0 });
const BEAT_PANEL = rect(1287, 113, 633, 967); // 1 px inside the sidebar's edges, as PANEL is (Scene 07)
const beatPanel = el(beatPage, 'a teaser-panel', {
  left: BEAT_PANEL.x, top: BEAT_PANEL.y, width: BEAT_PANEL.w, height: BEAT_PANEL.h, borderRadius: 0,
  backgroundImage: `url(./shots/${manifest.shots.open})`, backgroundPosition: `${-BEAT_PANEL.x}px ${-BEAT_PANEL.y}px`,
});
tween(beatPanel, BEAT_START + 0.25, 0.7, { x: [BEAT_PANEL.w + 40, 0] }, 'out');
tween(beatPanel, -0.75, 0.55, { x: BEAT_PANEL.w + 40 }, 'in');
cue(BEAT_START + 0.25, (at) => sfx.swish(at, 0.14));
cue(-0.75, (at) => sfx.swish(at, 0.1));
headline(BEAT_START + 0.45, -0.55, '<b>AiDA</b> brings the right information to you.', { at: [640, 500], sub: 'Less searching across tabs. More time for patients.', layer: el(beat, 'layer') });
cue(BEAT_START + 0.3, (at) => sfx.chime(at, 0.06));

// ---------- Act 1. A nurse's everyday workflow ----------

// Scene 01 (0–6): a computer desktop; the nurse opens the EHR
const black = el(stage, 'a backdrop', { background: '#000', zIndex: 70 });
fadeOut(black, 0.4, 0.7);
const desktop = el(stage, 'a desktop', { zIndex: 3 });
// A generic workstation, after the designer's reference (docs/designer feedback): a blue wallpaper of
// soft flowing shapes, the hospital's shortcuts in two columns on the left, and a taskbar with start,
// search, pinned apps (the EHR among them), the tray and the clock
el(desktop, 'a wallpaper', {}, `<svg viewBox="0 0 1920 1080" width="1920" height="1080">
  <defs>
    <linearGradient id="wp-sky" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0a2f9c"/><stop offset=".55" stop-color="#2b63d6"/><stop offset="1" stop-color="#8fb8f4"/></linearGradient>
    <linearGradient id="wp-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9d4fb"/><stop offset=".45" stop-color="#4f86ea"/><stop offset="1" stop-color="#0d36ad"/></linearGradient>
    <linearGradient id="wp-b" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8c8fa"/><stop offset=".5" stop-color="#3a72e2"/><stop offset="1" stop-color="#0a2c97"/></linearGradient>
    <linearGradient id="wp-c" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0b2f9f"/><stop offset=".6" stop-color="#2e66dc"/><stop offset="1" stop-color="#cfe0fd"/></linearGradient>
    <filter id="wp-shade" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="28"/></filter>
  </defs>
  <rect width="1920" height="1080" fill="url(#wp-sky)"/>
  <path d="M520 1080 C 640 760, 980 560, 1300 520 C 1560 490, 1760 600, 1920 760 L1920 1080 Z" fill="#06227a" opacity=".55" filter="url(#wp-shade)"/>
  <path d="M600 1080 C 700 780, 960 560, 1280 470 C 1520 400, 1760 420, 1920 520 L1920 1080 Z" fill="url(#wp-c)"/>
  <path d="M760 760 C 900 520, 1160 330, 1440 300 C 1640 280, 1800 360, 1920 460 L1920 640 C 1760 520, 1560 480, 1360 520 C 1120 570, 920 680, 760 760 Z" fill="url(#wp-a)"/>
  <path d="M980 620 C 1100 380, 1340 180, 1600 150 C 1740 134, 1850 170, 1920 220 L1920 380 C 1800 300, 1640 280, 1480 320 C 1290 370, 1120 480, 980 620 Z" fill="url(#wp-b)"/>
  <path d="M600 1080 C 700 780, 960 560, 1280 470 C 1520 400, 1760 420, 1920 520" fill="none" stroke="#dbe8ff" stroke-width="1.5" opacity=".3"/>
  <path d="M760 760 C 900 520, 1160 330, 1440 300 C 1640 280, 1800 360, 1920 460" fill="none" stroke="#eef4ff" stroke-width="1.5" opacity=".4"/>
  <path d="M980 620 C 1100 380, 1340 180, 1600 150 C 1740 134, 1850 170, 1920 220" fill="none" stroke="#eef4ff" stroke-width="1.5" opacity=".4"/>
  <path d="M1180 1080 C 1260 900, 1440 780, 1660 760 C 1780 750, 1870 770, 1920 790 L1920 1080 Z" fill="url(#wp-a)" opacity=".9"/>
</svg>`);
const ICON = {
  pc: '<svg viewBox="0 0 48 48"><defs><linearGradient id="i-pc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fc4ff"/><stop offset="1" stop-color="#1767d6"/></linearGradient></defs><rect x="5" y="7" width="38" height="26" rx="2.5" fill="#2a3442"/><rect x="7" y="9" width="34" height="22" rx="1" fill="url(#i-pc)"/><path d="M20 33h8l1.5 6h-11z" fill="#9aa7b6"/><rect x="14" y="39" width="20" height="3" rx="1.5" fill="#c3ccd6"/></svg>',
  bin: '<svg viewBox="0 0 48 48"><path d="M11 12h26l-2.6 29a2.5 2.5 0 0 1-2.5 2.2H16.1a2.5 2.5 0 0 1-2.5-2.2z" fill="#e9f1fb" fill-opacity=".85" stroke="#b5c4d6" stroke-width="1.2"/><rect x="9" y="8.5" width="30" height="4.5" rx="1.5" fill="#d3deeb" stroke="#b5c4d6" stroke-width="1"/><path d="M24 20l4 6.5h-8zM17.5 33l3.6-6 3.4 6zM30.5 33l-3.4-6 3.6-.2z" fill="#3aa0e8"/></svg>',
  ehr: '<svg viewBox="0 0 48 48"><rect x="5" y="5" width="38" height="38" rx="7" fill="#fff" stroke="#d6dbe3"/><text x="24" y="29.5" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-style="italic" font-size="15" fill="#d62a2a" letter-spacing="-0.5">EHR</text></svg>',
  globe: '<svg viewBox="0 0 48 48"><defs><radialGradient id="i-gl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#8fd6ff"/><stop offset="1" stop-color="#1667c9"/></radialGradient></defs><circle cx="24" cy="24" r="18" fill="url(#i-gl)"/><path d="M13 16c4 1 6 4 5 7s3 4 2 8-4 3-5 6M30 9c-2 3 0 5 3 6s5 4 3 7-1 6 2 8" fill="none" stroke="#5fcf7a" stroke-width="4" stroke-linecap="round" opacity=".9"/></svg>',
  folder: '<svg viewBox="0 0 48 48"><path d="M4 13a3 3 0 0 1 3-3h11l4 4h19a3 3 0 0 1 3 3v3H4z" fill="#e8a922"/><rect x="4" y="17" width="40" height="23" rx="3" fill="#ffc83d"/><rect x="4" y="17" width="40" height="5" rx="2" fill="#ffd767"/></svg>',
  people: '<svg viewBox="0 0 48 48"><path d="M4 13a3 3 0 0 1 3-3h11l4 4h19a3 3 0 0 1 3 3v3H4z" fill="#e8a922"/><rect x="4" y="17" width="40" height="23" rx="3" fill="#ffc83d"/><circle cx="19" cy="26" r="3.6" fill="#c46f1a"/><circle cx="29" cy="26" r="3.6" fill="#c46f1a"/><path d="M12.5 36c.8-3.6 3.4-5.4 6.5-5.4s5.7 1.8 6.5 5.4zM22.5 36c.8-3.6 3.4-5.4 6.5-5.4s5.7 1.8 6.5 5.4z" fill="#c46f1a"/></svg>',
  forms: '<svg viewBox="0 0 48 48"><path d="M4 13a3 3 0 0 1 3-3h11l4 4h19a3 3 0 0 1 3 3v3H4z" fill="#e8a922"/><rect x="14" y="9" width="20" height="24" rx="1.5" fill="#fff" stroke="#d6dbe3"/><path d="M18 15h12M18 19h12M18 23h8" stroke="#8aa0b8" stroke-width="1.6"/><rect x="4" y="21" width="40" height="19" rx="3" fill="#ffc83d"/></svg>',
  pdf: '<svg viewBox="0 0 48 48"><path d="M11 5h18l9 9v29H11z" fill="#fff" stroke="#c9d2dd"/><path d="M29 5v9h9" fill="#e6ebf1" stroke="#c9d2dd"/><path d="M15 20h18M15 24h18M15 28h12" stroke="#a9b7c7" stroke-width="1.5"/><rect x="18" y="31" width="22" height="10" rx="2" fill="#e0322f"/><text x="29" y="39" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="7.5" fill="#fff">PDF</text></svg>',
  rx: '<svg viewBox="0 0 48 48"><rect x="6" y="6" width="36" height="36" rx="7" fill="#1f9e57"/><text x="24" y="33" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="22" fill="#fff">Rx</text></svg>',
  calendar: '<svg viewBox="0 0 48 48"><rect x="6" y="9" width="36" height="33" rx="4" fill="#fff" stroke="#c9d2dd"/><path d="M6 13a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v5H6z" fill="#e0322f"/><rect x="14" y="5" width="3" height="8" rx="1.5" fill="#6b7785"/><rect x="31" y="5" width="3" height="8" rx="1.5" fill="#6b7785"/><g fill="#5b8fd6"><rect x="11" y="22" width="5" height="4"/><rect x="19" y="22" width="5" height="4"/><rect x="27" y="22" width="5" height="4"/><rect x="11" y="29" width="5" height="4"/><rect x="19" y="29" width="5" height="4"/><rect x="27" y="29" width="5" height="4"/><rect x="11" y="36" width="5" height="3"/><rect x="19" y="36" width="5" height="3"/></g></svg>',
  headset: '<svg viewBox="0 0 48 48"><path d="M10 27v-3a14 14 0 0 1 28 0v3" fill="none" stroke="#1767d6" stroke-width="4"/><rect x="6" y="25" width="9" height="13" rx="3.5" fill="#2a86f0"/><rect x="33" y="25" width="9" height="13" rx="3.5" fill="#2a86f0"/><path d="M38 37c0 4-4 6-9 6" fill="none" stroke="#1767d6" stroke-width="2.5"/><circle cx="27" cy="43" r="2.5" fill="#1767d6"/></svg>',
};
const SHORTCUTS = [
  ['pc', 'This PC'], ['bin', 'Recycle Bin'],
  ['ehr', 'EHR'], ['globe', 'Hospital Intranet'],
  ['folder', 'Clinical Resources'], ['folder', 'Policies &amp; Procedures'],
  ['people', 'Unit Resources'], ['pdf', 'Patient Education'],
  ['forms', 'Downtime Forms'], ['rx', 'Drug Reference'],
  ['calendar', 'Staff Scheduling'], ['headset', 'IT Help Desk'],
];
SHORTCUTS.forEach(([icon, name], i) => el(desktop, 'a shortcut', { left: 18 + (i % 2) * 104, top: 14 + Math.floor(i / 2) * 116 }, `${ICON[icon]}<span>${name}</span>`));
const TRAY = '<svg viewBox="0 0 24 24"><path d="M7 15l5-5 5 5" fill="none" stroke="#1b1b1b" stroke-width="1.8"/></svg><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="1.5" fill="none" stroke="#1b1b1b" stroke-width="1.6"/><path d="M9 20h6M12 17v3" stroke="#1b1b1b" stroke-width="1.6"/></svg><svg viewBox="0 0 24 24"><path d="M4 10h4l5-4v12l-5-4H4z" fill="#1b1b1b"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="#1b1b1b" stroke-width="1.6"/></svg>';
const PINNED_APPS = [
  ['web', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#2563c9" stroke-width="1.8"/><path d="M3.5 12h17M12 3.5c3.2 3 3.2 14 0 17M12 3.5c-3.2 3-3.2 14 0 17" fill="none" stroke="#2563c9" stroke-width="1.5"/></svg>'],
  ['files', '<svg viewBox="0 0 24 24"><path d="M3 7a1.5 1.5 0 0 1 1.5-1.5h5l2 2h8A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" fill="#ffc83d"/><path d="M3 10h18" stroke="#e8a922" stroke-width="1.2"/></svg>'],
  ['mail', '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2" fill="#2f7bea"/><path d="M4 7l8 6 8-6" fill="none" stroke="#fff" stroke-width="1.6"/></svg>'],
  ['chat', '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" fill="#7b5cd6"/><path d="M8 9h8M8 12h5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>'],
  ['ehr', ICON.ehr],
];
const TASKBAR_Y = 1028;
const APP_X = (i) => 322 + i * 54;
const START = `<svg viewBox="0 0 24 24">${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `<circle cx="${6 + c * 6}" cy="${6 + r * 6}" r="1.7" fill="#1b4fa8"/>`)).join('')}</svg>`;
const SEARCH = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="#1b1b1b" stroke-width="2"/><path d="M15 15l5 5" stroke="#1b1b1b" stroke-width="2" stroke-linecap="round"/></svg>';
const taskbar = el(desktop, 'a taskbar', { top: TASKBAR_Y }, `<span class="start">${START}</span><span class="search">${SEARCH}Search</span><span class="divider"></span>${PINNED_APPS.map(([name, glyph], i) => `<span class="app ${name}" style="left:${APP_X(i)}px">${glyph}</span>`).join('')}<span class="tray">${TRAY}</span><span class="clock">10:30 AM<br>10/31/2026</span>`);
const running = el(taskbar.querySelector('.app.ehr'), 'running');
hide(running);
fadeIn(running, 2.45, 0.2);
fadeOut(desktop, 5.9, 0.4);
const EHR_ICON = [APP_X(4) + 22, TASKBAR_Y + 26];
cue(0.9, (at) => [0, 0.11, 0.19, 0.34, 0.42, 0.6].forEach((d) => sfx.key(at + d)));
// The cursor here is on the desktop, outside the camera
const deskCursor = el(stage, 'a cursor', { zIndex: 8 });
el(deskCursor, 'cursor-in', {}, CURSOR);
tween(deskCursor, 1.3, 0.25, { opacity: [0, 1], x: [1180, 1180], y: [760, 760], scale: [1.3, 1.3] });
tween(deskCursor, 1.6, 0.7, { x: EHR_ICON[0] + 4, y: EHR_ICON[1] - 6 }, 'inOut');
tween(deskCursor.firstChild, 2.35, 0.07, { scale: [1, 0.8] });
tween(deskCursor.firstChild, 2.42, 0.14, { scale: 1 });
cue(2.35, (at) => sfx.click(at));
fadeOut(deskCursor, 2.6, 0.2);
// The EHR window opens the way a minimized window restores: from half size just above the taskbar,
// leaning toward its icon, it fades in and grows quickly to fill the screen
const RESTORE_S = 0.5;
const restoreAt = [960 + (EHR_ICON[0] - 960) * 0.5, TASKBAR_Y - 540 * RESTORE_S - 8]; // the small window's center
camState = { x: restoreAt[0] - 960 * RESTORE_S, y: restoreAt[1] - 540 * RESTORE_S, s: RESTORE_S };
hide(camera);
fadeIn(camera, 2.45, 0.14);
camTo(2.45, 0.4, { x: 0, y: 0, s: 1 }, 'out');
cue(2.45, (at) => sfx.swish(at, 0.18));
show(2.45, 'hunt-summary', 0);
blurOver(3.3, 5.6);
headline(3.4, 5.85, 'Where nurses spend <b>hours</b> every shift.', { at: CENTER, size: 72 });

// Scene 02 (6–15): tab after tab, and the information piles up
// TODO(spec): the "15+ tasks" figure still needs its research source (open item). The demo chart's
// own Discharge Checklist shows 16 tasks not completed.
cam(6.0, 0.8, ...BAND);
fadeIn(cursor, 6.4, 0.2);
cursorTo(6.4, [760, 420], 0);
const HUNT = [
  // [tab, shot, time of the click, pieces of that tab's page that lift out of it]
  ['Summary', 'hunt-summary', 6.6, [rect(653, 227, 413, 88), rect(653, 489, 413, 266)]],
  ['Orders', 'hunt-orders', 7.55, [rect(1282, 318, 620, 215), rect(232, 662, 1032, 128)]],
  ['Chart Review', 'hunt-chart-review', 8.5, [rect(222, 318, 980, 75)]],
  ['Flowsheets', 'hunt-flowsheets', 9.4, [rect(402, 222, 744, 270)]],
  ['Results', 'hunt-results', 10.2, [rect(1036, 224, 582, 222)]],
  ['Notes', 'hunt-notes', 10.9, [rect(828, 320, 1060, 260)]],
  ['Navigators', 'hunt-navigators', 11.45, [rect(384, 268, 1100, 238)]],
  ['Intake/Output', 'hunt-intake-output', 11.8, [rect(230, 400, 1300, 260)]],
];
// Where the pieces land: a growing, messy pile in the lower half, under the tab bar they came from
const PILE = [[600, 700, -7], [1160, 660, 5], [880, 820, 3], [1350, 800, -4], [560, 900, 6], [1040, 720, -3], [1240, 930, 8], [760, 640, -9], [1100, 880, -6], [700, 780, 4]];
let pile = 0;
const pieces = [];
HUNT.forEach(([tab, shot, t, lifts], i) => {
  if (i) {
    cursorTo(t - 0.32, center(`tab:${tab}`), 0.28);
    clickAt(t);
    show(t + 0.04, shot, 0);
  }
  lifts.forEach((r, k) => {
    const lift = t + 0.25 + k * 0.22;
    const [px, py, turn] = PILE[pile++];
    const piece = crop(shot, r, { z: 9 + pile, className: 'piece' });
    const s = Math.min(0.62, 520 / r.w);
    fadeIn(piece, lift, 0.08);
    tween(piece, lift, 0.18, { scale: [1, 1.05] });
    tween(piece, lift + 0.18, 0.5, { x: px - (r.x + r.w / 2), y: py - (r.y + Math.min(r.h, 1080 - r.y) / 2), scale: s, rotate: turn }, 'back');
    cue(lift, (at) => sfx.pop(at, 520 + pile * 40, 0.09));
    pieces.push(piece);
  });
});
fadeOut(cursor, 12.1, 0.2);
// "15+ tasks" is the scene's number, so it lands huge in the middle of the frame, over the pile as
// it grows (the designer's storyboard, docs/designer feedback). It punches in and holds while the tabs
// keep giving up pieces under it.
const stat = el(el(overlay, 'a hl-wrap', { left: 60, top: 560, width: 1800 }), 'big-stat', {}, '<div class="kicker">Discharge:</div><div class="num"><b>15+</b> tasks</div>');
tween(stat, 6.4, 0.45, { opacity: [0, 1], scale: [1.25, 1] }, 'back');
tween(stat, 9.05, 0.25, { opacity: 0, scale: 0.96 });
cue(6.4, (at) => sfx.tick(at));
headline(11.4, 14.6, 'Scattered across <b>every tab</b>.');
// The pile falls away as the questions begin
pieces.forEach((piece, i) => tween(piece, 14.5 + i * 0.02, 0.45, { opacity: 0, scale: 0.3 }, 'in'));

// Scene 03 (15–24): What if?
cam(14.6, 0.8, ...FULL);
show(15.4, 'hunt-summary', 0.6); // back on Summary under the questions, for Scene 04
// White with soft glows in the cards' corner-glow colors: a lavender one stays low on the left, and
// the one at the top right slowly turns from blue to pink to purple with the questions. Each glow
// drifts the whole time and the colors overlap as they change, so nothing pops.
const whatIfBg = el(stage, 'a whatif-bg', { zIndex: 20 });
tween(whatIfBg, 14.7, 0.8, { opacity: [0, 1] });
fadeOut(whatIfBg, 23.3, 1.0);
const blob = (color, x, y, size) => el(whatIfBg, 'blob', { left: x - size / 2, top: y - size / 2, width: size, height: size, background: `radial-gradient(circle, ${color}, ${color}00 70%)` });
const low = blob('#e4d2ff', 160, 1000, 1000);
tween(low, 14.7, 9.6, { x: [0, 140], y: [0, -70], scale: [1, 1.08] }, 'linear');
const SWITCH = [18.15, 20.9]; // when the questions change
['#cfe1ff', '#ffd3e8', '#e2c4ff'].forEach((color, i) => {
  const high = blob(color, 1560, 140, 1100);
  tween(high, i ? SWITCH[i - 1] - 0.9 : 14.7, i ? 1.8 : 0.8, { opacity: [0, 1] }, 'inOut');
  if (i < 2) tween(high, SWITCH[i] - 0.9, 1.8, { opacity: 0 }, 'inOut');
  tween(high, 14.7, 9.6, { x: [90 - i * 30, -90 - i * 30], y: [-40 + i * 20, 40 + i * 20], scale: [0.95, 1.08] }, 'linear');
});
const PHRASES = ['finding information was effortless?', 'the right information came to you?', 'your EHR adapted to your workflow?'];
const whatIf = headline(15.4, 23.8, 'What if', { at: [960, 490], size: 72 });
const swap = el(whatIf, 'swap', {}, `<div class="swap-list">${PHRASES.map((p) => `<div><b>${p}</b></div>`).join('')}</div>`);
const swapList = swap.firstChild;
PHRASES.forEach((_, i) => {
  if (!i) return;
  const t = 15.4 + i * 2.75;
  tween(swapList, t, 0.55, { y: -i * 96 }, 'inOut');
  cue(t, (at) => sfx.swish(at, 0.08));
});

// ---------- Act 2. Meet AiDA ----------

// Scene 04 (24–31): the AiDA icon pops, the nurse opens it, and the sidebar slides in
// The camera closes in on the button (centered low enough that the frame stays on the page) and holds
// there until the click, then pulls back out as the sidebar slides in
cam(23.9, 0.9, 1327, 540 / 2.4, 2.4);
// The button, rebuilt from the component's own markup and logo (chrome.css .aida-ehr-launcher), so it
// stays sharp zoomed in: the capture has it only a few dozen pixels across. None of the blue header
// zooms with it.
const launcher = el(screen, 'a launcher', { left: R('launcher').x, top: R('launcher').y, width: R('launcher').w, height: R('launcher').h, zIndex: 12 },
  '<span class="launcher-inner"><img src="/sidebar/component/assets/ehr-logo-546-2882.png" alt=""></span>');
hide(launcher);
tween(launcher, 24.6, 0.05, { opacity: [0, 1] });
tween(launcher, 24.6, 0.7, { scale: [0.3, 1.6] }, 'elastic');
tween(launcher, 25.4, 0.35, { scale: 1 }, 'inOut');
fadeOut(launcher, 26.1, 0.1);
cue(24.6, (at) => sfx.signature(at));
highlight(24.7, 25.9, R('launcher'), 8);
fadeIn(cursor, 24.9, 0.2);
cursorTo(24.9, [1500, 380], 0);
cursorTo(25.0, center('launcher'), 0.6);
clickAt(25.95, false); // no click sound on the AiDA button
// The sidebar slides in with the EHR's 16 px strip at its left edge (and the pull tab on it), which the
// sidebar-open page gains, so the strip arrives with the sidebar instead of appearing at the end. It
// starts on the strip's border line, so the 2x capture's smoothing picks up nothing beside it.
const SIDEBAR = rect(1269, 61, 651, 1019);
const ROOM_AT = 26.05; // the slide, and the page making room for it
const ROOM = 0.55;
const slideIn = crop('loading', SIDEBAR, { z: 8 }); // no shadow: the EHR's pane has none (ehr.css .compare-pane), so it lands as the capture has it
tween(slideIn, ROOM_AT, 0.05, { opacity: [0, 1] });
tween(slideIn, ROOM_AT, ROOM, { x: [640, 0] }, 'out');
cue(ROOM_AT, (at) => sfx.swish(at, 0.14));
// The page makes room for the sidebar as it slides in, the way the EHR does, instead of cutting to the
// sidebar-open layout afterwards (that cut reflowed the whole page at once and pulled the eye off the
// sidebar). The cards' three columns narrow to their sidebar-open widths, each cross-fading from its
// full-width content to its rewrapped content, and the header's right-hand icons and the tab row's +
// ride left with the page's edge. All of it lands exactly on the sidebar-open capture, which takes over.
// Columns and groups are as the two captures lay them out (measured from them).
const roomLayer = [];
const roomEl = (node) => { roomLayer.push(node); return node; };
const CANVAS = '#eef7fe'; // the page's background (ui/src/tokens.css --color-canvas)
roomEl(el(screen, 'a', { left: 230, top: 222, width: 1690, height: 858, zIndex: 7, background: CANVAS })); // over the old cards
roomEl(el(screen, 'a', { left: 1269, top: 112, width: 651, height: 110, zIndex: 7, background: CANVAS })); // over the old header icons
const COLUMNS = [
  // [x and width on the full-width page, x and width with the sidebar open]
  [[230, 420], [230, 344]],
  [[652, 419], [576, 343]],
  [[1073, 420], [921, 344]],
];
COLUMNS.forEach(([[x0, w0], [x1, w1]]) => {
  const box = roomEl(el(screen, 'a clip', { left: x0, top: 222, width: w0, height: 858, zIndex: 7 }));
  const from = crop('hunt-summary', rect(x0, 222, w0, 858), { parent: box, origin: [x0, 222] });
  const to = crop('loading', rect(x1, 222, w1, 858), { parent: box, origin: [x1, 222] });
  tween(from, 0, 0, { opacity: [1, 1] });
  // a quick swap at the move's midpoint: a slow cross-fade showed both wrappings at once
  tween(from, ROOM_AT + 0.2, 0.15, { opacity: 0 }, 'inOut');
  tween(to, ROOM_AT + 0.2, 0.15, { opacity: [0, 1] }, 'inOut');
  tween(box, ROOM_AT, ROOM, { x: [0, x1 - x0], width: [w0, w1] }, 'out');
});
// the header's right-hand icons and its toolbar's right-hand group, which stay right-aligned to the
// page: they move with its right edge, 649 px
[rect(1795, 118, 112, 36), rect(1532, 188, 376, 30)].forEach((r) => {
  const group = roomEl(crop('hunt-summary', r, { z: 7 }));
  tween(group, ROOM_AT, ROOM, { x: [0, -649] }, 'out');
});
// the patient banner's pull tab overlaps the cards' left edge; keep it on top of the old-cards plate
roomEl(crop('hunt-summary', rect(219, 495, 17, 90), { z: 7 }));
// all of it shows only for the slide (crops start hidden; the plates and column boxes are hidden here)
roomLayer.forEach((node) => {
  if (!tracks.get(node)?.get('opacity')) hide(node);
  tween(node, ROOM_AT, 0.01, { opacity: [0, 1] });
  fadeOut(node, ROOM_AT + ROOM, 0);
});
// The tab row: with the sidebar open, Flowsheets and MAR no longer fit and + follows History. The end
// of the row fades to the sidebar-open one early in the slide, and a plain stretch of tab bar (ehr.css
// .activity-tabs: --color-activity-tabs-bg, with its --color-activity-content-border line) covers the
// tabs that no longer fit until the sidebar slides over them.
const tabsEnd = crop('loading', rect(1180, 61, 89, 51), { z: 7 });
const tabBar = el(screen, 'a', { left: 1269, top: 61, width: 651, height: 51, zIndex: 7, background: '#dbf1fe', boxShadow: 'inset 0 -1px #aec8d5' });
hide(tabBar);
for (const node of [tabsEnd, tabBar]) {
  tween(node, ROOM_AT + 0.05, 0.2, { opacity: [0, 1] }, 'inOut');
  fadeOut(node, ROOM_AT + ROOM, 0);
}
show(ROOM_AT + ROOM, 'loading', 0);
// AiDA's loading animation, as the component draws it (styles.css .loading-orbits): a large glow
// fixed at the center of the loading view, and a small glow orbiting it once every 3.8 s. The capture
// froze it mid-orbit, so it is redrawn over that still from the component's own images, and plays the
// whole time the loading view is on screen. It rides the sliding sidebar in, and fades out as the
// cards drop in in Scene 06.
const ORBITS = '/sidebar/component/assets/';
const ORB_CENTER = [1586, 343]; // the large glow's center in the capture, on the sidebar's center line
const ORBIT_R = 82.3; // from the small orb's place on its track
const spinner = el(screen, 'a', { left: 0, top: 0, width: 1920, height: 1080, zIndex: 9 });
tween(spinner, 26.05, 0.55, { x: [640, 0] }, 'out');
el(spinner, 'a', { left: ORB_CENTER[0] - 126, top: 226, width: 252, height: 230, background: '#f5f5f5' }); // the sidebar's background (styles.css .sidebar); the loading view has none of its own
// the patch covers the capture's frozen glow until the finished sidebar takes over; only the orbs fade
const orbs = el(spinner, 'a', { left: 0, top: 0 });
el(orbs, 'a orb-img', { left: ORB_CENTER[0] - 62.2, top: ORB_CENTER[1] - 62.2, width: 124.4, height: 124.4 }, `<img src="${ORBITS}6e5bb048-68d1-40b1-a004-858d60cade3c.svg" alt="">`);
const smallOrb = el(orbs, 'a orb-img', { left: 0, top: 0, width: 76.8, height: 76.8 }, `<img src="${ORBITS}e6144c30-3a00-409f-9946-b7c60fd3c269.svg" alt="">`);
hooks.push((t) => {
  const on = t >= 26.05 && t < WRITTEN + 0.05;
  spinner.style.visibility = on ? '' : 'hidden';
  if (!on) return;
  const angle = ((45 + ((t - 26.05) / 3.8) * 360) * Math.PI) / 180;
  smallOrb.style.transform = `translate(${ORB_CENTER[0] + Math.cos(angle) * ORBIT_R - 38.4}px, ${ORB_CENTER[1] + Math.sin(angle) * ORBIT_R - 38.4}px)`;
});
tween(orbs, 36.1, 0.25, { opacity: [1, 0] });
// The header has its finished layout from the start: the patient's name, the MRN, and the four stage
// dots where they end up. Only the stage reads "Identifying care stage" (the loading view's words)
// until AiDA finds it in Scene 05. It rides the sliding sidebar in with the spinner.
const HEADER = R('aida-header');
const header = el(screen, 'a', { left: 0, top: 0, width: 1920, height: 1080, zIndex: 12 });
hide(header);
tween(header, 26.05, 0.01, { opacity: [0, 1] });
tween(header, 26.05, 0.55, { x: [640, 0] }, 'out');
const headerFace = crop('open', HEADER, { parent: header, z: 1 });
headerFace.style.boxShadow = '0 16px 20px -6px #e6dcffa6'; // the glow under it, as the component draws it (styles.css .patient-header)
tween(headerFace, 0, 0, { opacity: [1, 1] });
// the loading view's label, lowered 6.5 px onto the line where the finished header sets the stage
const findingStage = crop('loading', rect(1766, 135, 144, 22), { parent: header, origin: [0, -6.5], z: 2 });
tween(findingStage, 0, 0, { opacity: [1, 1] });
fadeOut(slideIn, 26.85, 0);
fadeOut(cursor, 26.2, 0.2);
cam(25.95, 1.0, ...FULL.slice(0, 2), 0.9);
blurOver(27.0, 30.6, rect(0, 112, BLUR_TO, 968));
sharpSidebar(31.05, [[26.9, 'loading']]);
headline(27.1, 30.7, 'Meet <b>AiDA</b>.', { at: [675, 560], size: 72, sub: 'An adaptive AI sidebar, inside your EHR.' });

// ---------- Act 3. Adaptive AI ----------
// Scenes 05–07 are one fast triplet: same headline position and motion, music only

// Scene 05 (31–35): AiDA works out the care stage
// The camera pushes in on the top of the sidebar: the gray stage dots scan while AiDA works it out,
// with the processing glow spinning below. Then the stage appears and it pushes in on the four dots.
cam(30.6, 1.4, 1560, 288, 1.7);
cue(31.1, (at) => sfx.swish(at, 0.1));
// The band above stays clear for the headline while the product fills the frame
const bandFade = el(stage, 'a band-fade', { zIndex: 39 });
hide(bandFade);
fadeIn(bandFade, 31.0, 0.5);
fadeOut(bandFade, 34.2, 0.5);
const DOTS = R('stage-dots');
const DOT_X = (i) => DOTS.x + 4 + i * 12; // the four dots' centers, 12 px apart
const DOTS_Y = 181.75; // their center line in the finished header (measured from the capture)
// The capture's own (already filled) dots stay under a white patch until the drawn ones match them
const dotPatch = el(header, 'a', { left: DOTS.x - 4, top: DOTS.y - 4, width: DOTS.w + 8, height: DOTS.h + 8, zIndex: 3, background: '#fff' });
fadeOut(dotPatch, 34.0, 0);
const stageDots = el(header, 'a', { left: 0, top: 0, zIndex: 4 });
fadeOut(stageDots, 34.0, 0);
const scan = [0, 1, 2, 3].map((i) => el(header, 'a scan-dot', { left: DOT_X(i) - 4, top: DOTS_Y - 4, zIndex: 5 }));
const shimmer = el(screen, 'a shimmer', { left: 1500, top: 455, width: 230, height: 36, zIndex: 9 }, '<i></i>');
hooks.push((t) => {
  const on = t >= 31.1 && t < 32.6;
  scan.forEach((dot, i) => { dot.style.opacity = on && Math.floor((t - 31.1) / 0.18) % 4 === i ? 1 : 0; });
  shimmer.style.opacity = on ? 1 : 0;
  shimmer.firstChild.style.transform = `translateX(${(((t - 31.1) / 0.9) % 1) * 360 - 120}px)`;
});
// The stage is found: the label turns to Planning, the dots fill 1, 2, 3 in order, and the camera
// pushes in on them
fadeOut(findingStage, 32.55, 0.25);
cue(32.55, (at) => sfx.pop(at, 880, 0.12));
cam(32.65, 0.7, 1684, 174, 2.6);
// Drawn as the component's stage images draw them (assets for 258-2966 imgProperty1Stage1-4: 8 px dots
// 12 px apart, joined edge to edge by 4x1 px links; #7500C0 filled, #D9D9D9 not). Each link fills
// with the dot it leads to, so no gray gap shows between two filled dots.
const DOT_FILL = '#7500C0';
[0, 1, 2].forEach((i) => {
  el(stageDots, 'a stage-link', { left: DOT_X(i) + 4, top: DOTS_Y - 0.5, width: 4 });
  if (i > 1) return;
  const fill = el(stageDots, 'a stage-link', { left: DOT_X(i) + 4, top: DOTS_Y - 0.5, width: 4, background: DOT_FILL });
  hide(fill);
  tween(fill, 32.95 + (i + 1) * 0.25, 0.08, { opacity: [0, 1] });
});
[0, 1, 2, 3].forEach((i) => {
  el(stageDots, 'a stage-dot', { left: DOT_X(i) - 4, top: DOTS_Y - 4 });
  if (i > 2) return;
  const at = 32.95 + i * 0.25;
  const fill = el(stageDots, 'a stage-dot', { left: DOT_X(i) - 4, top: DOTS_Y - 4, background: DOT_FILL });
  hide(fill);
  tween(fill, at, 0.08, { opacity: [0, 1] });
  tween(fill, at, 0.3, { scale: [1.6, 1] }, 'back');
  cue(at, (a) => sfx.pop(a, 900 + i * 140, 0.07));
});
const ring = el(screen, 'a dot-ring', { left: DOT_X(2) - 9, top: DOTS_Y - 9, zIndex: 15 });
hide(ring);
for (const t of [33.5, 33.9]) tween(ring, t, 0.45, { opacity: [1, 0], scale: [0.8, 2.2] }, 'out');
cam(34.0, 0.7, ...BAND);
headline(31.3, 34.75, 'Understands the <b>care stage</b>.');

// Scene 06 (35–40): AiDA reaches across the EHR. Tab after tab along the top lights up in a category
// color and sends dots of that color down into AiDA's cards. Items on the page in view light up too and
// shrink into dots of their own, so it's clear the dots are pieces of the chart.
// The dots are collected first (where and when each leaves, in its category's colors); once all are
// known, each is sent to the line of an AiDA card it becomes (see the cards below)
const dotSpecs = [];
const sendDot = (go, from, colors) => dotSpecs.push({ go, from, colors, lands: go + DOT_FLIGHT });
const DOT_FLIGHT = 0.85;
const SOURCES = [
  // [tab, category, card it feeds]
  ['Summary', 'discharge', 'card-1'],
  ['Chart Review', 'background', 'card-0'],
  ['Results', 'clinical', 'card-0'],
  ['Notes', 'clinical', 'card-0'],
  ['Orders', 'care', 'card-1'],
  ['Intake/Output', 'care', 'card-0'],
  ['Navigators', 'discharge', 'card-1'],
];
SOURCES.forEach(([tab, category, target], i) => {
  const { ink, glow } = CATEGORY[category];
  const r = R(`tab:${tab}`);
  const t = 35.8 + i * 0.12; // right after the items on the page, at the same pace
  const lit = el(screen, 'a tab-glow', { left: r.x - 3, top: r.y - 3, width: r.w + 6, height: r.h + 6, zIndex: 14, borderColor: ink, boxShadow: `0 0 18px 4px ${glow}, inset 0 0 12px ${glow}` });
  tween(lit, t, 0.3, { opacity: [0, 1], scale: [1.15, 1] }, 'back');
  fadeOut(lit, t + 1.1, 0.4);
  cue(t, (at) => sfx.pop(at, 560 + i * 70, 0.07));
  // Two dots from each tab, curving down into the card
  for (const k of [0, 1]) sendDot(t + 0.15 + k * 0.22, [r.x + r.w / 2, r.y + r.h], CATEGORY[category]);
});
// Items on Summary › Overview, the page in view: each lights up, shrinks into a dot, and the dot flies in
const ITEMS = [
  // [the item on the page, category, card it feeds]
  [rect(240, 388, 318, 60), 'background', 'card-0'], // principal problem: the hip fracture
  [rect(932, 300, 142, 20), 'clinical', 'card-0'], // Hemoglobin 9.6 g/dL L
  [rect(588, 584, 176, 20), 'care', 'card-1'], // Enoxaparin 40 mg SC daily
  [rect(932, 683, 112, 20), 'discharge', 'card-1'], // Riley Chen, PT, DPT
];
ITEMS.forEach(([r, category, target], i) => {
  const { ink, glow } = CATEGORY[category];
  const t = 35.2 + i * 0.15; // one after another, flowing straight on into the tabs
  const lit = el(screen, 'a tab-glow', { left: r.x - 5, top: r.y - 4, width: r.w + 10, height: r.h + 8, zIndex: 14, borderColor: ink, boxShadow: `0 0 18px 4px ${glow}, inset 0 0 12px ${glow}` });
  hide(lit);
  tween(lit, t, 0.3, { opacity: [0, 1], scale: [1.15, 1] }, 'back');
  // The item shrinks into its center, where its dot appears (no lift: growing would show the cut's edge)
  const piece = crop('loading', r, { z: 13 });
  tween(piece, t + 0.35, 0.01, { opacity: [0, 1] });
  tween(piece, t + 0.5, 0.3, { scale: [1, 0.05], opacity: 0 }, 'in');
  tween(lit, t + 0.5, 0.3, { scale: 0.05, opacity: 0 }, 'in');
  cue(t, (at) => sfx.pop(at, 640 + i * 90, 0.07));
  sendDot(t + 0.72, [r.x + r.w / 2, r.y + r.h / 2], { ink, glow });
});
cam(36.0, 1.6, ...bandAt(1100, 0.8));
// The cards appear first, empty: each card's own background with just its category and title (and
// MD Notes' ring). Then every dot flies to a line of a card and becomes it: the line writes itself in,
// left to right, as the dot lands. The cards' blank backgrounds are made from the capture itself, each
// line painted over with the background just above and below it.
const CARD_LINES = [
  // [card, its rect, the lines (or items: a note with its date) that write in, page y from–to]
  ['card-0', R('card-0'), [[407, 415], [450, 487], [522, 559], [594, 631], [689, 697]]],
  ['card-1', rect(R('card-1').x, R('card-1').y, R('card-1').w, 1020 - R('card-1').y), [[880, 890], [916, 930], [958, 971], [999, 1010]]],
];
const LINE_X = 1308; // from just inside the cards' left edge, so the task checkboxes are included
const LINE_W = 590;
const LINE_PAD = 9; // clear of the task checkboxes' circles, so painting a line out leaves no trace of them
// a line's band, kept inside its card (the last task sits right at the card's cut, above the footer)
const lineSpan = (r, from, to) => [Math.max(r.y, from - LINE_PAD), Math.min(r.y + r.h - 1, to + LINE_PAD)];
function blankCard(r, lines, z) {
  // the component's card (styles.css .card): rounded, with its soft shadow. A card the footer cuts off
  // (it reaches the footer's border at 1020) keeps square bottom corners and no shadow under that edge.
  const cut = r.y + r.h >= 1020;
  const node = el(screen, 'a', {
    left: r.x, top: r.y, width: r.w, height: r.h, zIndex: z, overflow: 'hidden',
    borderRadius: cut ? '24px 24px 0 0' : '24px', boxShadow: '0 4px 16px -4px #30203f14',
    clipPath: cut ? 'inset(-30px -30px 0 -30px)' : 'none',
  });
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { width: '100%', height: '100%', display: 'block' });
  node.append(canvas);
  const image = new Image();
  image.onload = () => {
    const D = image.naturalWidth / 1920; // the capture's pixel scale
    canvas.width = Math.round(r.w * D);
    canvas.height = Math.round(r.h * D);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, r.x * D, r.y * D, r.w * D, r.h * D, 0, 0, canvas.width, canvas.height);
    const px = g.getImageData(0, 0, canvas.width, canvas.height);
    const d = px.data;
    const W = canvas.width;
    for (const [from, to] of lines) {
      const [top, bottom] = lineSpan(r, from, to);
      const y0 = Math.round((top - r.y) * D);
      const y1 = Math.round((bottom - r.y) * D);
      for (let x = Math.round((LINE_X - r.x) * D); x < Math.min(W, Math.round((LINE_X - r.x + LINE_W) * D)); x++) {
        for (let y = y0 + 1; y < y1; y++) {
          const f = (y - y0) / (y1 - y0);
          for (let c = 0; c < 4; c++) d[(y * W + x) * 4 + c] = d[(y0 * W + x) * 4 + c] * (1 - f) + d[(y1 * W + x) * 4 + c] * f;
        }
      }
    }
    g.putImageData(px, 0, 0);
  };
  image.src = `./shots/${manifest.shots.open}`;
  return node;
}
const WRITTEN = 38.25;
show(WRITTEN, 'open', 0);
fadeOut(header, WRITTEN + 0.05, 0);
const pill = crop('open', rect(1302, 232, 602, 52), { z: 10 });
tween(pill, 36.15, 0.4, { opacity: [0, 1], y: [12, 0] }, 'back');
fadeOut(pill, WRITTEN + 0.05, 0);
const writeLines = [];
CARD_LINES.forEach(([, r, lines], i) => {
  const t = 36.25 + i * 0.2;
  const card = blankCard(r, lines, 10);
  hide(card);
  tween(card, t, 0.4, { opacity: [0, 1], scale: [0.95, 1], y: [20, 0] }, 'back');
  fadeOut(card, WRITTEN + 0.05, 0);
  cue(t, (at) => sfx.pop(at, 760 + i * 120, 0.08));
  lines.forEach(([from, to]) => {
    const [top, bottom] = lineSpan(r, from, to);
    const line = crop('open', rect(LINE_X, top, LINE_W, bottom - top + 1), { z: 11 });
    tween(line, 0, 0, { opacity: [1, 1] });
    fadeOut(line, WRITTEN + 0.05, 0);
    // the line rides with its card as the card pops in
    tween(line, t, 0.4, { y: [20, 0] }, 'back');
    writeLines.push({ line, card: i, y: (from + to) / 2, at: Infinity });
  });
});
// The dots, in the order they land, feed the lines top to bottom, two to a line: the first one in
// writes the line, the second follows it along, so the writing lasts as long as the dots keep coming
dotSpecs.sort((p, q) => p.lands - q.lands);
dotSpecs.forEach(({ go, from: [fx, fy], colors: { ink, glow } }, k) => {
  const target = writeLines[Math.min(writeLines.length - 1, Math.floor((k * writeLines.length) / dotSpecs.length))];
  const [tx, ty] = [LINE_X + 10, target.y];
  target.at = Math.min(target.at, go + DOT_FLIGHT);
  const dot = el(screen, 'a dot', { left: fx, top: fy, zIndex: 14, background: ink, boxShadow: `0 0 16px 5px ${glow}` });
  hide(dot);
  tween(dot, go, 0.1, { opacity: [0, 1] });
  tween(dot, go, DOT_FLIGHT + 0.05, { x: [0, tx - fx] }, 'inOut');
  tween(dot, go, DOT_FLIGHT + 0.05, { y: [0, ty - fy] }, 'in');
  // it lands at the line's start and runs along it as the line writes in
  tween(dot, go + DOT_FLIGHT, 0.35, { x: tx - fx + 360, opacity: 0, scale: 0.6 }, 'out');
});
const WRITE = 0.35;
hooks.push((t) => {
  for (const { line, at } of writeLines) {
    const p = EASE.out(Math.min(1, Math.max(0, (t - at) / WRITE)));
    line.style.clipPath = `inset(0 ${(1 - p) * 100}% 0 0)`;
  }
});
writeLines.forEach(({ at }, k) => { if (k % 3 === 0) cue(at, (a) => sfx.tick(a)); });
headline(35.25, 39.75, 'Gathers what’s <b>relevant</b>.');

// ---------- The sidebar's stack (Scenes 07 and 09) ----------

const SIDE = rect(1286, 285, 634, 735); // the sidebar's cards, between its pill and its footer's border
const SCROLL = rect(1286, 214, 634, 806); // the sidebar's scrolling part, between its header and footer
const STRIDE = 138; // in stack view each card shows this much before the next one covers it
const stackRow = (view) => (title) => manifest.stacks[view].find(([name]) => name === title)[1];
const [summaryRow, dischargeRow] = [stackRow('summary'), stackRow('discharge')];
// The fold, as the sidebar does it (aida-sidebar.js changeStackMode, styles.css .stacked): each card
// tilts back from its top edge in 3D (perspective(1100px) rotateX(-20deg), eased in about 0.35 s) while
// its height eases down to its stacked height, and the cards under it ride up into the overlapping
// stack. At the end it fades into the stacked capture (the normal stack card view). Unfolding is the
// same in reverse: from the stack it fades into tilted cards that flatten and open to full size.
const TILT = -20;
// One card: the flat card, in a white card body tinted with its category's glow. It tilts back from
// its top edge (and stays tilted), its height collapses so whatever no longer falls on the card is cut
// off, and its contents fade away until only the background and its category and title (top left) are
// left, the title moving up to where the stack sets it. That is the stack card, and the stack capture
// takes over unchanged. Unfolding is the same card run backwards.
const cardImg = (name) => `<img src="./shots/${manifest.cards[name].file}" alt="">`;
const STACK_TITLE_RISE = 11; // how much higher the tilted stack sets a card's title than the flat card does (measured on the tilted card)
// `face` names a whole-card capture (manifest.cards) to show as its contents, for a card that runs
// past the bottom of the page capture
function foldCard(parent, [shot, r], glow, [y0, h0], [y1, h1], t, z, dur, intoStack, face) {
  const box = el(parent, 'a clip fold-card', { left: 16, top: y0 - SIDE.y, width: 602, height: h0, zIndex: z, transformOrigin: '50% 0' });
  el(box, 'fold-glow', { background: glow }); // the card's corner glow, drawn as the component draws it (styles.css .card:before)
  // Its edge goes from a flat card's (styles.css .card: 0 4px 16px -4px #30203f14) to a stacked card's
  // (.stacked .card:not(.expanded): a 1px #eeeaf2 border and a heavier shadow) as it tilts, so it
  // matches the capture it hands over to at either end instead of dropping when the capture takes over
  hooks.push((t) => {
    if (box.style.visibility === 'hidden') return;
    const p = Math.min(1, Math.max(0, valueAt(tracks.get(box).get('rotateX'), t) / TILT));
    box.style.boxShadow = `inset 0 0 0 1px rgba(238, 234, 242, ${p}), 0 4px 16px -4px rgba(48, 32, 63, ${0.078 * (1 - p)}), 0 -3px 10px rgba(48, 32, 63, ${0.047 * p}), 0 15px 18px -8px rgba(48, 32, 63, ${0.22 * p})`;
  });
  const contents = face ? el(box, 'a', { left: 0, top: 0, width: 602, height: manifest.cards[face].h }, cardImg(face)) : crop(shot, r, { parent: box, origin: [r.x, r.y] });
  const category = crop(shot, rect(r.x + 16, r.y + 18, 200, 24), { parent: box, origin: [r.x, r.y] });
  const title = crop(shot, rect(r.x + 16, r.y + 52, 250, 36), { parent: box, origin: [r.x, r.y] });
  const at = (p) => t + dur * (intoStack ? p : 1 - p); // the same steps, forwards or backwards
  const span = (p0, p1) => [Math.min(at(p0), at(p1)), Math.abs(at(p1) - at(p0))];
  const ends = (a, b) => (intoStack ? [a, b] : [b, a]);
  // only their text shows over the card's glow (their white is multiplied away)
  for (const node of [category, title]) {
    node.style.mixBlendMode = 'multiply';
    tween(node, 0, 0, { opacity: [1, 1] });
  }
  tween(contents, 0, 0, { opacity: [ends(1, 0)[0], ends(1, 0)[0]] });
  // Folding, the contents fade as the card tilts away. Opening, the card flattens first and its
  // contents come in early, so it opens downward, showing more of itself as it grows, instead of
  // growing blank and tilted and flattening at the end.
  // Opening, the title settles into place first, then the contents (which hold the same title and
  // category) cross-fade in over them.
  tween(title, 0, 0, { y: [ends(0, -STACK_TITLE_RISE)[0], ends(0, -STACK_TITLE_RISE)[0]] });
  if (intoStack) {
    tween(contents, ...span(0, 0.5), { opacity: ends(1, 0) }, 'inOut');
    tween(title, ...span(0.2, 0.75), { y: ends(0, -STACK_TITLE_RISE) }, 'inOut');
  } else {
    tween(title, t, dur * 0.25, { y: 0 }, 'out');
    tween(contents, t + dur * 0.2, dur * 0.25, { opacity: 1 }, 'inOut');
    for (const node of [category, title]) tween(node, t + dur * 0.2, dur * 0.25, { opacity: 0 }, 'inOut');
  }
  tween(box, 0, 0, { rotateX: [ends(0, TILT)[0], ends(0, TILT)[0]] });
  if (intoStack) tween(box, ...span(0, 0.7), { rotateX: ends(0, TILT) }, 'out');
  else tween(box, t, dur * 0.5, { rotateX: 0 }, 'out');
  tween(box, t, dur, { y: [0, y1 - y0], height: [h0, h1] }, intoStack ? 'out' : 'inOut');
  return box;
}
// A card already in the stack (its stacked capture) riding up into place from below
function rideUp(parent, [shot, r], y0, y1, t, z, dur, ease = 'out') {
  const box = el(parent, 'a clip', { left: 16, top: y0 - SIDE.y, width: 602, height: STRIDE, zIndex: z });
  const face = crop(shot, r, { parent: box, origin: [r.x, r.y] });
  tween(face, 0, 0, { opacity: [1, 1] });
  tween(box, t, dur, { y: [0, y1 - y0] }, ease);
}
const sideLayer = (on, off) => {
  const node = el(screen, 'a clip', { left: SIDE.x, top: SIDE.y, width: SIDE.w, height: SIDE.h, zIndex: 11, background: '#f5f5f5' });
  hide(node);
  tween(node, on, 0.01, { opacity: [0, 1] });
  fadeOut(node, off, 0);
  return node;
};
const STACK_H = 169;
const stripRect = (r) => rect(r.x, r.y, r.w, STRIDE);
const FOLD = 0.45; // the app's 0.38 s height and 0.35 s tilt, a touch slower so it reads on video
const UNFOLD = 0.7; // opening out of the stack (Scenes 07 and 09)
const SETTLE = 0.04; // the fold ends exactly on the stack, so it takes over almost at once
// The Summary cards fold into the stack (the two in view tilt and collapse from their full size; the
// rest ride up from below, already stacked), in a layer that sits where the sidebar's cards are
function foldSummary(parent, t) {
  foldCard(parent, ['open', rect(1302, 295, 602, 432)], CATEGORY.clinical.glow, [295, 432], [summaryRow('MD Notes').y, STACK_H], t, 1, FOLD, true);
  foldCard(parent, ['open', rect(1302, 743, 602, 277)], CATEGORY.discharge.glow, [743, 489], [summaryRow('Discharge Tasks').y, STACK_H], t, 2, FOLD, true);
  ['Barriers', 'Vitals', 'Labs', 'Safety Alerts'].forEach((title, k) => {
    rideUp(parent, ['stacked', stripRect(summaryRow(title))], 1248 + k * 240, summaryRow(title).y, t, 3 + k, FOLD);
  });
  cue(t, (at) => sfx.swish(at, 0.1));
}

// Scene 07 (40–45): the sidebar's cards stack, then it steps forward, scrolls down to Vitals and opens it
cam(40.0, 0.8, ...BAND);
blurOver(40.0, 55.6);
// 1 px inside the sidebar's edges: at x 1286 and y 112 the 2x captures' smoothing pulls in the pull
// tab's rim and the tab row's underlines, which show as slivers once the panel is lifted and zoomed
const PANEL = rect(1287, 113, 633, 967);
const panel = el(screen, 'a panel', { left: PANEL.x, top: PANEL.y, width: PANEL.w, height: PANEL.h, zIndex: 8 });
hide(panel);
const DX = 960 - (PANEL.x + PANEL.w / 2);
const panelCrops = Object.fromEntries(['open', 'stacked'].map((shot) => [shot, crop(shot, PANEL, { parent: panel, origin: [PANEL.x, PANEL.y], z: 1 })]));
fadeIn(panel, 40.1, 0.01);
fadeIn(panelCrops.open, 40.1, 0.01);
// Stack: the nurse clicks the sidebar's Stack button (its footer) while it still sits in the EHR; it
// turns on as the cards fold into the stack (a fold layer over the cards, inside the panel), then the
// stacked capture takes over where the fold ends
const STACK_BUTTON = rect(1782, 1033, 36, 36); // in the sidebar, as the captures have it
const toLifted = ([x, y]) => [PANEL.x + PANEL.w / 2 + (x - PANEL.x - PANEL.w / 2) * 1.04 + DX, PANEL.y + PANEL.h / 2 + (y - PANEL.y - PANEL.h / 2) * 1.04];
fadeIn(cursor, 40.1, 0.2);
cursorTo(40.1, [1150, 820], 0);
cursorTo(40.2, [STACK_BUTTON.x + STACK_BUTTON.w / 2, STACK_BUTTON.y + STACK_BUTTON.h / 2], 0.4);
clickAt(40.6);
const stackOn = crop('stacked', STACK_BUTTON, { parent: panel, origin: [PANEL.x, PANEL.y], z: 6 });
tween(stackOn, 40.65, 0.01, { opacity: [0, 1] });
tween(stackOn, 40.65, 0.35, { scale: [0.7, 1] }, 'back');
const STACK_AT = 40.7;
const fold7 = el(panel, 'a clip', { left: SIDE.x - PANEL.x, top: SIDE.y - PANEL.y, width: SIDE.w, height: SIDE.h, zIndex: 2, background: '#f5f5f5' });
hide(fold7);
tween(fold7, STACK_AT, 0.01, { opacity: [0, 1] });
fadeOut(fold7, STACK_AT + FOLD + 0.06, 0);
foldSummary(fold7, STACK_AT);
// the stacked capture (and the opened card after it) sit above the fold, and fade in over its end
panelCrops.stacked.style.zIndex = '3';
tween(panelCrops.stacked, STACK_AT + FOLD - SETTLE + 0.05, SETTLE, { opacity: [0, 1] });
// Then the stacked sidebar steps forward, to the middle of the frame
const LIFT_AT = 41.3;
tween(panel, LIFT_AT, 0.8, { x: DX, scale: 1.04, borderRadius: [0, 16] }, 'inOut');
// Its lift shadow grows as it steps forward, instead of appearing while it still sits flush in the EHR.
// It is a plate behind the panel (the panel clips its own overflow), following its move and fade.
const panelShadow = el(screen, 'a lifted-shadow', { left: PANEL.x, top: PANEL.y, width: PANEL.w, height: PANEL.h, zIndex: 7 });
hooks.push((t) => {
  panelShadow.style.transform = panel.style.transform;
  panelShadow.style.borderRadius = panel.style.borderRadius;
  panelShadow.style.visibility = panel.style.visibility;
  const lift = Math.min(1, Math.max(0, valueAt(tracks.get(panel).get('x'), t) / DX));
  panelShadow.style.opacity = String(Number(panel.style.opacity || 1) * lift);
});
cue(LIFT_AT, (at) => sfx.swish(at, 0.14));
// the cursor rides along with the Stack button it just clicked
cursorTo(LIFT_AT, toLifted([STACK_BUTTON.x + STACK_BUTTON.w / 2, STACK_BUTTON.y + STACK_BUTTON.h / 2]), 0.8);
// Unstack: the nurse clicks the Stack button again, and the cards open out of the stack as Scene 09
// opens them: the stack fades into tilted cards, MD Notes and Discharge Tasks flatten and open to their
// full size, and the rows below them are pushed down out of view
clickAt(42.25);
const UNFOLD7_AT = 42.3;
const unfold7 = el(panel, 'a clip', { left: SIDE.x - PANEL.x, top: SIDE.y - PANEL.y, width: SIDE.w, height: SIDE.h, zIndex: 5, background: '#f5f5f5' });
hide(unfold7);
tween(unfold7, UNFOLD7_AT, 0.01, { opacity: [0, 1] });
fadeOut(unfold7, UNFOLD7_AT + 0.08 + UNFOLD + 0.05, 0);
foldCard(unfold7, ['open', rect(1302, 295, 602, 432)], CATEGORY.clinical.glow, [summaryRow('MD Notes').y, STACK_H], [295, 432], UNFOLD7_AT + 0.08, 1, UNFOLD, false);
// Discharge Tasks opens to its whole card and slides down past the sidebar's bottom edge, which cuts it off
foldCard(unfold7, ['open', rect(1302, 743, 602, manifest.cards.tasks.h)], CATEGORY.discharge.glow, [summaryRow('Discharge Tasks').y, STACK_H], [743, manifest.cards.tasks.h], UNFOLD7_AT + 0.08, 2, UNFOLD, false, 'tasks');
['Barriers', 'Vitals', 'Labs', 'Safety Alerts'].forEach((title, k) => {
  const r = summaryRow(title);
  rideUp(unfold7, ['stacked', stripRect(r)], r.y, r.y + 460, UNFOLD7_AT + 0.08, 3 + k, UNFOLD, 'inOut');
});
// the stacked capture's header and footer hand back to the flat one's, and the Stack button lets go
fadeOut(panelCrops.stacked, UNFOLD7_AT, 0.12);
fadeOut(stackOn, UNFOLD7_AT, 0.12);
cue(UNFOLD7_AT, (at) => sfx.swish(at, 0.1));
fadeOut(cursor, 42.6, 0.2);
// Then the cards scroll down until Vitals is at the top, as Scene 10 scrolls: the captures are the same
// page at each step of the scroll (manifest.summaryScroll, less than the sidebar's height apart), so they
// slide up together, each where its part of the list is. The earlier ones ride on top, since a capture's
// top edge is the list's fade under the header, which would show as a band across the middle; the last
// takes over once they have stopped.
const SCROLL7_AT = UNFOLD7_AT + 0.08 + UNFOLD + 0.2;
const SCROLL7 = 0.9;
const tops = manifest.summaryScroll;
const scrollEnd = tops[tops.length - 1];
const scroll7 = el(panel, 'a clip', { left: SCROLL.x - PANEL.x, top: SCROLL.y - PANEL.y, width: SCROLL.w, height: SCROLL.h, zIndex: 6 });
hide(scroll7);
tween(scroll7, SCROLL7_AT, 0.01, { opacity: [0, 1] });
tops.forEach((top, k) => {
  const node = crop(`scroll-${k}`, SCROLL, { parent: scroll7, origin: [SCROLL.x, SCROLL.y - top], z: tops.length - k });
  tween(node, SCROLL7_AT, 0.01, { opacity: [0, 1] });
  tween(node, SCROLL7_AT + 0.05, SCROLL7, { y: [0, -scrollEnd] }, 'inOut');
  if (k < tops.length - 1) fadeOut(node, SCROLL7_AT + 0.05 + SCROLL7, 0.15);
});
// Once Vitals has lifted out (Scene 08), its space in the list is left empty
const vitalsGone = crop('scroll-gone', SCROLL, { parent: scroll7, origin: [SCROLL.x, SCROLL.y], z: tops.length + 1 });
headline(40.25, 44.75, 'All in <b>one place</b>.');

// ---------- Act 4. What makes AiDA different ----------

// Scene 08 (45–56): Generative UI, after the designer's boards (docs/genui; their background is not
// used). The words sit on the left; the Vitals card beside them turns through profile to show how
// AiDA chose its form, turns back, and four more components open from behind it into a V.
// TODO(spec): the spec's headline here was "Shapes how it's shown, not just what."; the designer's
// boards title it "Generative UI" with a subline, and give the scene more time (8 s → 11 s).
const genui = layer(stage, 30);
const CARD_SCALE = 0.72;
const cardSize = (name, s = 1) => [manifest.cards[name].w * CARD_SCALE * s, manifest.cards[name].h * CARD_SCALE * s];
// The EHR washes out to a clean, light backdrop so the words and cards carry the scene
const wash = el(screen, 'a', { left: 0, top: 0, width: 1920, height: 1080, zIndex: 5, background: '#fbfaff' });
tween(wash, 45.0, 0.8, { opacity: [0, 0.82] });
fadeOut(wash, 55.4, 0.5);
// The sidebar steps back to the right, ghosted behind the card, and goes once the V opens
tween(panel, 45.0, 0.8, { x: DX + 330, scale: 0.9, opacity: 0.4 }, 'inOut');
fadeOut(panel, 51.6, 0.5);
headline(45.3, 51.5, 'Generative UI', { at: [600, 520], sub: 'Interfaces tailored to the information.' });
// The Vitals card, and on its back how AiDA chose to show it
const [VW, VH] = cardSize('vitals');
const HOME = [1270, 540];
const flip = el(genui, 'a flip', { left: HOME[0] - VW / 2, top: HOME[1] - VH / 2, width: VW, height: VH, zIndex: 5 });
// The card's drop shadow is a flat plate behind it, not on its faces: a turning face is drawn as a 3D
// layer, shadow and all, which can come out softer and wider than the same card at rest, so the shadow
// jumped as the turn locked flat. The plate follows the card's move and fade and narrows with the turn.
const flipShadow = el(genui, 'a flip-shadow', { left: HOME[0] - VW / 2, top: HOME[1] - VH / 2, width: VW, height: VH, zIndex: 4 });
hooks.push(() => {
  const turn = /rotateY\((-?[\d.e-]+)deg\)/.exec(flip.style.transform);
  const narrow = turn ? Math.abs(Math.cos((Number(turn[1]) * Math.PI) / 180)) : 1;
  flipShadow.style.transform = `${flip.style.transform.replace(/perspective\([^)]*\) rotateY\([^)]*\) /, '')} scaleX(${narrow})`;
  flipShadow.style.opacity = flip.style.opacity;
  flipShadow.style.visibility = flip.style.visibility;
});
el(flip, 'face front', {}, cardImg('vitals'));
const STEPS = [['Information', 'Patient Vitals'], ['Content Analysis', 'Quantitative information'], ['Component Selection', 'Metric Grid']];
const SPARKLE = '<svg viewBox="0 0 24 24"><path d="M12 2c.6 4.6 3.4 7.4 8 8-4.6.6-7.4 3.4-8 8-.6-4.6-3.4-7.4-8-8 4.6-.6 7.4-3.4 8-8z" fill="#7500c0"/><path d="M19.5 1.5c.25 1.6 1 2.35 2.5 2.5-1.5.25-2.25 1-2.5 2.5-.25-1.5-1-2.25-2.5-2.5 1.5-.15 2.25-.9 2.5-2.5z" fill="#7500c0"/></svg>';
const GRID = '<svg viewBox="0 0 24 24" class="grid-icon"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>';
const backFace = el(flip, 'face gen-back', {}, `<span class="sparkle">${SPARKLE}</span>${STEPS.map(([label, value], i) => `${i ? '<span class="connector"></span>' : ''}<div class="gen-step"><small>${label}</small><strong>${value}</strong>${i === 2 ? GRID : ''}</div>`).join('')}`);
// It starts exactly over the Vitals card in the lifted sidebar (page point p shows at frame point
// 960 + (p - BAND center)·BAND zoom), and leaves its space in the list empty as it lifts out
const vitalsOpen = R('open-vitals');
const [popX, popY] = toLifted([vitalsOpen.x + vitalsOpen.w / 2, vitalsOpen.y + VH / CARD_SCALE / 2]).map((p, i) => [960, 540][i] + (p - BAND[i]) * BAND[2]);
const POP_SCALE = (1.04 * BAND[2]) / CARD_SCALE;
tween(vitalsGone, 45.0, 0.01, { opacity: [0, 1] });
tween(flip, 45.0, 0.01, { opacity: [0, 1] });
tween(flip, 45.0, 0.85, { x: [popX - HOME[0], 0], y: [popY - HOME[1], 0], scale: [POP_SCALE, 1] }, 'inOut');
cue(45.0, (at) => sfx.swish(at, 0.12));
tween(flip, 46.6, 0.7, { rotateY: [0, 180] }, 'inOut');
cue(46.6, (at) => sfx.swish(at, 0.16));
const sparkle = backFace.querySelector('.sparkle');
tween(sparkle, 47.2, 0.5, { scale: [0, 1], rotate: [-60, 0] }, 'elastic');
// Each step traces in below the last
const STEP_AT = [47.6, 48.6, 49.6];
backFace.querySelectorAll('.gen-step').forEach((step, i) => {
  tween(step, STEP_AT[i], 0.4, { opacity: [0, 1], y: [12, 0] }, 'back');
  cue(STEP_AT[i], (at) => sfx.pop(at, 700 + i * 140, 0.1));
});
backFace.querySelectorAll('.connector').forEach((line, i) => tween(line, STEP_AT[i + 1] - 0.3, 0.3, { opacity: [0, 1], scale: [0, 1] }, 'out'));
tween(flip, 50.6, 0.7, { rotateY: 360 }, 'inOut');
cue(50.6, (at) => sfx.swish(at, 0.14));
// The card moves to the middle, and four more components open from behind it into a V
tween(flip, 51.4, 0.6, { x: 960 - HOME[0] }, 'inOut');
const SPREAD = [
  // [card, offset from the middle, drop, scale, stacking, tilt]
  ['plan', -600, 100, 0.7, 1, -5],
  ['tasks', -330, 50, 0.85, 2, -2.5],
  ['milestones', 330, 50, 0.85, 2, 2.5],
  ['notes', 600, 100, 0.7, 1, 5],
];
// They fan out from behind the Vitals card: already at their size, they slide and tilt into the V
// (no zoom, so their edges never step). They are drawn straight to the frame, not as GPU layers: a
// layer is drawn once and then rotated as a bitmap, which softened their text
SPREAD.forEach(([name, dx, dy, s, z, tilt], i) => {
  const [w, h] = cardSize(name);
  const card = el(genui, 'a gen-card', { left: 960 - w / 2, top: 540 - h / 2, width: w, height: h, zIndex: z }, cardImg(name));
  hide(card);
  const t = 52.0 + (z === 1 ? 0.12 : 0);
  tween(card, t, 0.01, { opacity: [0, 1], scale: [s, s] });
  tween(card, t, 0.65, { x: [0, dx], y: [0, dy], rotate: [0, tilt] }, 'out');
  // then keep spreading slowly outward until the scene ends (moving only, never resizing)
  tween(card, t + 0.65, 55.9 - (t + 0.65), { x: dx * 1.07, y: dy * 1.15, rotate: tilt * 1.3 }, 'linear');
  if (i < 2) cue(t, (at) => sfx.swish(at, 0.1));
});
// The spread holds still (a slow zoom makes the edges step a pixel at a time), then back to the EHR
tween(genui, 55.4, 0.5, { opacity: [1, 0] });

// Scene 09 (56–62.5): switching tasks changes what AiDA shows. The nurse goes from Summary to
// Navigators › Discharge and the sidebar does what the app does on a new tab: it folds into its stack
// view (every card a row), swaps the cards for the new tab's, and opens flat again. MD Notes, Vitals,
// Labs and Safety Alerts slide out; Discharge Tasks moves up to the top and Barriers stays (both are
// on both pages); Discharge plan, Equipment, Follow-up and Treatment progress slide in. The rows come
// from the two stack-view captures (manifest.stacks).
// TODO(spec): for the video only, the Discharge page's "Discharge checklist" card is titled
// "Discharge Tasks" and shows its first six tasks (capture.mjs), so it reads as the same card.
// The EHR's page softens below its tab rows, so the clicks and the sidebar read
// It starts just under the Discharge tab row's line, and runs under the patient banner on the left as
// well as under the sidebar, so the banner's pull tab (x 220-235) softens too; a sharp copy of the
// banner covers that overlap (it stops 1 px short of the tab, as sharpSidebar does).
blurOver(56.4, 62.0, rect(196, 188, BLUR_TO - 196, 892));
// Navigators, then its Discharge page
fadeIn(cursor, 56.5, 0.2);
cursorTo(56.5, [900, 330], 0);
cursorTo(56.6, center('open-tab:Navigators'), 0.45);
clickAt(57.1);
show(57.15, 'nav-0', 0.12);
cursorTo(57.3, center('subtab:Discharge'), 0.4);
clickAt(57.8);
show(57.85, 'nav-stacked', 0.1);
fadeOut(cursor, 58.1, 0.2);
// While the Navigators page loads, the sidebar still shows the Summary cards (the capture's sidebar is
// half regenerated there). On the Discharge page it folds into the stack, the rows swap, and it opens
// flat again on the Discharge cards.
const SIDEBAR_BODY = rect(1286, 225, 634, 791);
const summaryFlat = crop('open', SIDEBAR_BODY, { z: 9 });
tween(summaryFlat, 57.1, 0.01, { opacity: [0, 1] }); // fully up before the page under it changes
fadeOut(summaryFlat, 58.5, 0);
// The Navigators captures have the footer's Stack button already pressed, so the Summary footer
// (unpressed) covers it until the sidebar starts folding into the stack
const FOOTER = rect(1286, 1016, 634, 64);
const footerUp = crop('open', FOOTER, { z: 9 });
tween(footerUp, 57.1, 0.01, { opacity: [0, 1] });
// Into the stack, from the Summary cards
const FOLD_AT = 57.9;
const FOLDED = FOLD_AT + FOLD;
const fold = sideLayer(FOLD_AT, FOLDED + 0.06);
foldSummary(fold, FOLD_AT);
fadeOut(footerUp, FOLD_AT, 0.12);
const side = el(screen, 'a clip', { left: SIDE.x, top: SIDE.y, width: SIDE.w, height: SIDE.h, zIndex: 12, background: '#f5f5f5' });
hide(side);
tween(side, FOLDED - SETTLE + 0.05, SETTLE, { opacity: [0, 1] });
// Out of the stack, onto the Discharge cards: Discharge Tasks opens to its full size, the Discharge
// plan opens under it, and the rest ride down out of view
const UNFOLD_AT = 60.7; // after the swap has settled
// the sidebar's sharp copies over Scene 09's blur (see sharpSidebar), following its captures
const NAV_SHOTS = [[56.4, 'open'], [57.15, 'nav-0', 0.12], [57.85, 'nav-stacked', 0.1], [UNFOLD_AT + 0.08 + UNFOLD, 'nav']];
sharpSidebar(62.45, NAV_SHOTS);
sharpSidebar(62.45, NAV_SHOTS, rect(0, 188, 219, 892)); // the patient banner
// The stack fades into tilted cards, which flatten and open: Discharge Tasks to its full size and the
// Discharge plan under it; the rows below them are pushed down out of view as the cards open
tween(side, UNFOLD_AT, SETTLE, { opacity: 0 });
const unfold = sideLayer(UNFOLD_AT, UNFOLD_AT + 0.08 + UNFOLD + 0.05);
foldCard(unfold, ['nav', rect(1302, 295, 602, 489)], CATEGORY.discharge.glow, [dischargeRow('Discharge Tasks').y, STACK_H], [295, 489], UNFOLD_AT + 0.08, 1, UNFOLD, false);
// the Discharge plan opens to its whole card and slides down past the sidebar's bottom edge, which cuts it off
foldCard(unfold, ['nav', rect(1302, 800, 602, manifest.cards.plan.h)], CATEGORY.discharge.glow, [dischargeRow('Discharge plan').y, STACK_H], [800, manifest.cards.plan.h], UNFOLD_AT + 0.08, 2, UNFOLD, false, 'plan');
['Barriers', 'Equipment', 'Follow-up', 'Treatment progress'].forEach((title, k) => {
  const r = dischargeRow(title);
  rideUp(unfold, ['nav-stacked', stripRect(r)], r.y, r.y + 460, UNFOLD_AT + 0.08, 3 + k, UNFOLD, 'inOut');
});
// the footer's Stack button lets go as the stack starts to open
const footerDown = crop('nav', FOOTER, { z: 9 });
tween(footerDown, UNFOLD_AT, 0.12, { opacity: [0, 1] });
fadeOut(footerDown, UNFOLD_AT + 0.08 + UNFOLD + 0.1, 0);
cue(UNFOLD_AT, (at) => sfx.swish(at, 0.1));
show(UNFOLD_AT + 0.08 + UNFOLD, 'nav', 0);
const strip = (shot, r) => crop(shot, rect(r.x, r.y, r.w, STRIDE), { parent: side, origin: [SIDE.x, SIDE.y] });
const show1 = (node, t) => tween(node, t, 0.01, { opacity: [0, 1] });
// Out: the Summary rows that aren't on the Discharge page
['MD Notes', 'Vitals', 'Labs', 'Safety Alerts'].forEach((title, k) => {
  const row = strip('stacked', summaryRow(title));
  show1(row, FOLDED - SETTLE);
  tween(row, 59.2 + k * 0.07, 0.4, { x: 700, opacity: 0 }, 'in');
});
// Kept: Barriers stays where it is, and Discharge Tasks moves up to the top
show1(strip('stacked', summaryRow('Barriers')), FOLDED - SETTLE);
const tasksRow = strip('stacked', summaryRow('Discharge Tasks'));
show1(tasksRow, FOLDED - SETTLE);
tween(tasksRow, 59.45, 0.45, { y: [0, dischargeRow('Discharge Tasks').y - summaryRow('Discharge Tasks').y] }, 'inOut');
// In: the discharge rows
['Discharge plan', 'Equipment', 'Follow-up', 'Treatment progress'].forEach((title, k) => {
  const row = strip('nav-stacked', dischargeRow(title));
  hide(row);
  tween(row, 59.75 + k * 0.1, 0.45, { opacity: [0, 1], x: [700, 0] }, 'out');
});
cue(59.2, (at) => sfx.swish(at, 0.12));
cue(59.75, (at) => sfx.swish(at, 0.12));
// The pill at the top of the sidebar turns to Navigators · Discharge with the tab
const label = crop('nav-stacked', rect(1294, 228, 300, 52), { z: 12, className: 'lift-left' });
// The stack holds a beat on the Summary pill first, then the pill updates before the cards change
const pillSummary = crop('stacked', rect(1286, 225, 634, 60), { z: 12 });
tween(pillSummary, 58.3, 0.01, { opacity: [0, 1] });
fadeOut(pillSummary, 58.92, 0);
tween(label, 58.9, 0.01, { opacity: [0, 1] });
tween(label, 58.9, 0.25, { scale: [1, 1.08] }, 'out');
tween(label, 59.15, 0.4, { scale: 1 }, 'out');
fadeOut(label, 59.6, 0);
cue(58.9, (at) => sfx.pop(at, 820, 0.08));
headline(56.3, 62.25, 'Adapts as you <b>switch tasks</b>.');

// Scene 10 (62.5–68.5): a source link opens the record it came from
// The sidebar scrolls down from the top of the Discharge cards to the Discharge plan: the two captures
// are the same page with the sidebar 570 px apart, so the one slides up and the other follows it in,
// and the source-0 capture takes over where they meet (no crossfade)
const SCROLLED = 570; // how far down the Discharge plan is in source-0 (matched pixel for pixel)
const scroller = el(screen, 'a clip', { left: SCROLL.x, top: SCROLL.y, width: SCROLL.w, height: SCROLL.h, zIndex: 9 });
hide(scroller);
tween(scroller, 61.85, 0.01, { opacity: [0, 1] });
fadeOut(scroller, 62.66, 0);
const scrollFrom = crop('nav', SCROLL, { parent: scroller, origin: [SCROLL.x, SCROLL.y] });
const scrollTo = crop('source-0', SCROLL, { parent: scroller, origin: [SCROLL.x, SCROLL.y - SCROLLED] });
[scrollFrom, scrollTo].forEach((node) => {
  tween(node, 61.85, 0.01, { opacity: [0, 1] });
  tween(node, 61.9, 0.7, { y: [0, -SCROLLED] }, 'inOut');
});
show(62.62, 'source-0', 0);
cam(62.4, 1.0, ...bandAt(1150, 0.8));
fadeIn(cursor, 62.8, 0.2);
cursorTo(62.8, [1560, 900], 0);
cursorTo(62.95, center('source-link'), 0.55);
clickAt(63.6);
show(63.7, 'source', 0.25);
fadeOut(cursor, 64.0, 0.2);
// Two magnifiers: the link on the right, the record it opened on the left, joined by a line
function magnifier(t, out, shot, [cx, cy], radius, zoom) {
  const lens = el(screen, 'a magnifier', { left: cx - radius, top: cy - radius, width: radius * 2, height: radius * 2, zIndex: 20 });
  el(lens, 'lens-img', { width: 1920 * zoom, height: 1080 * zoom, left: radius - cx * zoom, top: radius - cy * zoom, backgroundImage: `url(./shots/${manifest.shots[shot]})` });
  tween(lens, t, 0.5, { opacity: [0, 1], scale: [0.2, 1] }, 'back');
  tween(lens, out - 0.3, 0.3, { opacity: 0, scale: 0.6 }, 'in');
  cue(t, (at) => sfx.pop(at, 640, 0.1));
}
// Centered on the whole "Source: …" line, which starts left of the link's own text
const LINK = [center('source-link')[0] - 24, center('source-link')[1]];
const RECORD = [R('source-record').x + 240, R('source-record').y + 90];
const LENS = 165;
magnifier(64.05, 67.4, 'source', LINK, LENS, 1.45);
magnifier(64.85, 67.4, 'source', RECORD, 190, 1.6);
const line = el(screen, 'a link-line', { zIndex: 19 }, `<svg width="1920" height="1080"><path d="M${LINK[0] - LENS} ${LINK[1]} C ${LINK[0] - 340} ${LINK[1]}, ${RECORD[0] + 360} ${RECORD[1]}, ${RECORD[0] + 190} ${RECORD[1]}" pathLength="100"/></svg>`);
const path = line.querySelector('path');
tween(path, 64.3, 0.6, { strokeDashoffset: [100, 0] }, 'inOut');
fadeOut(line, 67.1, 0.3);
headline(62.75, 68.25, 'Every card links to its <b>source</b>.');

// ---------- Act 5. Nurse in control ----------

// Scene 11 (68.5–87.8): a phone call. No music. A small call indicator shows who is on the line,
// while the nurse finds the answer in AiDA and pins it. The lines themselves are left to
// the voiceover (and its captions, C). The caller's wording is a draft.
// TODO(spec): the patient details in these lines need checking against the final prototype (open
// item). The three open tasks the nurse names are the three the Discharge Tasks card shows on the call,
// so it's clear why the whole card is pinned.
cue(68.7, (at) => sfx.ring(at));
cue(69.5, (at) => sfx.ring(at));
show(68.4, 'call-0', 0.4);
cam(68.5, 1.0, ...BAND);
blurOver(68.7, 84.9 + LATE + 0.1, rect(0, 112, BLUR_TO, 968)); // clears as Scene 12's camera starts in
sharpSidebar(84.9 + LATE + 0.55, [[68.8, 'call-0'], [85.9, 'call-pinned', 0.18]]);
const CALL = [
  // [time, who, line, done speaking]; the nurse's lines are the voiceover's. Nothing here is on screen:
  // the lines show with the voiceover captions (C). The
  // call is one-sided, so most of the caller's turns have no words: only muffled speech
  [70.4, 'nurse', 'Hello?', 71.0],
  [71.3, 'caller', 'Hi, it’s Jamie from case management. Can I get an update on Anne Brooks?', 73.1],
  [73.6, 'nurse', 'An update on discharge readiness?', 75.3],
  [75.55, 'caller', '', 77.0],
  [77.4, 'nurse', 'I’ve got it right here.', 78.4],
  [78.65, 'caller', '', 79.7],
  [79.95, 'nurse', 'Looks like three main things left.', 81.9],
  [84.1, 'caller', '', 85.2],
  [85.45, 'nurse', 'I’ll keep an eye on it.', 86.8],
];
for (const [t, who, , done] of CALL) if (who === 'caller' && PLAY_VO) cue(t, (at) => sfx.caller(at, Math.min(1.8, done - t)));
// The call indicator: a small pill with the call icon, who is on the line and the call's state
const call = el(el(overlay, 'a hl-wrap', { left: 605 - 700, top: 470, width: 1400 }), 'call-pill', {}, `<span class="call-icon"><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" fill="#fff"/></svg></span><span class="call-text"><strong>Jamie Ortiz · Case management</strong><span></span></span>`);
tween(call, 68.75, 0.5, { opacity: [0, 1], y: [-16, 0] }, 'back');
fadeOut(call, 87.7, 0.35);
const callIcon = call.querySelector('.call-icon');
const callStatus = call.querySelector('.call-text span');
hooks.push((t) => {
  const ended = t >= 87.6;
  callIcon.classList.toggle('ringing', t < 70.4);
  callIcon.classList.toggle('ended', ended);
  const seconds = Math.max(0, Math.floor(t - 70.4));
  const status = t < 70.4 ? 'Incoming call…' : ended ? 'Call ended' : `On call · 0:${String(seconds).padStart(2, '0')}`;
  if (callStatus.textContent !== status) callStatus.textContent = status;
});
// The discharge card is in AiDA, second, under MD Notes, mostly below the fold. As Jamie asks, the
// nurse scrolls the sidebar down to it, as if looking for the answer. The list scrolls in a layer over
// the sidebar's cards: MD Notes from the call capture, and the whole Discharge Tasks card (its top from
// the call capture, the rest from the full card's capture, card-tasks).
const CALL_CARD = R('call-card');
const CALL_SCROLL = 230; // far enough that the whole card is in view
const LIST = rect(1286, 285, 634, 735);
const list = el(screen, 'a clip list-cover', { left: LIST.x, top: LIST.y, width: LIST.w, height: LIST.h, zIndex: 9 });
hide(list);
tween(list, 74.8, 0.01, { opacity: [0, 1] });
fadeOut(list, 86.65, 0);
const OTHER = R('call-other');
const other = crop('call-0', OTHER, { parent: list, origin: [LIST.x, LIST.y], className: 'card-shape' });
tween(other, 0, 0, { opacity: [1, 1] });
const tasksCard = el(list, 'a task-card card-shape', { left: CALL_CARD.x - LIST.x, top: CALL_CARD.y - LIST.y, width: CALL_CARD.w, height: CALL_CARD.h }, cardImg('tasks'));
const tasksTop = crop('call-0', rect(CALL_CARD.x, CALL_CARD.y, CALL_CARD.w, 1008 - CALL_CARD.y), { parent: tasksCard, origin: [CALL_CARD.x, CALL_CARD.y] });
tween(tasksTop, 0, 0, { opacity: [1, 1] });
// two turns of the wheel, a beat apart
for (const node of [other, tasksCard]) {
  tween(node, 74.8, 0.45, { y: [0, -110] }, 'inOut');
  tween(node, 75.45, 0.5, { y: -CALL_SCROLL }, 'inOut');
}
const scrolled = (r) => rect(r.x, r.y - CALL_SCROLL, r.w, r.h);
fadeIn(cursor, 74.3, 0.2);
cursorTo(74.3, [1500, 760], 0);
cursorTo(74.35, [1640, 640], 0.4);
// Found it: the card lights up
cursorTo(77.5, [1810, 680], 0.4);
highlight(77.5, 79.75, scrolled(CALL_CARD), 4);
// As the nurse names what's still open, each of those tasks gets circled on the card
function circleAround(t, out, r) {
  const [w, h] = [r.w + 36, r.h + 22];
  const N = 56;
  const points = Array.from({ length: N + 1 }, (_, k) => {
    // a little more than one turn, starting top left, drifting inward so the ends don't meet
    const a = Math.PI * 1.1 + (k / N) * Math.PI * 2.12;
    const shrink = 1 - 0.07 * (k / N);
    return `${(w / 2 + Math.cos(a) * (w / 2 - 3) * shrink).toFixed(1)},${(h / 2 + Math.sin(a) * (h / 2 - 3) * shrink + (k / N) * 2).toFixed(1)}`;
  });
  const node = el(screen, 'a hand-circle', { left: r.x - 18, top: r.y - 11, width: w, height: h, zIndex: 15 }, `<svg width="${w}" height="${h}"><path pathLength="1" d="M${points.join(' L')}"/></svg>`);
  const path = node.querySelector('path');
  hide(node); // a round cap draws a dot even at zero length, so it stays hidden until it draws
  tween(node, t, 0.01, { opacity: [0, 1] });
  hooks.push((now) => { path.style.strokeDashoffset = 1 - EASE.inOut(Math.min(1, Math.max(0, (now - t) / 0.4))); });
  fadeOut(node, out - 0.3, 0.3);
  cue(t, (at) => sfx.tick(at));
}
[[1322, 908, 362], [1322, 949, 276], [1322, 990, 324]].forEach(([x, y, w], i) => circleAround([81.2, 82.35, 83.55][i], 85.15, scrolled(rect(x, y, w, 30)))); // as the recorded line names each one
// Asked to keep an eye on them, the nurse pins the card: its menu, then Pin
const MENU = rect(1690, 745, 214, 135); // the card's menu, open, in the menu capture
const menu = crop('call-menu', MENU, { parent: tasksCard, origin: [CALL_CARD.x, CALL_CARD.y], z: 7 });
cursorTo(84.9, [center('call-menu')[0], center('call-menu')[1] - CALL_SCROLL], 0.45);
clickAt(85.4);
fadeIn(menu, 85.45, 0.15);
cursorTo(85.55, [center('call-pin')[0], center('call-pin')[1] - CALL_SCROLL], 0.25);
clickAt(85.85);
fadeOut(cursor, 86.1, 0.2);
// It pops up to the top, and MD Notes makes room below it
show(85.9, 'call-pinned', 0);
fadeOut(tasksCard, 85.9, 0);
const PINNED = R('pinned-card');
tween(other, 85.9, 0.6, { y: R('pinned-other').y - OTHER.y }, 'inOut');
const moving = crop('call-pinned', PINNED, { parent: list, origin: [LIST.x, LIST.y], className: 'card-shape' }); // the component's card shape and shadow the whole way, so it lands as the capture has it
tween(moving, 85.9, 0.65, { opacity: [1, 1], y: [CALL_CARD.y - CALL_SCROLL - PINNED.y, 0] }, 'inOut');
tween(moving, 85.9, 0.3, { scale: [1, 1.03] }, 'out');
tween(moving, 86.2, 0.35, { scale: 1 }, 'inOut');
cue(85.9, (at) => sfx.swish(at, 0.12));
// Its new pin badge bounces so the change can't be missed
const BADGE = rect(PINNED.x + (R('call-menu').x - CALL_CARD.x) - 4, PINNED.y + (R('call-menu').y - CALL_CARD.y) - 4, 40, 40);
const badge = crop('call-pinned', BADGE, { z: 16 });
tween(badge, 86.6, 0.01, { opacity: [0, 1] });
tween(badge, 86.6, 0.25, { scale: [1, 2.4] }, 'out');
tween(badge, 86.85, 0.5, { scale: 1 }, 'out');
fadeOut(badge, 87.7, 0.2);
highlight(86.65, 87.8, PINNED, 4);
cue(86.6, (at) => sfx.pop(at, 820, 0.12));
// The point of the call: the answer is already in AiDA. It comes up as the nurse scrolls to the card.
headline(74.5, 85.9, 'Find what you need in <b>seconds</b>.');
headline(85.9, 84.9 + LATE, '<b>Pin</b> what matters.'); // gone as Scene 12's camera starts in
cue(87.6, (at) => sfx.hangUp(at));

SHIFT = LATE;
// Scene 12 (84.5–87.5, played LATE later): a pause, then AiDA's mark gives a little bounce
cam(84.9, 0.8, 1387, 300, 1.8);
// The capture's mark is covered with the selected tab's own background (ui/src/Tab.css: var(--color-canvas), #eef7fe in ui/src/tokens.css), and the mark is drawn live in
// its place the way the tab draws it (ehr.css .tab-aida .tab-icon: a 14×15 purple circle holding the
// full-size logo image), so it stays sharp when it grows instead of blurring like a cut of the screenshot
const MARK_DOT = rect(1463, 81, 19, 19); // the purple circle inside the aida-mark rect
const markPatch = el(screen, 'a', { left: MARK_DOT.x - 1, top: MARK_DOT.y - 1, width: MARK_DOT.w + 2, height: MARK_DOT.h + 2, zIndex: 14, background: '#eef7fe' });
hide(markPatch);
tween(markPatch, 85.6, 0.01, { opacity: [0, 1] });
const MARK_ICON = rect(1465, 83, 14, 15); // where the tab's icon sits in the capture
const mark = el(screen, 'a', { left: MARK_ICON.x, top: MARK_ICON.y, width: MARK_ICON.w, height: MARK_ICON.h, zIndex: 16, borderRadius: '50%', overflow: 'hidden', background: '#7652a8' },
  '<img src="/sidebar/component/assets/ehr-logo-546-2882.png" alt="" style="position:absolute;width:176.62%;height:161.67%;left:-38.31%;top:-29.85%;max-width:none">');
hide(mark);
tween(mark, 85.6, 0.01, { opacity: [0, 1] });
// A calm acknowledgement rather than a hop: the mark swells a little and settles, and two soft rings
// ripple out from it
tween(mark, 85.6, 0.25, { scale: [1, 1.3] }, 'out');
tween(mark, 85.85, 0.55, { scale: 1 }, 'inOut');
[85.65, 85.9].forEach((at) => {
  const ripple = el(screen, 'a dot-ring', { left: MARK_ICON.x + MARK_ICON.w / 2 - 9, top: MARK_ICON.y + MARK_ICON.h / 2 - 9, zIndex: 15 }); // 18 px, centered on the mark
  hide(ripple);
  tween(ripple, at, 0.9, { opacity: [0.7, 0], scale: [1, 2.6] }, 'out');
});
cue(85.6, (at) => sfx.chime(at, 0.09));

// ---------- Act 6. Brand ending ----------

// Scene 13 (87.5–94.5): the designer's end logo animation (docs/logo animation), from their SVG layers.
// The layers sit where whole logo.svg has them, so the last frame is exactly that lockup.
const end = el(stage, 'a backdrop', { background: '#fff', zIndex: 35 });
tween(end, 87.5, 0, { opacity: [0, 1] });
// whole logo.svg is 17803 × 5993; each layer's offset and size in its units
const LOCKUP_W = 980; // about half the frame
const K = LOCKUP_W / 17803;
const lockup = el(end, 'a lockup', { left: (1920 - LOCKUP_W) / 2, top: (1080 - 5993 * K) / 2, width: LOCKUP_W, height: 5993 * K });
const place = (x, y, w, h, html = '') => el(lockup, 'a layer-box', { left: x * K, top: y * K, width: w * K, height: h * K }, html);
const img = (file) => `<img src="./logo/${file}" alt="">`;
const markBox = place(582, 70, 3790, 3862);
const [base, whiteD, whiteI, purpleI] = ['purple-base-a.svg', 'white-d.svg', 'white-i.svg', 'purple-i.svg'].map((file) => el(markBox, 'logo-layer', {}, img(file)));
const markShine = el(markBox, 'logo-layer mark-shine', {}, '<span></span>');
const wordmark = place(5578.46, 0, 10438, 3515, img('wordmark.svg'));
const SPLIT = 49; // percent across the tagline, between "design," and "nurse-led"
const tagline = [0, 1].map(() => place(26.13, 5037.59, 17717, 929, img('slogan.svg')));
const ease = (t, t0, dur) => EASE.inOut(Math.min(1, Math.max(0, (t - t0) / dur)));
// The region x + y ≤ e (in percent of the box): a diagonal edge moving from upper left to lower right
const diagonal = (p) => `polygon(0 0, ${p * 200}% 0, 0 ${p * 200}%)`;
hooks.push((now) => {
  const t = now - LATE; // this scene is written at its original times
  // 01: a diagonal mask reveals the purple base
  base.style.clipPath = diagonal(ease(t, 87.75, 0.75));
  // 03: one shared diagonal mask reveals the white D and turns the i purple where it passes
  const sweep = diagonal(ease(t, 89.3, 0.8));
  whiteD.style.clipPath = sweep;
  purpleI.style.clipPath = sweep;
  // 05: the wordmark from left to right, then the tagline top to bottom in two beats
  wordmark.style.clipPath = `inset(0 ${(1 - ease(t, 90.7, 0.7)) * 100}% 0 0)`;
  tagline[0].style.clipPath = `inset(0 ${100 - SPLIT}% ${(1 - ease(t, 91.4, 0.45)) * 100}% 0)`;
  tagline[1].style.clipPath = `inset(0 0 ${(1 - ease(t, 93.05, 0.45)) * 100}% ${SPLIT}%)`; // as the nurse's half starts, after AiDA's
});
cue(87.75, (at) => sfx.swish(at, 0.14));
// 02: the white i pops in at its place, elastic, and settles; its sparkle stays
whiteI.style.transformOrigin = '52% 82%';
tween(whiteI, 88.5, 0.8, { scale: [0, 1] }, 'elastic');
tween(whiteI, 88.5, 0.05, { opacity: [0, 1] });
cue(88.5, (at) => sfx.pop(at, 900, 0.12));
cue(89.3, (at) => sfx.swish(at, 0.12));
// 04: a thin highlight passes across the A, flashes and fades, inside its silhouette
const glint = markShine.firstChild;
tween(glint, 90.25, 0.55, { x: [-120 * LOCKUP_W / 1400, 520 * LOCKUP_W / 1400] }, 'inOut');
tween(glint, 90.25, 0.2, { opacity: [0, 1] });
tween(glint, 90.6, 0.2, { opacity: 0 });
cue(90.25, (at) => sfx.shimmer(at));
cue(90.7, (at) => sfx.swish(at, 0.08));
// 06: the lockup holds, still, for about two seconds, and the reel ends in silence

SHIFT = 0;
if (PLAY_AMBIENCE) ambience();
if (PLAY_MUSIC) music();
// Each voice's level. The recordings are normalized to one loudness; AiDA's brighter voice still
// carries more, so she plays about 1.4 dB down
const VOICE_GAIN = { Nurse: 1, AiDA: 0.85 };
for (const [t, file, who] of PLAY_VO ? VOICEOVER : []) {
  cue(t, (at) => {
    if (!voice[file]) return;
    const source = ctx.createBufferSource();
    source.buffer = voice[file];
    const level = ctx.createGain();
    level.gain.value = VOICE_GAIN[who] ?? 1;
    source.connect(level).connect(bus);
    source.start(at);
  });
}
cues.sort((p, q) => p.t - q.t);

// C shows the voiceover lines as captions, to time a recording, with the caller's lines in Scene 11
const CAPTION_LINES = [...VOICEOVER.map(([t, , who, text]) => [t, who, text]), ...CALL.filter(([, who, text]) => who === 'caller' && text).map(([t, , text]) => [t, 'Jamie', text])].sort((p, q) => p[0] - q[0]);
const captions = el(stage, 'a captions');
let showCaptions = new URLSearchParams(location.search).has('captions');
hooks.push((t) => {
  const line = showCaptions ? CAPTION_LINES.findLast(([start]) => start <= t && t < start + 3.4) : null;
  const text = line ? `<span>${line[1]}: ${line[2]}</span>` : '';
  if (captions.innerHTML !== text) captions.innerHTML = text;
});

// ---------- Playback ----------

// Playback runs on the video's clock (v). The video plays Scene 01, then the product beat (timeline
// BEAT_START–0), then Scene 02 onward, so timeline times after the beat are BEAT seconds later on video.
// Each scene's last frame then holds for HOLD seconds before the next scene starts.
const HOLD = 2;
const beatTimeline = (v) => (v < BEAT_AT ? v : v < BEAT_AT + BEAT ? v - BEAT_AT + BEAT_START : v - BEAT);
const beatVideo = (t) => (t < 0 ? t - BEAT_START + BEAT_AT : t < BEAT_AT ? t : t + BEAT);
const HOLDS = SCENES.map(beatVideo).filter((v) => v > 0).sort((p, q) => p - q); // where each hold goes, before the holds
const LENGTH = DURATION + BEAT + HOLD * HOLDS.length;
const toVideo = (t) => { const v = beatVideo(t); return v + HOLD * HOLDS.filter((p) => p <= v).length; };
function toTimeline(v) {
  let held = 0;
  for (const p of HOLDS) {
    if (v < p + held) break;
    if (v < p + held + HOLD) return beatTimeline(p - 0.001); // holding the scene's last frame
    held += HOLD;
  }
  return beatTimeline(v - held);
}
const videoCues = cues.filter(({ t }) => SHOW_BEAT || t >= 0).map(({ t, play }) => ({ v: toVideo(t), play })).sort((p, q) => p.v - q.v);
const sceneStarts = SCENES.map(toVideo).sort((p, q) => p - q);
// ?t= is in timeline time, like every time in this file
const startAt = new URLSearchParams(location.search).get('t');
let now = Math.min(LENGTH, Math.max(0, startAt === null ? 0 : toVideo(Number(startAt) || 0)));
let playing = false;
let lastFrame = performance.now();
let scheduledTo = now;
const hint = document.getElementById('hint');

function fit() {
  const scale = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(${(innerWidth - 1920 * scale) / 2}px, ${(innerHeight - 1080 * scale) / 2}px) scale(${scale})`;
}
function updateHint() {
  const t = toTimeline(now);
  const scene = t < 0 ? 'Product beat' : `Scene ${String(SCENES.filter((start) => start >= 0).findLastIndex((start) => start <= t) + 1).padStart(2, '0')}`;
  hint.textContent = now >= LENGTH
    ? 'End · R to replay'
    : `${scene} · ${t.toFixed(1)} s · Space to ${now > 0 ? 'resume' : 'play'} · ← → scenes · C voiceover captions ${showCaptions ? 'on' : 'off'} · R to restart`;
  hint.classList.toggle('hidden', playing);
  document.body.classList.toggle('recording', playing);
}
// Plays any cue due in the next 300 ms at its exact time
function scheduleAudio() {
  if (!ctx || !bus) return;
  const horizon = now + 0.3;
  for (const { v, play } of videoCues) {
    if (v < scheduledTo) continue;
    if (v >= horizon) break;
    play(ctx.currentTime + Math.max(0, v - now));
  }
  scheduledTo = horizon;
}
function seek(v) {
  now = Math.min(LENGTH, Math.max(0, v));
  scheduledTo = now;
  newBus();
  render(toTimeline(now));
  updateHint();
}
function play() {
  if (now >= LENGTH) seek(0);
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
    now = Math.min(LENGTH, now + (ms - lastFrame) / 1000);
    scheduleAudio();
    if (now >= LENGTH) pause();
  }
  lastFrame = ms;
  render(toTimeline(now));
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
    render(toTimeline(now));
    updateHint();
  } else if (event.key === 'ArrowRight') {
    seek(sceneStarts.find((v) => v > now + 0.05) ?? LENGTH);
  } else if (event.key === 'ArrowLeft') {
    seek(sceneStarts.findLast((v) => v < now - 0.5) ?? 0);
  }
});
addEventListener('resize', fit);

fit();
render(toTimeline(now));
updateHint();
hint.textContent = 'Loading…';
document.fonts.ready.then(() => {
  updateHint();
  requestAnimationFrame(frame);
});
