# AiDA sizzle reel

A 90-second product video in 13 scenes, built to the designer's text-led spec
(`docs/AiDA Sizzle Reel Text-Led Revision (Build Spec).pdf`). On-screen text carries every key
message, so the reel makes sense on mute; the voiceover only adds personality. Every frame of UI is a
capture of the running EHR and the real AiDA component (`shots/`), not a redrawing, and every patient
detail is the demo's fictional data.

## The story

| Scene | Time | On screen | Voiceover |
| --- | --- | --- | --- |
| 01 Desktop opening | 0–6 s | A workstation desktop (wallpaper, hospital shortcuts, taskbar and clock, after the designer’s reference); the nurse opens the EHR from the taskbar. *Where nurses spend hours every shift.* | Nurse |
| AiDA, in brief (**hidden for now**) | 5 s, after Scene 01 | The solution up front: on a clean backdrop, *AiDA brings the right information to you.* · *Less searching across tabs. More time for patients.* beside AiDA's sidebar with its cards. Then the story dives in. | — |
| 02 Information overload | 6–15 s | Tab after tab, pieces of the chart pile up. *Discharge: 15+ tasks*, huge in the middle over the pile. · *Scattered across every tab.* | Nurse |
| 03 What if? | 15–24 s | On white with soft glows in the cards' colors that drift the whole time and slowly blend from blue to pink to purple, "What if" stays and three questions swap in | — |
| 04 Meet AiDA | 24–31 s | The launcher pops, the nurse clicks it, the sidebar slides in. *Meet AiDA.* *An adaptive AI sidebar, inside your EHR.* | Nurse, AiDA |
| 05 Care stage | 31–35 s | The camera pushes in on the top of the sidebar: while it reads "Identifying care stage" the four dots scan and the processing glow spins below (it spins whenever the loading view is on screen). Then it turns to Planning and the camera pushes in on the four dots, the active one pulsing. *Understands the care stage.* | AiDA |
| 06 Gathering info | 35–40 s | Tab after tab along the top lights up in a category color and sends dots down into AiDA's cards; items on the page in view (the hip fracture, Hgb, Enoxaparin, the PT) light up, shrink into dots and fly in too. *Gathers what's relevant.* | AiDA |
| 07 Sidebar hero | 40–45 s | The nurse clicks Stack and the cards fold into the stack, then the stacked sidebar steps forward, the nurse clicks Stack again and the cards open out of the stack (as in Scene 09), and the list scrolls down to Vitals. *All in one place.* | AiDA |
| 08 Generative UI | 45–56 s | After the designer's boards (`docs/genui`): *Generative UI* · *Interfaces tailored to the information.* on the left; the opened Vitals card lifts out of the sidebar as it steps back, turns to show Information (Patient Vitals) → Content Analysis (Quantitative information) → Component Selection (Metric Grid), turns back, and four more components open from behind into a V | AiDA |
| 09 Contextual adaptation | 56–62.5 s | The nurse switches from Summary to Navigators › Discharge, and the sidebar does what the app does on a new tab: it folds into its stack view, swaps the cards, and opens flat again on the Discharge cards: MD Notes, Vitals, Labs and Safety Alerts slide out, Discharge Tasks moves to the top, Barriers stays, and Discharge plan, Equipment, Follow-up and Treatment progress slide in. For the video only, the Discharge page's "Discharge checklist" is titled *Discharge Tasks* and shows its first six tasks. *Adapts as you switch tasks.* | AiDA |
| 10 Source linking | 62.5–68.5 s | A source link opens the note; magnifiers on the link and the record. *Every card links to its source.* | AiDA |
| 11 Phone call | 68.5–87.8 s | A small call indicator over the blurred EHR shows the call (Jamie Ortiz, case management: incoming, then on call with a timer); the lines themselves are left to the voiceover. The Discharge Tasks card is second in AiDA, under MD Notes; as Jamie asks, the nurse scrolls down to it. Of its six open tasks, three get circled as the nurse says there are three main things left, and saying they'll keep an eye on it, pins the card and it pops to the top. *Find what you need in seconds.*, then *Pin what matters.* | Nurse |
| 12 Thanks, AiDA | 87.8–90.8 s | The AiDA mark bounces. | Nurse, AiDA |
| 13 Logo reveal | 90.8–98.8 s | The designer's end logo animation (`docs/logo animation`): the purple A wipes in, the i pops, one sweep reveals the D and turns the i purple, a highlight crosses the A, then the wordmark and the tagline in two beats, held about 2 s. | AiDA, Nurse |

