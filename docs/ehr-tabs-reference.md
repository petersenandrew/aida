# EHR Layout Reference

How the EHR screen (`ehr/web`) is laid out: every bar, tab and pane, what it holds, and its size. Heights are CSS pixels (borders included). Styles live in `ehr/web/src/ehr.css`, `ui/src/Tab.css`, `ui/src/Page.css` and `ui/src/PageToolbar.css`. Update this doc when those change.

## Screen map

The window title (`document.title`) is the browser tab, outside the app. Inside the app, with the names to use when asking for changes:

```
┌──────────────────────────────────────────────────────────────────────────┐
│ 1 HYPERSPACE TOOLBAR   Epic ▾ · Chart Search · Schedule · In Basket …    │
├──────────────────────────────────────────────────────────────────────────┤
│ 2 WORKSPACE TABS   [3 ☰] [4 Patient tab] [Patient tab] [＋]   [5 ✦]      │
├────────────┬───────────────────────────────────────┬─────────────────────┤
│ 6          │ 7 ACTIVITY TABS  ‹ › Summary | Orders │ 12 COMPARE PANE     │
│ STORYBOARD │ ┌───────────────────────────────────┐ │ 13 compare tabs     │
│            │ │ 8 PAGE TOOLBAR  Title   ? ⧉ ⛶ ×   │ │ ┌─────────────────┐ │
│ patient    │ │ 9 SUB-TABS  Labs | Imaging | …    │ │ │ PAGE TOOLBAR    │ │
│ banner     │ │ 10 PAGE CONTENT                   │ │ │ SUB-TABS        │ │
│            │ │    (tables, panels)               │ │ │ PAGE CONTENT    │ │
│            │ └───────────────────────────────────┘ │ └─────────────────┘ │
│            │      11 PAGE = 8 + 9 + 10             │                     │
└────────────┴───────────────────────────────────────┴─────────────────────┘
   ▲ 14 PULL TAB (left, toggles storyboard)    14 PULL TAB (right, toggles compare pane) ▲
```

| # | Name | Code |
|---|---|---|
| 1 | Hyperspace toolbar | `.global-toolbar` |
| 2 | Workspace tabs (the row) | `.workspace-tabs` |
| 3 | Patient Lists tab (`☰`) | `.list-tab` |
| 4 | Patient tab | `.patient-tab` |
| 5 | Sidebar launcher (logo) | `.sidebar-launch` |
| 6 | Storyboard | `.storyboard` |
| 7 | Activity tabs | `.activity-tabs` |
| 8 | Page toolbar | `.page-toolbar` |
| 9 | Sub-tabs | `.subtabs` |
| 10 | Page content | children of `Page` |
| 11 | Page (8 + 9 + 10) | `.page`, `Page` / `ActivityPage` |
| 12 | Compare pane (the right sidebar) | `.compare-pane` |
| 13 | Compare tabs | `.compare-tabs` |
| 14 | Pull tab (left and right) | `.storyboard-pull-tab`, `.compare-pull-tab` |

The storyboard and compare pane open and close with the pull tabs on the screen edges. Other names used below: scroll arrows (`‹ ›`, `.tab-arrow`), add tab (`＋`, `.add-tab`), patient picker (the dialog `＋` opens).

## Heights

| Layer | Height | Class |
|---|---|---|
| Hyperspace toolbar | 32 | `.global-toolbar` |
| Workspace tabs | 32 | `.workspace-tabs` |
| Workspace area | `100vh - 64` | `.workspace` |
| Activity tabs | 52 | `.activity-tabs` |
| Compare pane tabs | 43 | `.compare-tabs` |
| Page toolbar | 42 | `.page-toolbar` |

The `64` is toolbar (32) + workspace tabs (32). It is repeated in `.workspace`, `.patient-content` and `.compare-pane`. **If either bar's height changes, update all three.**

## Top bars

**Hyperspace toolbar.** Global shortcuts: Epic menu, Chart Search, Schedule, In Basket, Patient Lookup, Notifications, Log Out. 12px text.

**Workspace tabs.** Same height and 12px text as the toolbar. The selected tab is 31px tall and overlaps the bar's bottom border so it joins the page below; the others are 27px. Tabs are not draggable.

| Tab | Contents |
|---|---|
| `☰` Patient Lists | Leftmost. Opens the patient list; looks selected while the list shows |
| Patient tab | One per open chart. Name on the left, `×` on the right (shown only when selected or hovered). Square corners, min width 190 |
| `＋` | Opens the patient picker |
| Sidebar launcher (logo only) | Right-aligned purple-to-blue button with an AI sparkle logo. Opens the Sidebar in the compare pane. Hidden on the patient list |

## Chart area

