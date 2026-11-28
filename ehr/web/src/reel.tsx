import { useEffect, useState } from 'react';
import { sidebarUrl } from './aida';
import './reel.css';

// Sizzle reel mode. Open the EHR with ?reel (http://localhost:5173/?reel), wait for "Ready", start
// recording and press Space. A large cursor clicks through Anne Brooks's chart; on each tab the
// detail that matters is highlighted and drops to the bottom of the screen. Then the cursor opens
// AiDA, the sidebar slides in, and each card flies into the sidebar module that holds it. Press R to
// reload and run it again.

export const reelMode = new URLSearchParams(window.location.search).has('reel');

type Category = 'background' | 'clinical' | 'care' | 'education';
// The aida component's category colors
const categories: Record<Category, { ink: string; glow: string }> = {
  background: { ink: '#DE4690', glow: '#FFE5F3' },
  clinical: { ink: '#175190', glow: '#D5E9FF' },
  care: { ink: '#566B32', glow: '#E5F8BF' },
  education: { ink: '#B65537', glow: '#FFE9D7' },
};

// Details pulled from a tab into one card. `find`: text of each thing to circle on the tab; `text`:
// the card's lines; `module`: words from the title of the sidebar module the card flies into.
type Fact = { find: string[]; text: string[]; module: string[]; category: Category };
// `open`: text of a record (note, order, result, medication) the cursor clicks before the facts
// are pulled, so they can come from its detail
type Step = { tab: string; subtab?: string; open?: string[]; facts: Fact[] };

const patient = { id: 'anne', row: 'Brooks', name: 'Anne' };
// AiDA opens on this tab, so the sidebar shows Anne's summary
const finalTab = { activity: 'Summary', subtab: 'Overview' };
// Phase 1 (Admission, 10/27 evening): values as charted by then, worded like the sidebar module
// each card flies into. Every step is on a sub-tab that isn't the one a tab opens on, and every
// record opened is one further down its list, not the one already selected, so the detail changes.
const steps: Step[] = [
  { tab: 'Notes', subtab: 'Nursing', open: ['Handoff note'], facts: [{ find: ['POD 0 right hip hemiarthroplasty', 'Enoxaparin starts tomorrow'], text: ['Hemiarthroplasty, POD 0', 'Enoxaparin starts 10/28 09:00'], module: ['surgery', 'plan'], category: 'care' }] },
  { tab: 'Orders', subtab: 'Order Review', facts: [{ find: ['Weight bearing as tolerated', 'PT evaluate and treat'], text: ['WBAT, posterior hip precautions', 'PT/OT start POD 1'], module: ['surgery', 'plan'], category: 'care' }] },
  { tab: 'Chart Review', subtab: 'Labs', open: ['CBC'], facts: [{ find: ['Hemoglobin', 'Hematocrit', 'WBC'], text: ['Hemoglobin 10.4, down from 12.1', 'Hematocrit 31.5%, down from 36.4', 'WBC 11.2, up from 9.8'], module: ['lab'], category: 'clinical' }] },
  { tab: 'Results', subtab: 'Imaging', open: ['XR pelvis and right hip, 2 views'], facts: [{ find: ['superior migration and external rotation'], text: ['Pre-op X-ray: Garden IV fracture'], module: ['test', 'imaging'], category: 'clinical' }] },
  { tab: 'MAR', subtab: 'PRN', open: ['Ondansetron'], facts: [{ find: ['Nausea after arrival from PACU'], text: ['Nausea: ondansetron 4 mg IV given'], module: ['symptom'], category: 'clinical' }] },
  { tab: 'Flowsheets', subtab: 'Pain', facts: [{ find: ['0-10 Pain Score', 'POSS'], text: ['Hip pain 5 → 4 after oxycodone', 'Drowsy, POSS 2'], module: ['symptom', 'pain'], category: 'clinical' }] },
  { tab: 'Flowsheets', subtab: 'Safety', facts: [{ find: ['Morse Fall Score', 'Bed Alarm', 'Braden Score'], text: ['High fall risk, Morse 75', 'Bed alarm on', 'Skin risk, Braden 16'], module: ['safety'], category: 'clinical' }] },
  { tab: 'Flowsheets', subtab: 'Education', facts: [{ find: ['precaution'], text: ['Hip precautions teaching: reinforce'], module: ['task', 'education', 'teaching'], category: 'education' }] },
  { tab: 'Summary', subtab: 'Flowsheet Overview', facts: [{ find: ['BP (cuff)', 'SpO2', 'Heart Rate'], text: ['BP 120/64', 'SpO2 95% on 2 L', 'HR 84'], module: ['vital'], category: 'clinical' }] },
];

