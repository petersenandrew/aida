// Captures the reel's product shots from the running app, so every frame of UI in the reel is the
// real EHR and the real AiDA component. Start the app first (npm run dev, with the stub models), then:
//
//   node reel/capture.mjs
//
// It drives a headless Chrome through Anne Brooks's chart: the EHR tabs, AiDA opening and finding the
// care stage, Stack, a tab change, a source link, the stage moving to Ready, and the ride home on the
// Discharge plan card for the call. Each state is saved as a 3x WebP (sharp up to the reel's deepest zoom, 2.6x in Scene 05) in reel/shots/, and shots.json records where the elements the
// reel points at are (in 1920×1080 page pixels), so its cursor, crops and magnifiers land on them. It
// resets the demo before and after, so the database ends as it started. Set CHROME to use another
// Chrome or Edge binary.

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const APP = process.env.APP_URL ?? 'http://localhost:5173/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = new URL('./shots/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- A minimal DevTools protocol client ----------

const port = 9350;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), 'aida-reel-capture')}`, '--window-size=1920,1080', '--hide-scrollbars', 'about:blank']);
let targets;
for (let i = 0; i < 60 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await wait(250); }
}
const socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve));
let nextId = 0;
const pending = new Map();
const pageErrors = [];
const held = []; // compose requests paused by the Fetch domain, so the loading state stays on screen
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
  if (message.method === 'Runtime.exceptionThrown') pageErrors.push(message.params.exceptionDetails.exception?.description);
  if (message.method === 'Fetch.requestPaused') held.push(message.params.requestId);
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++nextId;
  pending.set(id, resolve);
  socket.send(JSON.stringify({ id, method, params }));
});
// Runs fn(...args) in the page and returns its JSON result
async function call(fn, ...args) {
  const { result } = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result?.value;
}
async function until(fn, what, ms = 20000, ...args) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await call(fn, ...args)) return;
    await wait(150);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const manifest = { size: [1920, 1080], shots: {}, rects: {}, cards: {} };
// For the video only, MD Notes keeps its first three notes so more of the cards under it shows, and the
// Discharge checklist keeps its first six tasks, as short as the Summary view's Discharge Tasks. Also for
// the video only (the team's call), the Discharge checklist is titled "Discharge Tasks" like the
// Summary view's card, so it reads as one card. It runs before every shot and rect, because a re-render
// of a card brings the hidden items and the old title back.
// The call's shots keep the whole Discharge Tasks card (its ring counts every task, 9/16 at Ready)
let trimTasks = true;
async function trimNotes() {
  const hid = await call(`(trimTasks) => {
    const root = (${aida})();
    if (!root) return 0;
    if (!root.querySelector('style.reel-trim')) root.append(Object.assign(document.createElement('style'), { className: 'reel-trim', textContent: '[data-reel-trim] { display: none !important; }' }));
    let hid = 0;
    const TRIM = [[/md notes/i, '.list-items', 3], ...(trimTasks ? [[/^\\s*discharge (checklist|tasks)\\s*$/i, '.tasks', 6]] : [])];
    for (const card of root.querySelectorAll('article.card')) {
      const heading = card.querySelector('h3');
      if (heading && /^\\s*discharge checklist\\s*$/i.test(heading.textContent)) { heading.textContent = 'Discharge Tasks'; hid++; }
      const title = heading?.textContent ?? '';
      for (const [pattern, list, keep] of TRIM) {
        if (!pattern.test(title)) continue;
        for (const item of [...(card.querySelector(list)?.children ?? [])].slice(keep)) {
          if (!item.hasAttribute('data-reel-trim')) { item.setAttribute('data-reel-trim', ''); hid++; }
        }
      }
    }
    return hid;
  }`, trimTasks);
  if (hid) await wait(200);
}
async function shot(name) {
  await trimNotes();
  const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 92 });
  writeFileSync(new URL(`${name}.webp`, OUT), Buffer.from(result.data, 'base64'));
  manifest.shots[name] = `${name}.webp`;
  console.log('shot', name);
}
// Saves one AiDA card on its own (Scene 08's five-card spread), scrolled into view and cut to its edges
async function cardShot(name, pattern) {
  await trimNotes();
  await scrollToCard(cardTitled, pattern);
  await wait(800);
  const r = await call(`(...args) => { const card = (${cardTitled})(...args); const view = (${aida})().querySelector('.card-scroll').getBoundingClientRect(); const box = card.getBoundingClientRect(); return { x: box.x, y: box.y, w: box.width, h: Math.min(box.height, view.bottom - box.y) }; }`, pattern);
  const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 92, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
  writeFileSync(new URL(`card-${name}.webp`, OUT), Buffer.from(result.data, 'base64'));
  manifest.cards[name] = { file: `card-${name}.webp`, w: Math.round(r.w), h: Math.round(r.h) };
  console.log('card', name);
}
// Records the page rect of an element found by `find` (run in the page) under `name`
async function rect(name, find, ...args) {
  await trimNotes();
  const box = await call(`(...args) => { const node = (${find})(...args); if (!node) return null; const r = node.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }`, ...args);
  if (!box) throw new Error(`No element for ${name}`);
  manifest.rects[name] = box;
}
// The cards in stack view as [title, page rect], top to bottom, for the rows Scene 09 moves
const stackRows = () => call(inAida(`(root) => [...root.querySelectorAll('article.card')].map((card) => { const r = card.getBoundingClientRect(); return [card.querySelector('h3')?.textContent.trim() ?? '', { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }]; }).filter(([, r]) => r.h > 0 && r.y < 1080)`));
async function click(find, ...args) {
  await call(`(...args) => { const node = (${find})(...args); if (!node) throw new Error('Nothing to click'); node.click(); }`, ...args);
}

// ---------- Finding things in the EHR and in AiDA ----------

const aida = `() => { const slot = document.querySelector('.aida-panel-slot'); return slot?.shadowRoot ?? [...(slot?.querySelectorAll('*') ?? [])].find((node) => node.shadowRoot)?.shadowRoot; }`;
const inAida = (body) => `(...args) => { const root = (${aida})(); return (${body})(root, ...args); }`;
const centerTab = `(label) => [...document.querySelectorAll('.patient-content .activity-tabs .tab, .patient-content [role="tab"]')].find((node) => node.textContent.trim() === label)`;
const launcher = `() => [...document.querySelectorAll('.aida-launcher *')].find((node) => node.shadowRoot)?.shadowRoot.querySelector('button')`;
const resetButton = `() => [...document.querySelectorAll('.global-toolbar button')].find((node) => node.textContent.trim() === 'Reset')`;
const checklistCard = inAida(`(root) => root.querySelector('article.checklist-card')`);
const barControl = inAida(`(root, label) => root.querySelector('button.bar-control[aria-label="' + label + '"]')`);
function setStage(index) {
  return call((i) => {
    const select = document.querySelector('.stage-menu select');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, String(i));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, index);
}
const card = inAida(`(root, i) => root.querySelectorAll('article.card')[i]`);
const cardTitled = inAida(`(root, pattern) => [...root.querySelectorAll('article.card')].find((node) => new RegExp(pattern, 'i').test(node.querySelector('h3')?.textContent ?? ''))`);
const subTab = `(label) => [...document.querySelectorAll('.patient-content *')].find((node) => node.children.length === 0 && node.textContent.trim() === label && node.closest('button, [role="tab"], a, li'))?.closest('button, [role="tab"], a, li')`;
const settled = `() => { const root = (${aida})(); return !!root?.querySelector('article.card') && !root.querySelector('.is-regenerating, .card-scroll.is-loading'); }`;
const scrollToCard = (find, ...args) => call(`(...args) => { const target = (${find})(...args); const scroller = (${aida})().querySelector('.card-scroll'); scroller.style.scrollBehavior = 'auto'; scroller.scrollTop += target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16; }`, ...args);
const scrollCards = (top) => call(`(top) => { const root = (${aida})(); const scroller = root.querySelector('.card-scroll'); scroller.style.scrollBehavior = 'auto'; scroller.scrollTop = top; }`, top);

// ---------- The capture ----------

await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 3, mobile: false });
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: APP });
await until(() => [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes('Brooks')), 'the patient list');
await click(resetButton);
await wait(1500);
await call(() => [...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes('Brooks')).click());
await until(() => !!document.querySelector('.stage-menu select:not([disabled])'), 'the chart');
// The Demo, Reset and Stage controls are demo tooling, not part of the EHR, so they stay out of shot
await call(() => {
  const style = document.createElement('style');
  style.textContent = '.global-toolbar .demo-toggle, .global-toolbar .stage-menu, .tab-stage { display: none !important; }';
  document.head.append(style);
  [...document.querySelectorAll('.global-toolbar button')].find((node) => node.textContent.trim() === 'Reset').style.display = 'none';
});
// `node reel/capture.mjs call` captures only Scene 11's shots and merges them into shots.json
if (process.argv[2] === 'call') {
  Object.assign(manifest, JSON.parse(readFileSync(new URL('shots.json', OUT), 'utf8')));
  await callShots();
  await finish();
}

// Anne at Early discharge planning: the day before she goes home
await setStage(2);
await wait(2500);

// 1. Scenes 01–03: the EHR tabs a nurse clicks through, before AiDA is open
const TABS = ['Summary', 'Orders', 'Notes', 'Results', 'Chart Review', 'Intake/Output', 'Navigators', 'Flowsheets'];
for (const label of TABS) await rect(`tab:${label}`, centerTab, label);
for (const label of [...TABS.slice(1), 'Summary']) {
  await click(centerTab, label);
  await wait(900);
  // Summary is shown on its Overview report, which has more to see than the Index of links
  if (label === 'Summary') {
    await click(subTab, 'Overview');
    await wait(900);
  }
  await shot(`hunt-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`);
}
await rect('launcher', launcher);

// 2. Scenes 04–06: AiDA opens and works out the care stage, then the cards arrive
// The first compose is held back for a moment, so the loading state can be captured
await send('Fetch.enable', { patterns: [{ urlPattern: '*/compose*' }] });
await click(launcher);
await until(`() => !!(${aida})()?.querySelector('.care-stage.identifying')`, 'the loading state', 10000);
await wait(1500);
await shot('loading');
await rect('stage-chip', inAida(`(root) => root.querySelector('.care-stage')`));
await send('Fetch.disable');
for (const requestId of held.splice(0)) await send('Fetch.continueRequest', { requestId });
await until(settled, 'the first cards');
await wait(2500);
await shot('open');
await rect('aida-header', inAida(`(root) => root.querySelector('header.patient-header')`));
await rect('stage-dots', inAida(`(root) => root.querySelector('.stage-dots')`));
await rect('tab-label', inAida(`(root) => root.querySelector('.card-scroll > :first-child')`));
for (const i of [0, 1]) await rect(`card-${i}`, card, i);
await rect('aida-mark', () => [...document.querySelectorAll('.compare-tabs [role="tab"], .compare-tabs button')].find((node) => node.textContent.trim() === 'AiDA')?.querySelector('img, svg'));
for (const label of ['Summary', 'Navigators']) await rect(`open-tab:${label}`, centerTab, label);
await cardShot('vitals', 'vital');
await cardShot('tasks', 'discharge tasks');
await cardShot('notes', 'md notes');
await scrollCards(0);
await wait(600);

// 3. Scenes 07–08: Stack, then open the discharge card
const discharge = 'discharge|tasks|checklist';
await click(barControl, 'Stack');
await wait(1200);
await shot('stacked');
manifest.stacks = { summary: await stackRows() };
await rect('stacked-discharge', cardTitled, discharge);
await click(`(...args) => (${cardTitled})(...args).querySelector('h3')`, discharge);
await wait(1000);
await shot('stack-open');
await rect('discharge-card', cardTitled, discharge);
await click(barControl, 'Unstack');
await wait(1200);

// 4. Scene 09: switching to Navigators › Discharge changes what AiDA shows
await click(centerTab, 'Navigators');
await wait(900);
await shot('nav-0');
await rect('subtab:Discharge', subTab, 'Discharge');
await click(subTab, 'Discharge');
await wait(400);
await until(settled, 'the Discharge cards');
await wait(2000);
await scrollCards(0);
await wait(400);
await shot('nav');
await cardShot('plan', 'discharge plan');
// The same stack view on the Discharge page, so Scene 09 can show the set of cards changing
await scrollCards(0);
await click(barControl, 'Stack');
await wait(1200);
await shot('nav-stacked');
manifest.stacks.discharge = await stackRows();
await click(barControl, 'Unstack');
await wait(1200);

// 5. Scene 10: a source link opens the record it came from
const link = inAida(`(root) => { const links = [...root.querySelectorAll('button.source-link')]; return links.find((node) => /Notes/.test(node.textContent)) ?? links.find((node) => !/Navigators › Discharge/.test(node.textContent)) ?? links[0]; }`);
await scrollToCard(`(...args) => (${link})(...args).closest('article')`);
await wait(600);
await shot('source-0');
await rect('source-link', link);
await click(link);
await wait(1600);
await shot('source');
await rect('source-record', `() => document.querySelector('.note-document .note-header') ?? document.querySelector('.note-selected') ?? document.querySelector('.patient-content h2, .patient-content h1')`);

// 6. Scene 08's Milestones card: on Summary, the chart moves to Ready
await click(centerTab, 'Summary');
await wait(400);
await until(settled, 'the Summary cards');
await wait(1500);
await setStage(3);
await until(`() => /New care stage/.test((${aida})()?.querySelector('.notice-wrapper')?.textContent ?? '')`, 'the stage notice');
await wait(700);
await click(inAida(`(root) => [...root.querySelectorAll('.notice-wrapper button')].find((node) => node.textContent.trim() === 'Regenerate')`));
await wait(600);
await until(settled, 'the Ready cards', 30000);
// By the time of the call the nurse has read the updates: following each Updates Summary link reads
// it, and the summary card goes once none is left. With nothing new, it isn't above the pinned card.
const readUpdates = async () => {
  for (let i = 0; i < 12; i++) {
    const found = await call(`() => { const button = (${aida})().querySelector('button[data-action="jump-card"]'); if (!button) return false; button.click(); return true; }`);
    if (!found) break;
    await wait(900);
  }
};
await readUpdates();
await cardShot('milestones', 'milestone');

await callShots();
await finish();

// 7. Scene 11: the phone call, at Ready (the day she goes home). On Navigators › Discharge the nurse
// scrolls AiDA a little way down the Discharge plan card to its Transport row, the ride home.
async function callShots() {
  trimTasks = false;
  await setStage(3);
  await wait(2500);
  if (!(await call(`() => !!(${aida})()`))) {
    await until(`() => !!(${launcher})()`, 'the AiDA launcher');
    await click(launcher);
    await until(settled, 'the cards', 30000);
  }
  await click(centerTab, 'Navigators');
  await wait(900);
  await click(subTab, 'Discharge');
  await wait(400);
  await until(settled, 'the Ready Discharge cards', 30000);
  await wait(2000);
  await scrollCards(0);
  await wait(600);
  await shot('call-0');
  const transport = inAida(`(root) => [...root.querySelectorAll('.info-row')].find((node) => /transport/i.test(node.querySelector('.label')?.textContent ?? ''))`);
  await rect('call-transport-0', transport);
  // A scroll down past Discharge Tasks: the Transport row comes up to the middle of the sidebar
  // (with a shot halfway, as the scroll is longer than the list's height, so the reel has every line)
  const scrollTop = () => call(`() => (${aida})().querySelector('.card-scroll').scrollTop`);
  const target = Math.max(0, manifest.rects['call-transport-0'].y - 560);
  await scrollCards(Math.round(target / 2));
  await wait(600);
  manifest.callHalf = await scrollTop();
  await shot('call-half');
  await scrollCards(target);
  await wait(600);
  manifest.callScroll = await scrollTop();
  await shot('call-1');
  await rect('call-transport', transport);
  // Asked to keep an eye on it, the nurse pins the Discharge plan card: its menu, then Pin, and it
  // moves to the top
  const plan = 'discharge plan';
  await rect('call-plan', cardTitled, plan);
  const trigger = `(...args) => (${cardTitled})(...args).querySelector('button[aria-label^="Actions for"]')`;
  await rect('call-menu', trigger, plan);
  const menu = manifest.rects['call-menu'];
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: menu.x + menu.w / 2, y: menu.y + menu.h / 2 });
  await wait(300);
  await click(trigger, plan);
  await wait(700);
  await shot('call-menu');
  await rect('call-actions', inAida(`(root) => root.querySelector('.radial-actions')`));
  const pin = inAida(`(root) => root.querySelector('.radial-actions button.pin')`);
  await rect('call-pin', pin);
  await click(pin);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 600, y: 600 });
  await wait(1200);
  await scrollCards(0);
  await wait(600);
  await shot('call-pinned');
  await rect('pinned-card', cardTitled, plan);
  const unpin = `(...args) => (${cardTitled})(...args).querySelector('button[aria-label^="Unpin"]')`;
  await rect('pinned-badge', unpin, plan);
  await click(unpin, plan);
  await wait(1200);
  trimTasks = true;
}

// Put the demo back as it was
async function finish() {
  await call(`() => { const button = (${resetButton})(); button.style.display = ''; button.click(); }`);
  await wait(1500);
  writeFileSync(new URL('shots.json', OUT), JSON.stringify(manifest, null, 2));
  console.log(pageErrors.length ? `Page errors: ${pageErrors.join('; ')}` : 'No page errors');
  socket.close();
  chrome.kill();
  process.exit(0);
}
