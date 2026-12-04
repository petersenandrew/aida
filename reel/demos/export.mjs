// Renders each demo clip to its own GIF or MP4 (without the black between them), frame by frame, at
// exactly 1084×1344. Start the page's server first (npm run dev:demos, or any `vite` from the repo
// root), then:
//
//   node reel/demos/export.mjs                  all four clips as GIFs, into reel/demos/out/
//   node reel/demos/export.mjs --mp4            all four as H.264 MP4s (30 fps, CRF 23)
//   node reel/demos/export.mjs --size 684x848   scaled down (the slide's frame on a 1080p screen)
//   node reel/demos/export.mjs adaptive genui   just these
//   node reel/demos/export.mjs adaptive --at 0,2.5,6   stills at these times (PNG), to check frames
//
// A headless Chrome seeks the clip's timeline to each frame and screenshots it. Python's Pillow (pip
// install pillow) writes the GIF; ffmpeg writes the MP4 (on the PATH, or set FFMPEG to its path). Set
// DEMO_URL if the server isn't on localhost:5173, FPS for another frame rate (default 20 for GIFs, 30
// for MP4s), CRF for another MP4 quality (default 23, higher is smaller), OUT_DIR for another output
// folder, and CHROME if Chrome isn't at its default Windows path.

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_BASE = process.env.DEMO_URL ?? 'http://localhost:5173/reel/demos/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = process.env.OUT_DIR ?? fileURLToPath(new URL('./out/', import.meta.url));
const [W, H] = [1084, 1344];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const args = process.argv.slice(2);
const MP4 = args.includes('--mp4');
if (MP4) args.splice(args.indexOf('--mp4'), 1);
const FPS = Number(process.env.FPS ?? (MP4 ? 30 : 20));
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
if (MP4 && spawnSync(FFMPEG, ['-version']).status !== 0) throw new Error(`ffmpeg not found (${FFMPEG}): install it, or set FFMPEG to its path`);
// --size 684x848 scales the frames down (1084×1344 in a 3044-wide slide is 684×848 on a 1080p screen)
const sizeIndex = args.indexOf('--size');
const [outW, outH] = sizeIndex >= 0 ? args.splice(sizeIndex, 2)[1].split('x').map(Number) : [W, H];
const atIndex = args.indexOf('--at');
const stills = atIndex >= 0 ? args.splice(atIndex, 2)[1].split(',').map(Number) : null;
const demos = args.length ? args : ['adaptive', 'genui', 'transparency', 'control'];
mkdirSync(OUT, { recursive: true });

// A minimal DevTools protocol client (as in ../capture.mjs)
const port = 9351;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), 'aida-demo-export')}`, `--window-size=${W},${H}`, '--hide-scrollbars', 'about:blank']);
let targets;
for (let i = 0; i < 60 && !targets; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await wait(250); }
}
const socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve));
let nextId = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
  if (message.method === 'Runtime.exceptionThrown') console.error(message.params.exceptionDetails.exception?.description);
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++nextId;
  pending.set(id, resolve);
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
// Draws time t and waits until it is on screen
const drawn = (t) => evaluate(`(window.__demo.seek(${t}), new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))`);
const screenshot = async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64');

await send('Page.navigate', { url: `${URL_BASE}?export` });
for (let i = 0; i < 120 && !(await evaluate('!!window.__demo')); i++) await wait(250);
const clips = await evaluate('window.__demo?.clips');
if (!clips) throw new Error(`The page didn't load (is the server running at ${URL_BASE}?)`);
for (const demo of demos) {
  const clip = clips.find(({ name }) => name === demo);
  if (!clip) throw new Error(`No clip called ${demo} (${clips.map(({ name }) => name).join(', ')})`);
  const { start, duration } = clip;
  // Every capture the clip crops from is a CSS background, decoded the first time it shows, so the
  // whole clip is drawn once before anything is saved
  for (let t = 0; t <= duration; t += 0.5) await drawn(start + t);
  await wait(1500);
  if (stills) {
    for (const t of stills) {
      await drawn(start + t);
      writeFileSync(join(OUT, `${demo}-${t}s.png`), await screenshot());
    }
    console.log(`${demo}: ${stills.length} stills in ${OUT}`);
    continue;
  }
  const frames = join(tmpdir(), `aida-demo-${demo}`);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames);
  const count = Math.round(duration * FPS);
  for (let i = 0; i <= count; i++) {
    await drawn(start + i / FPS);
    writeFileSync(join(frames, `${String(i).padStart(4, '0')}.png`), await screenshot());
  }
  if (MP4) {
    // H.264, constant quality (CRF 23, so the bitrate varies with the motion), in the pixel format
    // every player reads, with its index up front so it starts playing before it has all loaded
    const mp4 = join(OUT, `aida-${demo}.mp4`);
    const ffmpeg = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(frames, '%04d.png'), '-vf', `scale=${outW}:${outH}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF ?? '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
    if (ffmpeg.status !== 0) throw new Error('Writing the MP4 failed');
    rmSync(frames, { recursive: true, force: true });
    console.log(`${demo}: ${count + 1} frames → ${mp4}`);
    continue;
  }
  const gif = join(OUT, `aida-${demo}.gif`);
  const python = spawnSync('python', ['-c', `
import sys, glob
from PIL import Image
files = sorted(glob.glob(sys.argv[1] + '/*.png'))
# each frame gets its own 256 colors; dithering keeps the soft glows and shadows from banding
frames = [Image.open(f).convert('RGB').resize((${outW}, ${outH}), Image.LANCZOS).quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG) for f in files]
frames[0].save(sys.argv[2], save_all=True, append_images=frames[1:], duration=1000 / ${FPS}, loop=0, optimize=False, disposal=1)
`, frames, gif], { stdio: 'inherit' });
  if (python.status !== 0) throw new Error('Writing the GIF failed (is Pillow installed? pip install pillow)');
  rmSync(frames, { recursive: true, force: true });
  console.log(`${demo}: ${count + 1} frames → ${gif}`);
}
socket.close();
chrome.kill();
process.exit(0);
