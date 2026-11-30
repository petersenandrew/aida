# AiDA sizzle reel

A 60-second, fully 2D product video in the style of a launch film: a white canvas, simple black line
art for the people, and the product itself as the hero, filmed by a moving camera. It's one static
page (HTML, CSS and plain JS) with no build step and no servers, using AiDA's fonts, colors and mark
from `sidebar/component/assets/`. The sidebar is drawn to match the real aida component on Anne
Brooks's discharge day, and every patient detail is the demo's fictional data.

## The story

Alex, a nurse, has one goal: **get Anne home by 1 PM.** For that, he has to know what's still left to
do. AiDA answers it.

| Time | Beat | On screen |
| --- | --- | --- |
| 0–4 s | The goal | Alex, a clock at 7:00, a sticky note: "Home by 1:00 PM" |
| 4–8 s | His questions | Follow-up booked? Teach-back done? Home health handed off? Belongings checked? |
| 8–14 s | The hunt | Tab after tab in the EHR, the clock jumps ahead, the questions stay open |
| 14–16 s | The turn | Silence. The camera finds the AiDA logo in the toolbar; he clicks it |
| 16–21 s | AiDA opens | It reads the chart and works out the care stage: **Ready** |
| 21–28 s | What's left, first | His four questions fly into AiDA's four open tasks. He ticks two, and they're saved to the EHR |
| 28–33 s | Only what's new | The home health milestone changes in the chart, and only that is marked updated |
| 33–39 s | One click to the source | The card's source link opens the EHR's Discharge checklist, with his ticks already there |
| 39–46 s | He stays in control | Add Card → Pain, then Freeze |
| 46–52 s | Home by one | Alex wheels Anne out at 12:45; the sticky note gets its check |
| 52–60 s | End card | AiDA, the tagline, the team |

On-screen words are kept to the goal, the four questions, five short callouts and the end card. The
visuals carry the story without sound, and the voiceover backs them up.

## Voiceover script

Record it as one take, or line by line, starting each line at its time. Press **C** while playing to
see each line as a caption at the moment it should be spoken. That's the easiest way to rehearse
along with the reel or to line up the recording in an editor.

| Starts at | Line |
| --- | --- |
| 0:00.3 | Alex just took over Anne's care. She goes home at one. |
| 0:04.5 | Before she leaves, he has to know what's still left to do. |
| 0:08.2 | That means digging through orders, notes, meds and flowsheets. Tab by tab. |
| 0:11.8 | And the clock keeps running. |
| 0:14.3 | Or, he opens AiDA. |
| 0:16.6 | AiDA reads Anne's whole chart, and knows she's ready to go home. |
| 0:21.6 | What's left comes first. |
| 0:23.8 | Ticking a task saves it straight to the chart. |
| 0:28.4 | When the chart changes, AiDA flags exactly what is new. |
| 0:33.4 | Every card links to its source, so Alex can check it in one click. |
| 0:39.4 | And he stays in control: add what he needs, freeze what he is using. |
| 0:46.8 | Every box ticked. Anne's home by one. |
| 0:52.6 | AiDA. What you need, right now, from across the EHR. |

The lines live in `VOICEOVER` in `reel.js`, so a changed line shows in the captions right away.

## Play it

```
npm run dev:reel
```

This opens `http://localhost:5173/reel/` (or the next free port, if the EHR is already running).

| Key | Does |
| --- | --- |
| Space | Play or pause (also starts the music and sound effects) |
| ← / → | Previous or next beat |
| C | Show or hide the voiceover captions |
| R | Back to the start |
| `?t=34` in the URL | Open at 34 seconds (add `&captions` to start with captions on) |

## Record it

1. Make the browser full screen (F11) at 1920×1080. The stage scales to fit any window, but 1080p
   keeps it pixel-sharp.
2. Start the screen recorder with system audio on. Leave captions off for the final cut.
3. Press Space. The controls hint and the mouse pointer hide while it plays.
4. Stop after the end card fades, at 60 s. Lay the voiceover over it in the editor, using the times
   above.

## Edit it

All timing lives in `reel.js`, one function per beat. `tween(node, t, seconds, { opacity, x, y,
scale, rotate })` animates an element at an absolute time, `cam(t, seconds, x, y, zoom)` moves the
camera over the product, and `cue(t, play)` schedules a sound at the same time. The timeline is fully
seekable, so `?t=` lets you check a change without watching from the start. Sounds are synthesized
with Web Audio in `sfx`, and the music bed is in `music()`.
