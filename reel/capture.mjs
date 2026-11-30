// Captures the reel's product shots from the running app, so every frame of UI in the reel is the
// real EHR and the real AiDA component. Start the app first (npm run dev, with the stub models), then:
//
//   node reel/capture.mjs
//
// It drives a headless Chrome through Anne Brooks's chart: the EHR tabs, opening AiDA, the stage
// change and Regenerate, ticking tasks, a source link, Add Card and Freeze. Each state is saved as a
// 2x WebP in reel/shots/, and shots.json records where the clicked elements are (in 1920×1080 page
// pixels), so the reel's cursor lands on them. It resets the demo before and after, so the database
// ends as it started. Set CHROME to use another Chrome or Edge binary.

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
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
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
  if (message.method === 'Runtime.exceptionThrown') pageErrors.push(message.params.exceptionDetails.exception?.description);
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

const manifest = { size: [1920, 1080], shots: {}, rects: {} };
async function shot(name) {
  const { result } = await send('Page.captureScreenshot', { format: 'webp', quality: 92 });
  writeFileSync(new URL(`${name}.webp`, OUT), Buffer.from(result.data, 'base64'));
  manifest.shots[name] = `${name}.webp`;
  console.log('shot', name);
}
// Records the page rect of an element found by `find` (run in the page) under `name`
async function rect(name, find, ...args) {
  const box = await call(`(...args) => { const node = (${find})(...args); if (!node) return null; const r = node.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }`, ...args);
  if (!box) throw new Error(`No element for ${name}`);
  manifest.rects[name] = box;
}
async function click(find, ...args) {
  await call(`(...args) => { const node = (${find})(...args); if (!node) throw new Error('Nothing to click'); node.click(); }`, ...args);
}

// ---------- Finding things in the EHR and in AiDA ----------

const aida = `() => { const slot = document.querySelector('.aida-panel-slot'); return slot?.shadowRoot ?? [...(slot?.querySelectorAll('*') ?? [])].find((node) => node.shadowRoot)?.shadowRoot; }`;
const inAida = (body) => `(...args) => { const root = (${aida})(); return (${body})(root, ...args); }`;
const centerTab = `(label) => [...document.querySelectorAll('.patient-content .activity-tabs .tab, .patient-content [role="tab"]')].find((node) => node.textContent.trim() === label)`;
const launcher = `() => [...document.querySelectorAll('.aida-launcher *')].find((node) => node.shadowRoot)?.shadowRoot.querySelector('button')`;
const resetButton = `() => [...document.querySelectorAll('.global-toolbar button')].find((node) => node.textContent.trim() === 'Reset')`;
const task = inAida(`(root, text) => [...root.querySelectorAll('button.task')].find((node) => node.textContent.includes(text))`);
const checklistCard = inAida(`(root) => root.querySelector('article.checklist-card')`);
const sourceLink = inAida(`(root, text) => [...root.querySelectorAll('article.checklist-card button.source-link')].find((node) => node.textContent.includes(text))`);
const barControl = inAida(`(root, label) => root.querySelector('button.bar-control[aria-label="' + label + '"]')`);
function setStage(index) {
  return call((i) => {
    const select = document.querySelector('.stage-menu select');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, String(i));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, index);
}
const scrollCards = (top) => call(`(top) => { const root = (${aida})(); const scroller = root.querySelector('.card-scroll'); scroller.style.scrollBehavior = 'auto'; scroller.scrollTop = top; }`, top);

// ---------- The capture ----------

await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 2, mobile: false });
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
// Anne at Early discharge planning: the day before she goes home
await setStage(2);
await wait(2500);

// 1. The hunt: the EHR tabs a nurse clicks through
const TABS = ['Summary', 'Orders', 'Notes', 'Results', 'Chart Review', 'Intake/Output', 'Navigators'];
for (const label of TABS) await rect(`tab:${label}`, centerTab, label);
for (const label of [...TABS.slice(1), 'Summary']) {
  await click(centerTab, label);
  await wait(900);
  await shot(`hunt-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`);
}
await rect('launcher', launcher);