// Reel time: runs at `speed` × real time, so → can fast-forward through a scene. Everything timed in
// the reel (sleeps, delayed calls, scrolling, every animation on the page) follows it.
let speed = 1;
let mark = { real: performance.now(), reel: 0 };
const clock = () => mark.reel + (performance.now() - mark.real) * speed;
const skipSpeed = 40;
let skipBadge: HTMLElement | null = null;
const animations = () => [...document.getAnimations(), ...(aidaRoot()?.getAnimations() ?? [])];
function setSpeed(next: number) {
  mark = { real: performance.now(), reel: clock() };
  speed = next;
  animations().forEach((animation) => { animation.playbackRate = next; });
  skipBadge?.remove();
  skipBadge = null;
  if (next === 1) return;
  skipBadge = div('reel-skip');
  skipBadge.textContent = `⏩ Scene ${skipTo}`;
  // Animations that start while skipping are sped up too
  const sync = () => {
    if (speed !== next) return;
    animations().forEach((animation) => { if (animation.playbackRate !== next) animation.playbackRate = next; });
    requestAnimationFrame(sync);
  };
  sync();
}
// Scenes are numbered from 1 in the order the reel reaches them; → plays fast to the next one
let sceneIndex = 0;
let skipTo = 0;
function scene() {
  sceneIndex += 1;
  if (speed !== 1 && sceneIndex >= skipTo) setSpeed(1);
}
function skipForward() {
  skipTo = Math.max(skipTo, sceneIndex) + 1;
  setSpeed(skipSpeed);
}
// Waits ms of reel time, ending early if the reel speeds up meanwhile
async function sleep(ms: number) {
  const end = clock() + ms;
  while (clock() < end) await new Promise((resolve) => window.setTimeout(resolve, Math.min(40, (end - clock()) / speed)));
}
const later = (callback: () => void, ms: number) => void sleep(ms).then(callback);
async function waitFor<T>(get: () => T | null | undefined | false, timeout = 15_000): Promise<T> {
  const start = performance.now();
  for (;;) {
    const value = get();
    if (value) return value;
    if (performance.now() - start > timeout) throw new Error('The reel timed out waiting for the page');
    await sleep(50);
  }
}
const px = (value: number) => `${Math.round(value)}px`;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const div = (className: string, parent: HTMLElement = document.body) => {
  const node = document.createElement('div');
  node.className = className;
  parent.append(node);
  return node;
};
const byText = (selector: string, text: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((node) => node.textContent?.trim() === text) ?? null;
const centerTab = (label: string) => byText('.patient-content > .activity-tabs .tab', label);
const subTab = (label: string) => byText('.patient-content .subtabs button', label);
const launcherHost = () => [...document.querySelectorAll<HTMLElement>('.aida-launcher *')].find((node) => node.shadowRoot) ?? null;
// The aida panel's shadow root, once the panel is on the page
function aidaRoot() {
  const slot = document.querySelector<HTMLElement>('.aida-panel-slot');
  if (!slot) return null;
  return slot.shadowRoot ?? [...slot.querySelectorAll<HTMLElement>('*')].find((node) => node.shadowRoot)?.shadowRoot ?? null;
}

// Sound effects, made with Web Audio so there are no files to ship. The context starts on the Space
// press that plays the reel (browsers only allow audio after a key or click).
let audio: AudioContext | null = null;
// A mouse click: a sharp press, then a softer release
function clickSound(loudness = 1) {
  if (!audio || speed !== 1) return;
  const ctx = audio;
  const tick = (at: number, volume: number, frequency: number) => {
    const length = Math.round(ctx.sampleRate * 0.025);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.value = volume * loudness;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(ctx.currentTime + at);
  };
  tick(0, 0.9, 3400);
  tick(0.075, 0.45, 2600);
}
// A swish of air: noise swept up then down through a band-pass filter
function swishSound() {
  if (!audio || speed !== 1) return;
  const ctx = audio;
  const seconds = 0.45;
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  const now = ctx.currentTime;
  filter.frequency.setValueAtTime(500, now);
  filter.frequency.exponentialRampToValueAtTime(2600, now + seconds * 0.55);
  filter.frequency.exponentialRampToValueAtTime(900, now + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.32, now + seconds * 0.5);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(now);
}
// A card locking into place: a low "ka-chunk" (a muted latch click with a short low thud under it,
// then a small settling click)
function dockSound() {
  if (!audio || speed !== 1) return;
  const ctx = audio;
  const now = ctx.currentTime;
  const latch = (at: number, volume: number, cutoff: number) => {
    const length = Math.round(ctx.sampleRate * 0.02);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 6;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now + at);
  };
  const thud = (frequency: number, end: number, volume: number, seconds: number) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(end, now + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.01);
  };
  latch(0, 0.9, 1800);
  thud(190, 85, 0.5, 0.12);
  thud(420, 300, 0.12, 0.05);
  latch(0.045, 0.35, 1200);
}
// A nurse call bell: a soft two-tone chime
function callSound() {
  if (!audio || speed !== 1) return;
  const ctx = audio;
  const tone = (at: number, frequency: number) => {
    for (const [multiple, volume] of [[1, 0.28], [2, 0.07], [3, 0.03]]) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency * multiple;
      const gain = ctx.createGain();
      const start = ctx.currentTime + at;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.4);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 1.5);
    }
  };
  tone(0, 880);
  tone(0.42, 698.5);
}

class Cursor {
  el = div('reel-cursor');
  x = window.innerWidth * 0.72;
  y = window.innerHeight + 80;
  bend = 1;
  constructor() {
    this.el.innerHTML = '<svg viewBox="0 0 32 40" width="46" height="58"><path d="M3 2 L3 31 L10.5 24.5 L15.5 36 L21 33.6 L16 22.4 L26 22.4 Z" fill="#fff" stroke="#1d1530" stroke-width="2.4" stroke-linejoin="round"/></svg>';
    this.place();
  }
  place() {
    this.el.style.transform = `translate(${px(this.x)}, ${px(this.y)})`;
  }
  async moveTo(x: number, y: number, pace = 1) {
    const distance = Math.hypot(x - this.x, y - this.y);
    const duration = clamp(170 + distance * 0.3, 200, 650) * pace;
    // A slight arc, bending the other way each move, reads as a hand on a mouse
    this.bend = -this.bend;
    const midX = (this.x + x) / 2 + ((y - this.y) / Math.max(distance, 1)) * distance * 0.12 * this.bend;
    const midY = (this.y + y) / 2 - ((x - this.x) / Math.max(distance, 1)) * distance * 0.12 * this.bend;
    await this.el.animate([
      { transform: `translate(${px(this.x)}, ${px(this.y)})` },
      { transform: `translate(${px(midX)}, ${px(midY)})`, offset: 0.5 },
      { transform: `translate(${px(x)}, ${px(y)})` },
    ], { duration, easing: 'cubic-bezier(.45,0,.2,1)' }).finished;
    this.x = x;
    this.y = y;
    this.place();
  }
  async press(color = '#7500c0') {
    const ripple = div('reel-ripple');
    ripple.style.left = px(this.x);
    ripple.style.top = px(this.y);
    ripple.style.setProperty('--ripple', color);
    ripple.addEventListener('animationend', () => ripple.remove());
    clickSound();
    await this.el.firstElementChild!.animate([{ transform: 'scale(1)' }, { transform: 'scale(.82)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' }).finished;
  }
  // Moves onto target (xAt across its width) and clicks it, or `clickable` when that differs
  async click(target: HTMLElement, pace = 1, clickable: HTMLElement = target, xAt = 0.5) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const rect = target.getBoundingClientRect();
    await this.moveTo(rect.left + Math.min(rect.width * xAt, 140), rect.top + rect.height / 2, pace);
    await this.press();
    clickable.click();
  }
  hide() {
    this.el.getAnimations().forEach((animation) => animation.cancel());
    this.el.style.opacity = '0';
    this.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
  }
  show() {
    this.el.style.opacity = '1';
    this.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  }
}

