# AiDA sizzle reel

A 60-second product video in the style of a launch film. Short title cards on an off-white canvas
carry the story. Between them, the real product plays on saturated color, framed by a moving camera
with a cursor clicking through it. Every frame of UI is a capture of the running EHR and the real
AiDA component (`shots/`), not a redrawing, and every patient detail is the demo's fictional data.

## The story

Anne Brooks goes home today, and her nurse has to know what's still left to do. It's spread across
the chart. AiDA brings it together.

| Time | Beat | On screen |
| --- | --- | --- |
| 0–4 s | Meet AiDA | The AiDA mark, then "Meet AiDA" with a hand-drawn underline |
| 4–10.6 s | The goal | "Anne Brooks goes home today." · "Before she leaves:" with her real open tasks cycling in a chip · "And it's all over the chart." |
| 10.6–14 s | The hunt | The real EHR: Orders, Notes, Results, Chart Review, Intake/Output, Navigators, tab after tab |
| 14–21 s | AiDA opens | The mark on purple, then the nurse clicks the AiDA launcher in the EHR toolbar and the sidebar opens |
| 21–29.4 s | It notices | The chart changes (the discharge order is signed), and AiDA asks: *New care stage detected · Keep & Freeze / Regenerate*. After Regenerate, the Updates Summary lists exactly what changed |
| 29.4–38 s | Saved to the chart | Two open tasks are ticked; the camera pulls back to show them moved to Completed in the EHR's own Discharge Checklist |
| 38–44.6 s | One click to the source | "Source: Navigators › Discharge" opens that place in the EHR |
| 44.6–53 s | In control | Add Card → Follow-up appointments adds *Services & follow-up*; Freeze turns into Unfreeze |
| 53–60 s | The payoff | "Anne goes home on time." AiDA, the tagline, the team |

## Voiceover script

Record it as one take, or line by line, starting each line at its time. Press **C** while playing to
see each line as a caption at the moment it should be spoken. The lines live in `VOICEOVER` in
`reel.js`.

| Starts at | Line |
| --- | --- |
| 0:02.4 | Meet AiDA. |
| 0:04.4 | Anne Brooks goes home today. |
| 0:06.4 | Before she leaves, her nurse has to know what is still left to do. |
| 0:09.4 | And it's all over the chart. |
| 0:14.2 | AiDA brings it together, right inside the EHR. |
| 0:21.2 | When the chart changes, AiDA notices, and shows exactly what is new. |
| 0:29.6 | Tick off a task, and it is saved to the chart. |
| 0:38.2 | Every card links to its source, one click away. |
| 0:44.8 | Add what you need, and freeze what you are using. |
| 0:53.2 | Anne goes home on time. |
| 0:55.4 | AiDA. What you need, right now, from across the EHR. |

## Play it

```
npm run dev:reel
```

This opens `http://localhost:5173/reel/` (or the next free port, if the EHR is already running). The
reel needs only the files in this folder and the component's fonts and mark, not the app.

| Key | Does |
| --- | --- |
| Space | Play or pause (also starts the music and sound effects) |
| ← / → | Previous or next beat |
| C | Show or hide the voiceover captions |
| R | Back to the start |
| `?t=34` in the URL | Open at 34 seconds (add `&captions` to start with captions on) |

## Record it

1. Make the browser full screen (F11) at 1920×1080.
2. Start the screen recorder with system audio on. Leave captions off for the final cut.
3. Press Space. The controls hint and the mouse pointer hide while it plays.
4. Stop after the end card fades, at 60 s. Lay the voiceover over it using the times above.

## Update the product shots

When the EHR or the AiDA component changes, capture the shots again so the reel matches:

```
npm run dev            # the app, with the stub models (the default in .env.example)
node reel/capture.mjs  # in a second terminal
```

`capture.mjs` drives a headless Chrome through Anne's chart: the EHR tabs, opening AiDA, the stage
change and Regenerate, ticking two tasks, the source link, Add Card and Freeze. It saves each state
as a 2x WebP in `shots/`, and records in `shots/shots.json` where the clicked elements are, so the
reel's cursor lands on them. It hides the demo-only toolbar controls (Demo, Reset, Stage) and the
tab's stage chip, and it resets the demo before and after, so the database ends as it started. Set
`CHROME` if Chrome isn't at its default Windows path.

## Edit it

All timing lives in `reel.js`, beat by beat. `card(t, out, text)` shows a title card, `demo(t, out,
color, shot, [x, y, zoom])` brings the product in on a color, `show(t, shot)` cuts or dissolves to
another capture, `cam(t, seconds, x, y, zoom)` moves the camera, and `cursorTo`/`clickAt` drive the
cursor. Positions are in the captures' 1920×1080 page pixels. The timeline is fully seekable, so
`?t=` lets you check a change without watching from the start. Sounds are synthesized with Web
Audio in `sfx`, and the music bed is in `music()`.
