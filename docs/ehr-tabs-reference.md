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
| `☰` Patient Lists | Leftmost. Opens the patient list; looks selected while the list shows. The My Lists tree on the left has one list per discharge stage (Stage 1 · Admission … Stage 4 · Discharge execution); picking a list fills the table |
| Patient tab | One per open chart. Name and a stage badge (`Stage 2`) on the left, `×` on the right (shown only when selected or hovered). Square corners, min width 190 |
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
| Summary | Index, Overview, SBAR Kardex, Medical/Surgical History, Flowsheet Overview, Event Log, Intake/Output, Given Medications |
| Chart Review | Encounters, Notes, Labs, Imaging, Procedures, LDAs, Referrals, ECG, Other Orders, Meds, Episodes, Letters, Misc Reports, Media |
| Results | All Results, Labs, Micro, Imaging, Cardiology, Pathology, Graph |
| Notes | All Notes, H&P, Progress, Nursing, Procedures, Consults, TRNS/DC Sum, Allied Health, ED Notes, Care Plan, ACP, Incomplete |
| Orders | Active, Signed & Held, Home Meds, Cosign/Second Sign, Order Review |
| Intake/Output | Table, Graph, Cumulative, I/O Flowsheet |
| Navigators | Admission, Transfer, Discharge, Inpatient Hospice |
| Teams | Treatment Team, Care Team |
| History | Medical, Surgical, Family, Substance & Sexual Activity, Socioeconomic, Social Documentation |
| Flowsheets | Vitals, Shift Assessment, Intake/Output, LDA, Pain, Safety, ADLs, Education |
| MAR | Scheduled, Continuous, PRN, Completed |
| Sidebar | none; see below |

Provider-only Epic tabs are left out on purpose: Summary's ICU, Endo, ID, Anticoag and similar specialty reports, Orders' TPN Reorder, and the Quick Procedure and Enhanced Documentation navigators.

## Sidebar

An activity like the others, but it lives in the compare pane. The pane starts empty; the tool only opens when the launcher button is clicked. Its page content is an iframe of the separate sidebar app (`sidebar/web`, port 5174), with the open patient passed as `?patientId=`. The sidebar app shows its own tab row with a single empty `Summary` tab for now.

## Activity content

Each activity's page content is one component in `ehr/web/src/activities/`, picked by `activityViews` in `EhrPage.tsx`. It receives the chart, practitioner names, the selected sub-tab and the task toggle (`ViewProps` in `ehr/web/src/chartData.ts`).

| Activity | Shows |
|---|---|
| Summary | Report toolbar (back, find, print, zoom, report name, refresh) above each report. Index: communication and chart check banners, pended orders, admission/daily/discharge checklists, then columns of report links (built reports open their sub-tab or activity). Overview: report cards. SBAR Kardex, history tables, Flowsheet Overview (labels on the right), event log, the I/O report, given medications |
| Chart Review | Toolbar (Preview, Refresh, Select All, Review Selected, Route, Add to Bookmarks, Patient Sharing), per-tab filter checkboxes with Clear Filters and an On/Off switch, rows grouped Today / Recent / N Months Ago / N Years Ago with bookmark flags, and a preview pane |
| Results | Lab flowsheet (oldest to newest, component names on the right, ▲/▼ flags) with the Lab Reports tree on the right; report lists for Micro, Imaging, Cardiology and Pathology; trend graphs |
| Notes | Note toolbar, note count line, card list grouped by month (sort by date or type), note viewer with its own toolbar and author header |
| Orders | Manage Orders: Sort by / Go to, category pill sections with Modify and Discontinue on each order, order entry panel on the right (search, pended order cart, Sign) |
| Intake/Output | In/Out/Net table by shift for two days, with graph, cumulative and hourly I/O flowsheet views |
| Navigators | Letter / Print AHS toolbar, a left menu of sections under small group headings, the sections stacked on the right. Discharge has every section from the reference build |
| Teams | Treatment team with Add Me / Remove Me, past team, patient care team |
| History | One history section per sub-tab with Mark as Reviewed |
| Flowsheets | Group checklist on the left, documentation grid built from a row template per sub-tab (empty rows stay until documented) |
| MAR | Scheduled doses by day and hour, infusion event history, PRN eligibility, completed meds |

Epic-style pieces live in `activities/shared.tsx`: `EpicSection` (colored rule and pill heading), `EpicToolbar` / `ToolButton` / `ToolCheck`, `EpicLink`, `Fields`, and `TimeGrid` (with `labelsRight` and `keepEmpty`). Views get `onSubtab` and `onOpen` in `ViewProps` to follow report links.

Other shared pieces: `RecordBrowser`, detail panes and `StatusTag` in `activities/shared.tsx`, and `activities/TrendChart.tsx`. Two-column layouts stack below 760px of pane width (a container query on the activity panel), so the same views work in the compare pane. Signing, cosigning, releasing and discontinuing orders, Add Me and Mark as Reviewed only change the screen; the discharge checklist is the one write the API saves.

## Adding a window

Declare it in `ehr/web/src/activityTabs.ts` (`label`, `color`, `icon`, `defaultHome: 'center' | 'compare'`), add a view in `ehr/web/src/activities/` and register it in `activityViews` in `ehr/web/src/EhrPage.tsx`.