// The detail on screen: an exact match first, then any text containing it. Off-screen ones are
// scrolled into view.
async function findRow(needles: string[]): Promise<HTMLElement | null> {
  const content = document.querySelector<HTMLElement>('.patient-content');
  if (!content) return null;
  const texts: HTMLElement[] = [];
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (parent && !parent.closest('.activity-tabs, .subtabs, button.tab') && parent.getClientRects().length) texts.push(parent);
  }
  const textOf = (node: HTMLElement) => (node.textContent ?? '').trim().toLowerCase();
  for (const needle of needles) {
    const lower = needle.toLowerCase();
    const match = texts.find((node) => textOf(node) === lower) ?? texts.find((node) => textOf(node).includes(lower));
    if (!match) continue;
    const row = match.closest<HTMLElement>('tr, .order-card, .note-card, li, label') ?? match;
    const rect = row.getBoundingClientRect();
    const view = visibleRect(row);
    if (view.height < rect.height - 2 || rect.top < 80 || rect.bottom > window.innerHeight - 20) {
      row.scrollIntoView({ block: 'center', behavior: speed === 1 ? 'smooth' : 'instant' });
      await settled(row);
    }
    return row;
  }
  return null;
}
// Waits until a scroll has stopped moving node
async function settled(node: HTMLElement) {
  let last = NaN;
  let still = 0;
  const start = performance.now();
  while (still < 3 && performance.now() - start < 1500) {
    await new Promise(requestAnimationFrame);
    const top = node.getBoundingClientRect().top;
    still = top === last ? still + 1 : 0;
    last = top;
  }
}
// The part of node that's on screen: grids scroll sideways to the newest column, so a row's own box
// can start well off to the left
function visibleRect(node: HTMLElement) {
  let { left, top, right, bottom } = node.getBoundingClientRect();
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const box = parent.getBoundingClientRect();
    if (style.overflowX !== 'visible') {
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
    }
    if (style.overflowY !== 'visible') {
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
    }
  }
  left = Math.max(left, 0);
  top = Math.max(top, 0);
  right = Math.min(right, window.innerWidth);
  bottom = Math.min(bottom, window.innerHeight);
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}
// Where a card pops from when nothing on the tab matched
const fallbackRect = () => {
  const rect = document.querySelector('.patient-content')?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  return new DOMRect(rect.left + rect.width * 0.3, rect.top + rect.height * 0.4, rect.width * 0.4, 44);
};
const union = (rects: DOMRect[]) => {
  const left = Math.min(...rects.map((rect) => rect.left));
  const top = Math.min(...rects.map((rect) => rect.top));
  return new DOMRect(left, top, Math.max(...rects.map((rect) => rect.right)) - left, Math.max(...rects.map((rect) => rect.bottom)) - top);
};

// Draws a box around node that follows it; returns a function that clears it
function circle(node: HTMLElement) {
  const mark = div('reel-circle');
  mark.innerHTML = '<svg><rect rx="10" pathLength="100"/></svg>';
  const svg = mark.querySelector('svg')!;
  const box = mark.querySelector('rect')!;
  const tilt = Math.random() * 3 - 1.5;
  let frame = 0;
  const place = () => {
    const rect = visibleRect(node);
    const padX = 8;
    const padY = 5;
    // Kept on screen, and tilted less the wider it is so a long box's ends stay on the row
    const left = Math.max(4, rect.left - padX);
    const right = Math.min(window.innerWidth - 4, rect.right + padX);
    mark.style.rotate = `${(tilt * Math.min(1, 260 / (right - left))).toFixed(2)}deg`;
    const width = right - left;
    const height = rect.height + padY * 2;
    Object.assign(mark.style, { left: px(left), top: px(rect.top - padY), width: px(width), height: px(height) });
    // Drawn in pixels, so the corners stay round on any size of box
    svg.setAttribute('viewBox', `0 0 ${Math.round(width)} ${Math.round(height)}`);
    Object.entries({ x: 2, y: 2, width: Math.max(0, Math.round(width) - 4), height: Math.max(0, Math.round(height) - 4) }).forEach(([key, value]) => box.setAttribute(key, String(value)));
    frame = requestAnimationFrame(place);
  };
  place();
  return () => {
    mark.classList.add('reel-circle-out');
    window.setTimeout(() => {
      cancelAnimationFrame(frame);
      mark.remove();
    }, 350);
  };
}

// The layer the fallen cards sit on, which zooms with the page
let layer: HTMLElement | null = null;
const pileLayer = () => (layer ??= div('reel-pile'));

type Chip = { el: HTMLElement; card: HTMLElement; body: HTMLElement; fact: Fact; x: number; y: number; w: number; h: number; rot: number };
const pile: Chip[] = [];
// Spread across the bottom of the screen, stacking where cards land close together
const spots = [0.1, 0.58, 0.32, 0.84, 0.2, 0.47, 0.72, 0.02, 0.38, 0.94, 0.64, 0.26];