The AiDA beat is written on its own stretch of the timeline (−5 to 0 s in `reel.js`) and playback
splices it in after Scene 01, so every scene keeps the time listed here, and `?t=` uses these times.
It is hidden for now: `SHOW_BEAT` in `reel.js` is `false`, so Scene 01 runs straight into Scene 02 and
the recording runs 98.8 s. Set it to `true` to bring the beat back (the recording then runs 103.8 s).

Scenes 05–07 share one headline position and animation. Every headline holds at least 1.5 s, or 0.3 s
a word; `headline()` warns in the console if one doesn't.

### Open items

- **"15+ tasks"** (Scene 02) still needs its research source. The demo chart's own Discharge Checklist
  shows 16 tasks not completed.
- **Scene 11's patient details** need checking against the final prototype. In the demo chart at
  Ready, the after-visit summary teach-back is still open, which is the "patient education" in the call.

Both are marked `TODO(spec):` in `reel.js`. The caller's lines (in the voiceover captions) are a draft. Two scenes follow the designer's later direction and run longer than the spec's timing: Scene 08
(11 s instead of 8, titled "Generative UI") and Scene 13 (7 s instead of 6, with the tagline
spoken), Scene 09 runs 1.5 s longer, and the phone call is paced 3 s slower, so the last scene ends at 94.5 s. The call was then re-timed around the recorded voiceover so no one talks over anyone: it runs 2.7 s longer (`LATE` in `reel.js`), Scenes 12–13 play 2.7 s later, and the tagline's second half follows AiDA's first, so the reel ended at 98.2 s. Scenes 12–13 then moved 0.6 s later again (`LATE` is 3.3), so *Pin what matters.* holds before Scene 12's zoom, and the reel ends at 98.8 s.

## Voiceover

**Off for now:** the voiceover, the caller's murmur, the music bed and the hospital ambience are produced separately, so
`PLAY_VO`, `PLAY_MUSIC` and `PLAY_AMBIENCE` in `reel.js` are `false` and the reel plays only its interface sound effects.

The nurse and AiDA talk over what's happening on screen, scene by scene (after the creative concept's
script, cut to fit), and AiDA speaks as "I". Scene 03's questions stay silent. The lines say what the on-screen
text says in their own words rather than reading it, and the reel still reads fine without them: drop
recordings into `vo/` under these names and they play at their times. The lines live in `VOICEOVER`
in `reel.js`.

