# AiDA sizzle reel

An 87-second product video in 13 scenes, built to the designer's text-led spec
(`docs/AiDA Sizzle Reel Text-Led Revision (Build Spec).pdf`). On-screen text carries every key
message, so the reel makes sense on mute; the voiceover only adds personality. Every frame of UI is a
capture of the running EHR and the real AiDA component (`shots/`), not a redrawing, and every patient
detail is the demo's fictional data.

## The story

| Scene | Time | On screen | Voiceover |
| --- | --- | --- | --- |
| 01 Desktop opening | 0–6 s | A desktop; the nurse opens the EHR from the taskbar. *Where nurses spend hours every shift.* | Nurse |
| 02 Information overload | 6–15 s | Tab after tab, pieces of the chart pile up. *Discharge: 15+ tasks.* · *Scattered across every tab.* | Nurse |
| 03 What if? | 15–24 s | Over the blurred EHR, "What if" stays and three questions swap in | — |
| 04 Meet AiDA | 24–31 s | The launcher pops, the nurse clicks it, the sidebar slides in. *Meet AiDA.* *An adaptive AI sidebar, inside your EHR.* | Nurse, AiDA |
| 05 Care stage | 31–35 s | AiDA thinks; the header with the care stage lifts and its stage lights up. *Understands the care stage.* | — |
| 06 Gathering info | 35–40 s | Views from different tabs (Orders, Notes, Results, Summary) float up, tagged and glowing in their category colors, and their facts travel into AiDA's cards. *Gathers what's relevant.* | — |
| 07 Sidebar hero | 40–45 s | The sidebar steps forward; Stack, then a card opens. *All in one place.* | — |
| 08 Generative UI | 45–53 s | The discharge card flips to show how AiDA chose it: Information (the records it read) → Content analysis (they are tasks) → Component selection (Checklist picked from AiDA's templates). *Shapes how it's shown, not just what.* | AiDA |
| 09 Contextual adaptation | 53–58 s | Navigators › Discharge: AiDA's tab label changes and its cards reorganize. *Adapts as you switch tasks.* | — |
| 10 Source linking | 58–64 s | A source link opens the note; magnifiers on the link and the record. *Every card links to its source.* | AiDA |
| 11 Phone call | 64–77 s | The call plays out as a transcript beside the sidebar (Jamie, the case manager, and the nurse). The open tasks card is right at the top of AiDA; asked to keep an eye on it, the nurse pins it. *Pin what matters.* | Nurse |
| 12 Thanks, AiDA | 77–80 s | The AiDA mark bounces. Caption *Thanks, AiDA!* | Nurse |
| 13 Logo reveal | 80–87 s | The designer's end logo animation (`docs/logo animation`): the purple A wipes in, the i pops, one sweep reveals the D and turns the i purple, a highlight crosses the A, then the wordmark and the tagline in two beats, held about 2 s. | AiDA, Nurse |

Scenes 05–07 share one headline position and animation. Every headline holds at least 1.5 s, or 0.3 s
a word; `headline()` warns in the console if one doesn't.

### Open items

- **"15+ tasks"** (Scene 02) still needs its research source. The demo chart's own Discharge Checklist
  shows 16 tasks not completed.
- **Scene 11's patient details** need checking against the final prototype. In the demo chart at
  Ready, the after-visit summary teach-back is still open, which is the "patient education" in the call.

Both are marked `TODO(spec):` in `reel.js`, as is Scene 11's transcript, which shows the caller's
lines too (the spec left the caller uncaptioned; the team found the call hard to follow). The caller's
lines are a draft. Scene 13 follows the designer's later logo prompt, which makes it 7 s instead of 6
and has the tagline spoken, so the reel is 87 s.

## Voiceover

About 40 words, in short lines at key moments, plus the tagline at the end. It never reads the on-screen text. The reel plays and
reads fine without it: drop recordings into `vo/` under these names and they play at their times. The
lines live in `VOICEOVER` in `reel.js`.

| Starts at | File | Voice | Line |
| --- | --- | --- | --- |
| 0:00.8 | `vo_s01_nurse.wav` | Nurse | Hi, I'm a nurse. This is where I live most of my day. |
| 0:09.6 | `vo_s02_nurse.wav` | Nurse | One patient. So many tabs. |
| 0:24.8 | `vo_s04_nurse.wav` | Nurse | Oh, what's this? |
| 0:26.4 | `vo_s04_aida.wav` | AiDA | Let's bring everything a little closer. |
| 0:48.0 | `vo_s08_aida.wav` | AiDA | The right info, in the right format. |
| 0:58.6 | `vo_s10_aida.wav` | AiDA | Curious? Just click. |
| 1:06.0 | `vo_s11_nurse_1.wav` | Nurse | Hello? |
| 1:08.7 | `vo_s11_nurse_2.wav` | Nurse | An update on discharge readiness? |
| 1:10.7 | `vo_s11_nurse_3.wav` | Nurse | Yep, I've got it right here. |
| 1:12.6 | `vo_s11_nurse_4.wav` | Nurse | Orders are reviewed. Patient education is still pending. |
| 1:16.3 | `vo_s11_nurse_5.wav` | Nurse | Okay, got it! |
| 1:17.7 | `vo_s12_nurse.wav` | Nurse | Thanks, AiDA! |
| 1:23.9 | `vo_s13_aida.wav` | AiDA | Adaptive by design, |
| 1:24.6 | `vo_s13_nurse.wav` | Nurse | nurse-led by choice. |

Nurse: a warm, natural male voice. AiDA: a friendly, confident female voice. The caller in Scene 11
is synthesized, muffled, and transcribed on screen. Press **C** while playing to see the lines before
Scene 11 as captions at their times (Scene 11 has its transcript, Scene 12 a burned-in caption).

## Sound

All synthesized with Web Audio in `sfx`: hospital ambience through Act 1 (room tone, far-off talk,
monitor beeps, an overhead page), music from AiDA's reveal (`music()`), a light tick on every
headline, the phone ring and muffled caller with no music, a ding at Scene 12, a shimmer on the logo,
and silence at the end.

## Play it

```
npm run dev:reel
```

This opens `http://localhost:5173/reel/` (or the next free port, if the EHR is already running). The
reel needs only the files in this folder and the component's fonts and mark, not the app.

| Key | Does |
| --- | --- |
| Space | Play or pause (also starts the sound) |
| ← / → | Previous or next scene |
| C | Show or hide the voiceover captions |
| R | Back to the start |
| `?t=34` in the URL | Open at 34 seconds (add `&captions` to start with captions on) |

## Record it

1. Make the browser full screen (F11) at 1920×1080.
2. Start the screen recorder with system audio on. Leave captions off.
3. Press Space. The controls hint and the mouse pointer hide while it plays.
4. Stop at 87 s, after the end card.

## Update the product shots

When the EHR or the AiDA component changes, capture the shots again so the reel matches:

```
npm run dev            # the app, with the stub models (the default in .env.example)
node reel/capture.mjs  # in a second terminal
```

`capture.mjs` drives a headless Chrome through Anne's chart: the EHR tabs, AiDA opening (it holds the
first compose request back a moment to catch the loading state), Stack, switching to Navigators ›
Discharge, a source link, the stage moving to Ready (with its updates read), and Pin on the open tasks card. It saves each
state as a 2x WebP in `shots/`, and records in `shots/shots.json` where the elements the reel points
at are, so the cursor, crops and magnifiers land on them. It hides the demo-only toolbar controls and
resets the demo before and after, so the database ends as it started. Set `CHROME` if Chrome isn't at
its default Windows path.

## Edit it

All timing lives in `reel.js`, scene by scene. `headline(t, out, html, { at, sub })` is the one
on-screen text component (put the key phrase in `<b>`), `CALL` holds Scene 11's transcript, `show(t, shot)`
cuts or dissolves to another capture, `crop(shot, rect)` lifts a piece of one, `cam(t, seconds, x, y,
zoom)` moves the camera (`BAND` frames the product under the headline band), `blurOver()` softens the
EHR behind text, and `cursorTo`/`clickAt` drive the cursor. Positions are in the captures' 1920×1080
page pixels. The timeline is fully seekable, so `?t=` lets you check a change without watching from
the start.