function makeChip(fact: Fact, tab: string) {
  const el = div('reel-chip', pileLayer());
  const card = div('reel-chip-card', el);
  const { ink, glow } = categories[fact.category];
  card.style.setProperty('--ink', ink);
  card.style.setProperty('--glow', glow);
  const body = div('reel-chip-body', card);
  const label = document.createElement('span');
  label.className = 'reel-chip-tab';
  label.textContent = tab;
  body.append(label);
  if (fact.text.length > 1) body.classList.add('reel-chip-multi');
  for (const line of fact.text) {
    const text = document.createElement('strong');
    text.textContent = line;
    body.append(text);
  }
  return { el, card, body };
}

async function dropChip(fact: Fact, tab: string, source: DOMRect, index: number, pace: number) {
  const { el, card, body } = makeChip(fact, tab);
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const x = 20 + spots[index % spots.length] * (window.innerWidth - w - 40);
  // Lands on the floor, or resting on the highest card that's really under it (overlapping a third
  // of its width or more), sunk a little into it like a pile
  const under = pile.filter((chip) => Math.min(chip.x + chip.w, x + w) - Math.max(chip.x, x) > w * 0.33);
  const y = Math.min(window.innerHeight - h - 18, ...under.map((chip) => chip.y - h * 0.55));
  const rot = ((index * 37) % 15) - 7;
  Object.assign(el.style, { left: px(x), top: px(y), width: px(w), height: px(h) });
  card.style.transform = `rotate(${rot}deg)`;
  const chip: Chip = { el, card, body, fact, x, y, w, h, rot };
  pile.push(chip);
  // Pops out of the highlighted row, then falls with gravity and bounces where it lands
  const fromX = clamp(source.left + 30, 12, window.innerWidth - w - 12) - x;
  const fromY = clamp(source.top + source.height / 2 - h / 2, 70, window.innerHeight - h) - y;
  const duration = clamp(1000 * pace, 700, 1450);
  // The pop out of the row is quick at any pace; the fall takes the rest
  const pop = 150 / duration;
  el.animate([{ transform: `translateX(${px(fromX)})` }, { transform: `translateX(${px(fromX)})`, offset: pop }, { transform: 'translateX(0)' }], { duration, easing: 'cubic-bezier(.3,.4,.4,1)' });
  await card.animate([
    { transform: `translateY(${px(fromY)}) scale(.55)`, opacity: 0 },
    { transform: `translateY(${px(fromY - 30)}) scale(1.1) rotate(${rot * 0.3}deg)`, opacity: 1, offset: pop, easing: 'cubic-bezier(.4,0,.8,.55)' },
    { transform: `translateY(0) rotate(${rot}deg) scale(1.02, .96)`, offset: 0.8, easing: 'ease-out' },
    { transform: `translateY(${px(-18)}) rotate(${rot * 0.7}deg)`, offset: 0.9, easing: 'ease-in' },
    { transform: `translateY(0) rotate(${rot}deg)` },
  ], { duration }).finished;
  // Cards already in the pile jolt when one lands on them
  for (const other of under) other.card.animate([{ translate: '0 0' }, { translate: '0 5px' }, { translate: '0 0' }], { duration: 180 });
}