// 2. AiDA opens on Anne's chart
await click(launcher);
await until(`() => !!(${aida})()?.querySelector('article.card')`, 'the first cards');
await wait(2500);
await shot('open');

// 3. The chart changes: the discharge order is signed, and AiDA notices
await setStage(3);
await until(`() => /New care stage/.test((${aida})()?.querySelector('.notice-wrapper')?.textContent ?? '')`, 'the stage notice');
await wait(700);
await shot('notice');
await rect('regenerate', inAida(`(root) => [...root.querySelectorAll('.notice-wrapper button')].find((node) => node.textContent.trim() === 'Regenerate')`));
await click(inAida(`(root) => [...root.querySelectorAll('.notice-wrapper button')].find((node) => node.textContent.trim() === 'Regenerate')`));
await wait(250);
await shot('regen-1');
// Updated marks fade after a few seconds on screen, so this is taken as soon as they appear
await until(`() => !!(${aida})()?.querySelector('.is-updated, .field-updated')`, 'the updated marks');
await wait(1200);
await shot('updated');

// 4. What's left: ticking tasks writes to the EHR checklist
await wait(4000);
await call(`() => { const card = (${checklistCard})(); const scroller = (${aida})().querySelector('.card-scroll'); scroller.style.scrollBehavior = 'auto'; scroller.scrollTop += card.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16; }`);
await wait(800);
await shot('tasks-0');
const TICKS = ['After-visit summary', 'Belongings'];
for (const [i, text] of TICKS.entries()) {
  await rect(`task-${i}`, task, text);
  await click(task, text);
  await wait(1400);
  await shot(`tasks-${i + 1}`);
}

// 5. One click to the source
await rect('source', sourceLink, 'Navigators');
await click(sourceLink, 'Navigators');
await wait(1600);
await shot('source');

// 6. Add Card, then Freeze
await scrollCards(0);
await wait(600);
await rect('add-card', barControl, 'Add Card');
await click(barControl, 'Add Card');
await wait(900);
await shot('add-open');
const choice = inAida(`(root, text) => [...root.querySelectorAll('.add-choice')].find((node) => node.textContent.includes(text))`);
await rect('add-choice', choice, 'Follow-up appointments');
await click(choice, 'Follow-up appointments');
await wait(500);
await shot('add-picked');
await rect('add-submit', inAida(`(root) => root.querySelector('.add-submit')`));
await click(inAida(`(root) => root.querySelector('.add-submit')`));
await wait(300);
await shot('add-writing');
await until(`() => [...(${aida})().querySelectorAll('article.card h3')].some((node) => /follow-up/i.test(node.textContent))`, 'the added card', 30000);
await wait(1500);
await call(`() => { const root = (${aida})(); const card = [...root.querySelectorAll('article.card')].find((node) => /follow-up/i.test(node.querySelector('h3')?.textContent ?? '')); const scroller = root.querySelector('.card-scroll'); scroller.style.scrollBehavior = 'auto'; scroller.scrollTop += card.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16; }`);
await wait(900);
await shot('add-done');
await rect('freeze', barControl, 'Freeze');
const freeze = manifest.rects.freeze;
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: freeze.x + freeze.w / 2, y: freeze.y + freeze.h / 2 });
await wait(700);
await shot('freeze-hover');
await click(barControl, 'Freeze');
await wait(900);
await shot('freeze');

// Put the demo back as it was
await call(`() => { const button = (${resetButton})(); button.style.display = ''; button.click(); }`);
await wait(1500);
writeFileSync(new URL('shots.json', OUT), JSON.stringify(manifest, null, 2));

console.log(pageErrors.length ? `Page errors: ${pageErrors.join('; ')}` : 'No page errors');
socket.close();
chrome.kill();
process.exit(0);