**Storyboard** (left). Patient banner: avatar, name, age/sex/DOB, MRN, language, bed, location, code status, guardian, coverage, COVID vaccine, isolation, attending, allergies, admission details (class, days, discharge, GMLOS, problems), height/weight/BMI, new lab count, active med count, care team. Fixed width 220, not resizable; toggled with the pull tab.

**Activity tabs** (center). Folder-style tabs (`.tab-folder`, min 43 tall, 14px text) with `‹ ›` buttons on the left to scroll the row; no scrollbar. They can be dragged and reordered, and right-click pins one to the compare pane. `＋` adds a tab.

**Compare pane** (right). Holds any activity, pinned side by side. Default width 440, resizable 180-760. Plain (neutral) tabs, min 38 tall, with the same `‹ ›` scroll buttons. It has no add button; pin tabs by dragging or right-click, or open the Sidebar with `✦`.

## Pages

Every activity renders as a page (`Page` in `ui/src/Page.tsx`, used through `ActivityPage` in `ehr/web/src/activityChrome.tsx`). The toolbar, sub-tabs and content sit on one light-gray background (`--color-canvas`), so the toolbar is part of the page. This is the same in the center and the compare pane.

- **Page toolbar:** fixed 42, 20px title on the left, then `?` help, `⧉` pop out, `⛶` full screen and `×` close. The icons are 28×28 boxes. Help, pop out and full screen are not wired up yet.
- **Sub-tabs:** the row under the toolbar, for activities that have them (table below). 12px text.
- **Content:** the activity body, usually white panels. 12px base text, matching the Hyperspace toolbar (panel headings and the page title keep their own sizes).

| Activity | Sub-tabs |
|---|---|
| Summary | none |
| Chart Review | Encounters, Notes, Labs, Micro, Imaging, Cardiology, Procedures, Surgeries, Meds, Media, Consents, Other Orders, LDAs, Episodes, Bookmarks |
| Results Review | All Results, Labs, Imaging, EKG, Graph Components |
| Flowsheets | Vitals, I&O, Assessments, LDAs |
| MAR | Scheduled, Continuous, PRN, Completed |
| Orders | Orders, Cosign, Sign Orders, Order Review, Signed & Held |
| Notes | All Notes, H&P, Progress, Consult, Procedures |
| Synopsis | none |
| Demographics | none |
| Navigators | Admission, Rounding, Transfer, Discharge Navigator |
| Sidebar | none; see below |

## Sidebar

An activity like the others, but it lives in the compare pane. The pane starts empty; the tool only opens when the launcher button is clicked. Its page content is an iframe of the separate sidebar app (`sidebar/web`, port 5174), with the open patient passed as `?patientId=`. The sidebar app shows its own tab row with a single empty `Summary` tab for now.

## Activity content

Each activity's page content is one component in `ehr/web/src/activities/`, picked by `activityViews` in `EhrPage.tsx`. It receives the chart, practitioner names, the selected sub-tab and the task toggle (`ViewProps` in `ehr/web/src/chartData.ts`).

| Activity | Shows |
|---|---|
| Summary | Latest vitals, active problems, medications due, 36 h results, 24 h I&O, active LDAs, 24 h event log, discharge checklist, care team |
| Chart Review | A record list with a preview pane for each sub-tab (encounters, notes, lab panels, reports, meds, documents, orders, LDAs, episodes, bookmarks) |
| Results Review | Lab grid (components × collection times), report lists for imaging and ECG, trend graphs for any lab or vital |
| Flowsheets | Vitals grid, I&O by shift, shift assessments (exceptions to WDL highlighted), LDA cards |
| MAR | Scheduled doses by day and hour, infusion event history, PRN eligibility, completed meds |
| Orders | Active orders by category, cosign queue, pended orders to sign, filterable order history, signed & held groups |
| Notes | Note list filtered by type, with the full note in the preview pane |
| Synopsis | Trend spotlights and one column per hospital day (vitals ranges, labs, I&O, doses) |
| Demographics | Registration, contacts, coverage, providers, advance care planning |
| Navigators | One guided workflow per sub-tab: section table of contents with review tracking |

Shared pieces live in `activities/shared.tsx` (`RecordBrowser`, `TimeGrid`, detail panes, `StatusTag`) and `activities/TrendChart.tsx`. Two-column layouts stack below 760px of pane width (a container query on the activity panel), so the same views work in the compare pane. Signing, cosigning and releasing orders and marking navigator sections reviewed only change the screen; the discharge checklist is the one write the API saves.

## Adding a window

Declare it in `ehr/web/src/activityTabs.ts` (`label`, `color`, `icon`, `defaultHome: 'center' | 'compare'`), add a view in `ehr/web/src/activities/` and register it in `activityViews` in `ehr/web/src/EhrPage.tsx`.