// As the sidebar slides in, its edge shoves the cards in its way to the left, tilting them
function pushPile(ms: number) {
  const end = clock() + ms;
  const step = () => {
    const pane = document.querySelector('.compare-pane');
    if (pane) {
      const edge = pane.getBoundingClientRect().left - 14;
      for (const chip of pile) {
        const over = chip.x + chip.w - edge;
        if (over <= 0) continue;
        chip.x -= over;
        chip.rot = clamp(chip.rot - over * 0.06, -15, 15);
        chip.el.style.left = px(chip.x);
        chip.card.style.transform = `rotate(${chip.rot}deg)`;
      }
    }
    // Until the slide-in has finished, however fast the reel is running
    if (clock() < end || pane?.getAnimations().some((animation) => animation.playState === 'running')) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Shot 5A: Anne's call light goes on. The frame freezes gray at once, a large alert slides in at
// the top right, rings three times, and pulses in silence before both clear.
async function callLight(holdMs = 7200) {
  // The frame freezes the instant the bell rings, then the alert slides in over it
  const freeze = div('reel-freeze');
  div('reel-flash');
  const alert = div('reel-call');
  callSound();
  later(callSound, 1500);
  later(callSound, 3000);
  alert.innerHTML = `<div class="reel-call-light"><span></span><span></span><svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/></svg></div><div class="reel-call-text"><span class="reel-call-kind">Call light</span><strong>412A</strong><span class="reel-call-name">Brooks, Anne</span></div>`;
  // Three rings, then the alert keeps pulsing in silence
  await sleep(holdMs);
  alert.classList.add('reel-call-out');
  freeze.classList.add('reel-freeze-out');
  await sleep(420);
  alert.remove();
  freeze.remove();
  document.querySelectorAll('.reel-flash').forEach((flash) => flash.remove());
}

// The sidebar header: name and MRN come from the EHR's patient panel; the care stage is AiDA's own
// judgement from the whole chart, so it shows AiDA thinking before it appears
const headerParts: Record<string, string> = {
  name: '.patient-header h2',
  mrn: '.patient-header .mrn-row > span:first-child',
  // The stage label and its progress dots appear together (querySelector finds the label first)
  stage: '.patient-header .care-stage, .patient-header .stage-dots',
  // The EHR tab the cards are for, above the cards ("Summary · Overview")
  tab: '.screen-tab',
};
// The rest of the sidebar, hidden so it slides in empty: the header box appears as the name comes
// over, the footer and Add Card with the cards, and the component's own loading list never (the
// reel shows AiDA's loader large instead)
const panelParts: Record<string, string> = {
  header: '.patient-header',
  chrome: '.static-footer, .add-card-entry',
  loading: '.retrieval-screen',
};
const headerSources: Record<string, () => HTMLElement | null | undefined> = {
  name: () => document.querySelector<HTMLElement>('.storyboard h2'),
  mrn: () => document.querySelector<HTMLElement>('.storyboard .mrn'),
};

// Circles the name and MRN in the EHR's patient panel and flies copies into the sidebar header
async function fillHeader(root: ShadowRoot, cards: ReturnType<typeof hideAidaCards>) {
  cards.reveal('header');
  await sleep(250);
  const clears: (() => void)[] = [];
  const flights: Promise<void>[] = [];
  for (const key of Object.keys(headerSources)) {
    const from = headerSources[key]();
    const to = root.querySelector<HTMLElement>(headerParts[key]);
    if (!from || !to) {
      cards.reveal(key);
      continue;
    }
    clears.push(circle(from));
    await sleep(300);
    flights.push(flyText(from, to, () => cards.reveal(key)));
    await sleep(260);
  }
  await Promise.all(flights);
  clears.forEach((clear) => clear());
}

// "Identifying care stage" with bouncing dots where the stage goes; returns a function that clears it
function think(stage: HTMLElement) {
  const label = div('reel-thinking');
  label.innerHTML = 'Identifying care stage<span></span><span></span><span></span>';
  const size = parseFloat(getComputedStyle(stage).fontSize);
  let frame = 0;
  // Follows the stage spot, at its size, through the zoom
  const place = () => {
    const rect = stage.getBoundingClientRect();
    const scale = stage.offsetWidth ? rect.width / stage.offsetWidth : 1;
    label.style.fontSize = `${size * scale}px`;
    Object.assign(label.style, { right: px(window.innerWidth - rect.right), top: px(rect.top + rect.height / 2) });
    frame = requestAnimationFrame(place);
  };
  place();
  return async () => {
    await label.animate([{ opacity: 1 }, { opacity: 0, translate: '0 -6px' }], { duration: 220, fill: 'forwards' }).finished;
    cancelAnimationFrame(frame);
    label.remove();
  };
}

// A copy of from's text flies onto to, and to pops in as it lands
async function flyText(from: HTMLElement, to: HTMLElement, land: () => void) {
  const start = visibleRect(from);
  const end = to.getBoundingClientRect();
  const pill = div('reel-pill');
  pill.textContent = (from.textContent ?? '').trim();
  const lift = Math.min(start.top, end.top) - 60;
  await pill.animate([
    { left: px(start.left), top: px(start.top + start.height / 2 - 18), scale: '.85', opacity: 0 },
    { scale: '1.08', opacity: 1, offset: 0.15 },
    { left: px((start.left + end.left) / 2), top: px(lift), offset: 0.5 },
    { left: px(end.left), top: px(end.top + end.height / 2 - 18), scale: '1', opacity: 1 },
  ], { duration: 900, easing: 'cubic-bezier(.5,0,.25,1)', fill: 'forwards' }).finished;
  land();
  await pill.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).finished;
  pill.remove();
}

// AiDA's own loading orbits, large, over the sidebar's card area, with what it's doing in big text.
// Lives in the sidebar's shadow root so the component's orbit animation applies.
const loaderStyle = `
.reel-loader{position:fixed;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:36px;padding:0 32px;box-sizing:border-box;background:linear-gradient(180deg,#fff 0%,#f6f0fc 100%);text-align:center}
.reel-loader .loading-orbits{scale:.9}
.reel-loader-text{display:flex;flex-direction:column;gap:16px;max-width:600px}
.reel-loader h3{margin:0;color:#7500c0;font:700 clamp(32px,3vw,54px)/1.1 Rajdhani,sans-serif}
.reel-loader p{margin:0;color:#6b5a7e;font:500 clamp(17px,1.4vw,24px)/1.35 Barlow,sans-serif}
`;
async function aidaLoader(root: ShadowRoot) {
  const area = root.querySelector<HTMLElement>('.card-scroll');
  if (!area) return null;
  const base = `${sidebarUrl}/aida-component/`;
  const manifest = await fetch(`${base}reference/asset-manifest.json`).then((response) => response.json() as Promise<Record<string, { file: string }>>).catch(() => null);
  const orb = (key: string) => manifest?.[key] ? `<img alt="" src="${base}assets/${manifest[key].file}">` : '';
  const loader = document.createElement('div');
  loader.className = 'reel-loader';
  loader.innerHTML = `<style>${loaderStyle}</style><div class="loading-orbits" aria-hidden="true"><div class="large-orb">${orb('346-6424-imgEllipse26')}</div><div class="orb-track"><div class="small-orb">${orb('346-6425-imgEllipse27')}</div></div></div><div class="reel-loader-text"><h3></h3><p></p></div>`;
  root.append(loader);
  // Placed over the card area, correcting for whatever box the panel positions fixed elements in
  const want = area.getBoundingClientRect();
  Object.assign(loader.style, { left: px(want.left), top: px(want.top), width: px(want.width), height: px(want.height) });
  const got = loader.getBoundingClientRect();
  Object.assign(loader.style, { left: px(2 * want.left - got.left), top: px(2 * want.top - got.top) });
  loader.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
  const text = loader.querySelector<HTMLElement>('.reel-loader-text')!;
  return {
    async phase(title: string, detail: string) {
      if (text.textContent) await text.animate([{ opacity: 1 }, { opacity: 0, translate: '0 -14px' }], { duration: 260, fill: 'forwards' }).finished;
      text.querySelector('h3')!.textContent = title;
      text.querySelector('p')!.textContent = detail;
      await text.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).finished;
    },
    // Centers the orbs and text in the top `visible` px of the card area (in the sidebar's own scale)
    fitTo(visible: number) {
      const height = loader.getBoundingClientRect().height / (zoomTransform ? zoomLevel : 1);
      loader.style.transition = `padding-bottom ${zoomMs}ms cubic-bezier(.65,0,.25,1)`;
      loader.style.paddingBottom = px(Math.max(0, height - visible));
    },
    top: () => loader.getBoundingClientRect().top,
    async done() {
      await loader.animate([{ opacity: 1, scale: '1' }, { opacity: 0, scale: '1.04' }], { duration: 450, easing: 'ease-in', fill: 'forwards' }).finished;
      loader.remove();
    },
  };
}

