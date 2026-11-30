# AiDA sizzle reel

A 60-second, fully 2D motion-graphics reel for the design deck's Sizzle Reel slide. It's drawn from
scratch in one static page (HTML, CSS and plain JS, with no build step and no servers), using AiDA's
brand fonts, colors and mark from `sidebar/component/assets/`. Anne Brooks and every fact shown are
the demo's fictional patient data.

| Time | Scene |
| --- | --- |
| 0–6 s | Discharge day: a nurse, a clock, "Anne Brooks is going home." |
| 6–15 s | The hunt: tab after tab, each fact flies off and scatters |
| 15–24 s | What nurses told us: the three UX research findings |
| 24–28 s | Meet AiDA |
| 28–40 s | How it works: the care stage, then the facts dock into sidebar cards |
| 40–52 s | Built on what nurses said: one place · you stay in control · always sourced |
| 52–60 s | Close and credits |

## Play it

```
npm run dev:reel
```

This opens `http://localhost:5173/reel/` (or the next free port, if the EHR is already running).

| Key | Does |
| --- | --- |
| Space | Play or pause (also starts the sound) |
| ← / → | Previous or next scene |
| R | Back to the start |
| `?t=34` in the URL | Open at 34 seconds |

## Record it

1. Make the browser full screen (F11) at 1920×1080. The stage scales to fit any window, but 1080p
   keeps it pixel-sharp.
2. Start the screen recorder with system audio on.
3. Press Space. The controls hint and the mouse pointer hide while it plays.
4. Stop the recording after the fade to purple at 60 s.

## Edit it

All timing lives in `reel.js`, one function per scene. `tween(node, t, seconds, { opacity, x, y,
scale, rotate })` animates an element at an absolute time, and `cue(t, play)` schedules a sound at
the same time. The timeline is fully seekable, so `?t=` lets you check a change without watching from
the start. Sounds are synthesized with Web Audio in `sfx`, and the music bed is in `music()`.