| Starts at | File | Voice | Line |
| --- | --- | --- | --- |
| 0:00.8 | `vo_s01_nurse.wav` | Nurse | Hi, I'm a nurse. This is where I live most of my day. |
| 0:06.2 | `vo_s02_nurse_1.wav` | Nurse | Take discharge, for example. |
| 0:08.0 | `vo_s02_nurse_2.wav` | Nurse | Orders, flowsheets, results, notes… |
| 0:11.6 | `vo_s02_nurse.wav` | Nurse | One patient. So many tabs. |
| 0:24.8 | `vo_s04_nurse.wav` | Nurse | Oh, what's this? |
| 0:26.0 | `vo_s04_aida_1.wav` | AiDA | Hi, I'm AiDA. I adapt to how you work, right inside your EHR. |
| 0:30.6 | `vo_s04_aida_2.wav` | AiDA | Let me bring everything a little closer. |
| 0:32.3 | `vo_s05_aida.wav` | AiDA | First, I see where your patient is in their care. |
| 0:35.3 | `vo_s06_aida.wav` | AiDA | Then I gather what's relevant from across the chart, |
| 0:40.5 | `vo_s07_aida.wav` | AiDA | and put it all in one place, easy to scan. |
| 0:45.3 | `vo_s08_aida_1.wav` | AiDA | But I don't just bring it together. |
| 0:47.5 | `vo_s08_aida_2.wav` | AiDA | I read what kind of information it is, |
| 0:49.9 | `vo_s08_aida_3.wav` | AiDA | and build the interface that fits it best. |
| 0:52.6 | `vo_s08_aida_4.wav` | AiDA | So every card gets the layout that suits it. |
| 0:56.5 | `vo_s09_aida.wav` | AiDA | As you move through the chart, I adapt to the task at hand. |
| 1:02.7 | `vo_s10_aida_1.wav` | AiDA | Curious where something came from? |
| 1:04.6 | `vo_s10_aida_2.wav` | AiDA | Just click to see the original record, right in your EHR. |
| 1:10.5 | `vo_s11_nurse_1.wav` | Nurse | Hello? |
| 1:13.6 | `vo_s11_nurse_2.wav` | Nurse | An update on discharge readiness? |
| 1:17.4 | `vo_s11_nurse_3.wav` | Nurse | I've got it right here. |
| 1:19.95 | `vo_s11_nurse_4.wav` | Nurse | Looks like three main things left. |
| 1:25.45 | `vo_s11_nurse_5.wav` | Nurse | I'll keep an eye on it. |
| 1:28.5 | `vo_s12_nurse.wav` | Nurse | Thanks, AiDA! |
| 1:29.5 | `vo_s12_aida.wav` | AiDA | Anytime! |
| 1:34.7 | `vo_s13_aida.wav` | AiDA | Adaptive by design, |
| 1:36.35 | `vo_s13_nurse.wav` | Nurse | nurse-led by choice. |

Nurse: a warm, natural male voice. AiDA: a friendly, confident female voice. The caller in Scene 11
is synthesized and muffled (with `PLAY_VO` on). Press **C** while playing to see every line as captions
at their times, the caller's lines in Scene 11 included (`CALL` in `reel.js`).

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
4. Stop at 90 s, after the end card.

## Update the product shots

When the EHR or the AiDA component changes, capture the shots again so the reel matches:

```
npm run dev            # the app, with the stub models (the default in .env.example)
node reel/capture.mjs  # in a second terminal
```

`capture.mjs` drives a headless Chrome through Anne's chart: the EHR tabs, AiDA opening (it holds the
first compose request back a moment to catch the loading state), Stack, Unstack and the scroll down to Vitals in steps, switching to Navigators ›
Discharge, a source link, Pin on the Discharge Tasks card, and each card on its own for Scene 08. It saves each
state as a 3x WebP in `shots/` (sharp up to the deepest zoom, 2.6x in Scene 05), and records in `shots/shots.json` where the elements the reel points
at are, so the cursor, crops and magnifiers land on them. It hides the demo-only toolbar controls and
resets the demo before and after, so the database ends as it started. Set `CHROME` if Chrome isn't at
its default Windows path.

## Edit it

All timing lives in `reel.js`, scene by scene. `headline(t, out, html, { at, sub })` is the one
on-screen text component (put the key phrase in `<b>`), `CALL` holds Scene 11's lines and who says them, `show(t, shot)`
cuts or dissolves to another capture, `crop(shot, rect)` lifts a piece of one, `cam(t, seconds, x, y,
zoom)` moves the camera (`BAND` frames the product under the headline band), `blurOver()` softens the
EHR behind text, and `cursorTo`/`clickAt` drive the cursor. Positions are in the captures' 1920×1080
page pixels. The timeline is fully seekable, so `?t=` lets you check a change without watching from
the start.