// Keeps the aida cards hidden until a card lands on them, from the moment the panel is on the page
function hideAidaCards() {
  const style = document.createElement('style');
  const revealed = new Set<string>();
  const hidden = ['.card', ...Object.values(headerParts), ...Object.values(panelParts)].join(',');
  // Hidden at once; only revealing animates
  const base = `${hidden}{opacity:0;scale:.92;transition:none}`;
  const selector = (id: string) => headerParts[id] ?? panelParts[id] ?? `.card[data-card-id="${CSS.escape(id)}"]`;
  const write = () => {
    style.textContent = base + [...revealed].map((id) => `${selector(id)}{opacity:1;scale:1;transition:opacity .3s ease,scale .6s cubic-bezier(.34,1.7,.64,1)}`).join('');
  };
  write();
  // Attached the moment the panel is put on the page (an observer runs before the browser paints),
  // so nothing in it shows for even a frame
  const attach = () => {
    const root = aidaRoot();
    if (!root) return false;
    root.append(style);
    return true;
  };
  const watch = new MutationObserver(() => { if (attach()) watch.disconnect(); });
  if (!attach()) watch.observe(document.body, { childList: true, subtree: true });
  return {
    reveal(id: string) {
      revealed.add(id);
      write();
    },
    done() {
      watch.disconnect();
      style.remove();
    },
  };
}

// The sidebar has finished composing: cards are on the page and stay put for a moment
async function cardsReady() {
  let count = 0;
  let since = performance.now();
  return waitFor(() => {
    const root = aidaRoot();
    const cards = root && !root.querySelector('.retrieval-screen') ? root.querySelectorAll('article.card').length : 0;
    if (cards !== count) {
      count = cards;
      since = performance.now();
    }
    return count > 0 && performance.now() - since > 450 ? root : null;
  }, 600_000);
}

// Scrolls the sidebar to top over ms, easing in and out
function scrollSidebar(scroller: HTMLElement, top: number, ms: number) {
  const from = scroller.scrollTop;
  const to = clamp(top, 0, scroller.scrollHeight - scroller.clientHeight);
  const start = clock();
  return new Promise<void>((resolve) => {
    const step = () => {
      const t = Math.min(1, (clock() - start) / ms);
      scroller.scrollTop = from + (to - from) * (0.5 - Math.cos(Math.PI * t) / 2);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

const flightMs = 560;
async function fly(chip: Chip, to: DOMRect, delay: number) {
  const duration = flightMs;
  later(swishSound, delay);
  later(dockSound, delay + duration - 40);
  const timing = { duration, delay, easing: 'cubic-bezier(.6,0,.25,1)', fill: 'forwards' as const };
  const lift = Math.min(chip.y, to.top) - 90;
  chip.el.style.zIndex = '10003';
  chip.el.animate([
    { left: px(chip.x), top: px(chip.y), width: px(chip.w), height: px(chip.h) },
    { left: px((chip.x + to.left) / 2), top: px(lift), offset: 0.45 },
    { left: px(to.left), top: px(to.top), width: px(to.width), height: px(to.height) },
  ], timing);
  chip.card.animate([{ transform: `rotate(${chip.rot}deg) scale(1)` }, { transform: 'rotate(0deg) scale(1.08)', offset: 0.45 }, { transform: 'rotate(0deg) scale(1)' }], timing);
  chip.body.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], timing);
  await sleep(delay + duration);
  await chip.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' }).finished;
  chip.el.remove();
}

// Zooms the whole EHR in on the sidebar: scaled about its top-left corner, then moved so the
// sidebar's right edge meets the screen's and its top sits at the top. The browser draws the zoomed
// page at full resolution, so text stays sharp. Returns where the sidebar's left edge lands.
const zoomLevel = 1.4;
let zoomTransform = '';
const zoomMs = 1400;
type Zoom = { x: number; y: number; sidebarLeft: number };
function planZoom(): Zoom | null {
  const pane = document.querySelector<HTMLElement>('.compare-pane');
  if (!pane) return null;
  const rect = pane.getBoundingClientRect();
  const x = window.innerWidth - zoomLevel * rect.right;
  const y = -zoomLevel * Math.max(0, rect.top - 4);
  return { x, y, sidebarLeft: x + zoomLevel * rect.left };
}
// The page and the fallen cards' layer zoom together, so the cards stay put on the page
const zoomed = () => [document.querySelector<HTMLElement>('.hyperspace'), pileLayer()].filter((node): node is HTMLElement => Boolean(node));
async function zoomToSidebar(zoom: Zoom) {
  zoomTransform = `translate(${px(zoom.x)}, ${px(zoom.y)}) scale(${zoomLevel})`;
  await Promise.all(zoomed().map((node) => {
    node.style.transformOrigin = '0 0';
    // Set first, so the page stays zoomed once the animation ends (and is redrawn sharp)
    node.style.transform = zoomTransform;
    return node.animate([{ transform: 'none' }, { transform: zoomTransform }], { duration: zoomMs, easing: 'cubic-bezier(.65,0,.25,1)' }).finished;
  }));
}
async function zoomOut() {
  if (!zoomTransform) return;
  await Promise.all(zoomed().map((node) => {
    node.style.transform = '';
    return node.animate([{ transform: zoomTransform }, { transform: 'none' }], { duration: 1100, easing: 'cubic-bezier(.65,0,.25,1)' }).finished;
  }));
  zoomTransform = '';
}

// Grays out everything but the sidebar and the cards, while the cards fly in
function grayBackground() {
  const pane = document.querySelector<HTMLElement>('.compare-pane')?.getBoundingClientRect();
  if (!pane) return () => {};
  const left = div('reel-gray');
  Object.assign(left.style, { left: '0', top: '0', width: px(pane.left), height: '100%' });
  const top = div('reel-gray');
  Object.assign(top.style, { left: px(pane.left), top: '0', width: px(window.innerWidth - pane.left), height: px(pane.top) });
  return () => [left, top].forEach((part) => {
    part.classList.add('reel-gray-out');
    later(() => part.remove(), 450);
  });
}

async function swoop(root: ShadowRoot, cards: ReturnType<typeof hideAidaCards>) {
  const scroller = root.querySelector<HTMLElement>('.card-scroll');
  const cardEl = (id: string) => root.querySelector<HTMLElement>(`article.card[data-card-id="${CSS.escape(id)}"]`);
  const modules = [...root.querySelectorAll<HTMLElement>('article.card')].map((card) => ({ id: card.dataset.cardId ?? '', title: (card.querySelector('h3')?.textContent ?? '').toLowerCase(), chips: [] as Chip[] }));
  if (!modules.length) return;
  for (const chip of pile) {
    const module = modules.find((item) => chip.fact.module.some((word) => item.title.includes(word))) ?? modules.reduce((fewest, item) => item.chips.length < fewest.chips.length ? item : fewest);
    module.chips.push(chip);
  }
  const flying: Promise<void>[] = [];
  let landed = 0;
  for (const module of modules) {
    let card = cardEl(module.id);
    if (!card) continue;
    // Brings the module into view, scrolling as little as needed
    if (scroller) {
      const view = visibleRect(scroller);
      const rect = card.getBoundingClientRect();
      // A module taller than the view is brought to its top only when it starts low in the view, so the
      // first one doesn't scroll the "Summary · Overview" label away
      const tall = rect.height > view.height - 40;
      const by = tall ? (rect.top > view.top + view.height * 0.35 ? rect.top - view.top - 16 : 0) : rect.bottom > view.bottom - 16 ? rect.bottom - view.bottom + 24 : 0;
      if (by > 0) {
        // Holds on the modules just built before moving on
        await sleep(landed - clock());
        await scrollSidebar(scroller, scroller.scrollTop + by, clamp(by * 0.8, 300, 550));
        await sleep(40);
        card = cardEl(module.id) ?? card;
      }
    }
    if (!module.chips.length) {
      cards.reveal(module.id);
      await sleep(80);
      continue;
    }
    const target = card.getBoundingClientRect();
    flying.push(...module.chips.map((chip, index) => fly(chip, target, index * 90)));
    landed = clock() + flightMs + (module.chips.length - 1) * 90;
    // The module pops in as its first card lands; the next module's cards are already on their way
    const id = module.id;
    later(() => cards.reveal(id), flightMs * 0.8);
    await sleep(120 + (module.chips.length - 1) * 90);
  }
  await Promise.all(flying);
  cards.done();
  if (!scroller) return;
  scene();
  // Back to the top, then a slow scroll down through everything that was built
  await sleep(900);
  await scrollSidebar(scroller, 0, 1400);
  await sleep(1300);
  // Glides from module to module, resting briefly on each
  const length = scroller.scrollHeight - scroller.clientHeight;
  const base = scroller.getBoundingClientRect().top - scroller.scrollTop;
  const stops = [...root.querySelectorAll<HTMLElement>('article.card')]
    .map((card) => clamp(card.getBoundingClientRect().top - base - 16, 0, length))
    .filter((top, index, all) => top > 80 && all.indexOf(top) === index);
  if (stops.at(-1) !== length) stops.push(length);
  for (const top of stops) {
    await scrollSidebar(scroller, top, clamp((top - scroller.scrollTop) * 1.4, 450, 900));
    await sleep(550);
  }
}

// Matches the slide-in in reel.css
const slideMs = 1700;

async function run() {
  const cursor = new Cursor();
  await sleep(300);
  const row = await waitFor(() => [...document.querySelectorAll<HTMLElement>('.patient-list tbody tr')].find((item) => item.textContent?.includes(patient.row)));
  await cursor.click(row, 1.1, row, 0.08);
  await waitFor(() => centerTab('Summary'));
  await sleep(900);
  let index = 0;
  let tab = finalTab.activity;
  let subtab: string | undefined = finalTab.subtab;
  for (const [stepIndex, step] of steps.entries()) {
    scene();
    const pace = 1 * (0.4 / 1) ** (stepIndex / Math.max(1, steps.length - 1));
    if (step.tab !== tab) {
      await cursor.click(await waitFor(() => centerTab(step.tab)), Math.min(pace, 1.1));
      tab = step.tab;
      subtab = undefined;
    }
    if (step.subtab && step.subtab !== subtab) {
      await cursor.click(await waitFor(() => subTab(step.subtab!)), Math.min(pace, 1.1));
      subtab = step.subtab;
    }
    await sleep(380 * pace);
    if (step.open) {
      const record = await findRow(step.open);
      if (record) {
        await cursor.click(record, Math.min(pace, 1.1), record, 0.3);
        await sleep(450 * pace);
      }
    }
    for (const fact of step.facts) {
      // Circles each thing in turn, then pulls them all into one card
      const nodes: HTMLElement[] = [];
      const clears: (() => void)[] = [];
      for (const needle of fact.find) {
        const node = await findRow([needle]);
        if (!node) continue;
        nodes.push(node);
        clears.push(circle(node));
        await sleep(330 * pace);
      }
      await sleep(120 * pace);
      const source = nodes.length ? union(nodes.map(visibleRect)) : fallbackRect();
      void dropChip(fact, step.subtab ? `${step.tab} · ${step.subtab}` : step.tab, source, index++, pace);
      later(() => clears.forEach((clear) => clear()), 220);
      await sleep(320 * pace);
    }
    // Lets the first cards finish falling before moving on
    await sleep(Math.max(0, pace - 1) * 700);
  }
  scene();
  // Back to the Summary overview, where AiDA opens
  await sleep(500);
  if (tab !== finalTab.activity) await cursor.click(await waitFor(() => centerTab(finalTab.activity)), 0.9);
  await cursor.click(await waitFor(() => subTab(finalTab.subtab)), 0.9);
  await sleep(450);
  await callLight();
  await sleep(1200);
  scene();
  const host = await waitFor(launcherHost);
  const rect = host.getBoundingClientRect();
  await cursor.moveTo(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.9);
  await sleep(120);
  await cursor.press();
  const cards = hideAidaCards();
  host.shadowRoot!.querySelector('button')!.click();
  const slid = clock() + slideMs;
  pushPile(slideMs + 300);
  void cursor.moveTo(window.innerWidth * 0.42, window.innerHeight * 0.5, 1.4).then(() => cursor.hide());
  const root = await cardsReady();
  await sleep(Math.max(300, slid - clock()));
  // AiDA works out where Anne is in her stay, then what matters at that point, on this tab
  scene();
  // 1. The name and MRN come over from the EHR, with AiDA's loader (orbs only) in the card area
  const loader = await aidaLoader(root);
  await fillHeader(root, cards);
  // 2. Zooms in on the sidebar while the header works out the care stage
  const stageSpot = root.querySelector<HTMLElement>(headerParts.stage);
  const thinking = stageSpot ? think(stageSpot) : null;
  const zoom = planZoom();
  if (zoom) {
    loader?.fitTo((window.innerHeight - (zoom.y + zoomLevel * loader.top())) / zoomLevel);
    await zoomToSidebar(zoom);
  }
  // 3. What AiDA is doing, in big text; the stage lands between the two lines
  await loader?.phase(`Understanding ${patient.name}'s stay`, 'Reading her notes, orders, labs, meds and flowsheets');
  await sleep(1800);
  await thinking?.();
  cards.reveal('stage');
  await sleep(700);
  const stage = root.querySelector(headerParts.stage)?.textContent?.trim().toLowerCase() || 'this stage';
  await loader?.phase('Finding what you need right now', `Pulled from across the EHR, for this point in her ${stage === 'admitted' ? 'admission' : 'stay'}`);
  await sleep(2200);
  // 4. The loader clears to the tab the cards are for, then zooms back out for the cards
  await loader?.done();
  cards.reveal('tab');
  await sleep(1000);
  await zoomOut();
  const ungray = grayBackground();
  scene();
  cards.reveal('chrome');
  await swoop(root, cards);
  scene();
  // Log out: the press only (the EHR's own button shows a "disabled in the demo" notice), then the
  // screen fades out
  await sleep(500);
  ungray();
  await sleep(450);
  const logOut = byText('.global-toolbar button', 'Log Out');
  if (!logOut) return;
  const out = logOut.getBoundingClientRect();
  cursor.x = out.left + out.width / 2 - 120;
  cursor.y = out.bottom + 160;
  cursor.place();
  cursor.show();
  await cursor.moveTo(out.left + out.width / 2, out.top + out.height / 2, 1.1);
  await sleep(150);
  await cursor.press();
  await sleep(250);
  div('reel-logout');
}

// Fonts the sidebar uses, for the cards
function loadFonts() {
  const fonts = [['Barlow', 'Barlow-Medium.ttf', '500'], ['Barlow', 'Barlow-Bold.ttf', '700'], ['Rajdhani', 'Rajdhani-Bold.ttf', '700']];
  for (const [family, file, weight] of fonts) {
    const face = new FontFace(family, `url(${sidebarUrl}/aida-component/assets/${file})`, { weight });
    document.fonts.add(face);
    void face.load().catch(() => {});
  }
}

// Asks the sidebar server for Anne's summary ahead of time, so it's cached when AiDA opens
async function warmUp() {
  const response = await fetch(`${sidebarUrl}/api/sidebar/patients/${patient.id}/compose`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context: 'overview', tab: finalTab, stage: null, lockedCards: [], removedCardIds: [] }),
  });
  const text = await response.text();
  if (!response.ok || !text.includes('"event":"payload"')) throw new Error('warm-up failed');
}

const startScene = Number(new URLSearchParams(window.location.search).get('scene')) || 0;
function play(onError: () => void) {
  if (startScene > 0) {
    skipTo = startScene;
    setSpeed(skipSpeed);
  }
  run().catch((error: Error) => {
    console.error(error);
    onError();
  });
}

export function Reel() {
  const [status, setStatus] = useState<'warming' | 'ready' | 'failed' | 'running' | 'error'>('warming');
  useEffect(() => {
    document.documentElement.classList.add('reel-mode');
    loadFonts();
    // After the page's own reset on load, which clears the sidebar server's view of the chart
    // Opened from ← (or ?scene=N), Space plays fast to that scene: the browser only allows sound
    // after a key press on the page, so it waits for one rather than starting by itself
    const timer = window.setTimeout(() => void warmUp().then(() => setStatus('ready'), () => setStatus('failed')), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      void audio?.resume();
      if (event.key === 'r' || event.key === 'R') window.location.assign('?reel');
      if (event.key === 'ArrowRight' && status === 'running') skipForward();
      if (event.key === 'ArrowLeft') window.location.assign(`?reel&scene=${Math.max(0, sceneIndex - 1)}`);
      if (event.key !== ' ' || (status !== 'ready' && status !== 'failed')) return;
      event.preventDefault();
      audio ??= new AudioContext();
      void audio.resume();
      setStatus('running');
      play(() => setStatus('error'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status]);
  const label = { warming: 'Warming up AiDA…', ready: startScene > 0 ? `Ready · Space to play from scene ${startScene} · R to start over` : 'Ready · Space to play · → skip a scene · ← back a scene · R to reset', failed: 'AiDA warm-up failed · Space to play anyway', running: '', error: 'The reel stopped · R to reset' }[status];
  return label ? <div className="reel-status">{label}</div> : null;
}
