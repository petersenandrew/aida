# Epic EHR (Hyperspace) — UI Layout & Navigation Design Document

**Purpose:** Understand how Epic's clinician desktop client is structured (nav bars, tab bars, sidebars, content areas, workflows) as a reference for how leading EHRs are laid out.

**Scope:** Epic **Hyperspace** (the desktop clinician client used by physicians, nurses, front desk). Epic also ships Haiku/Canto (mobile), Rover, and MyChart (patient portal), which share concepts (notably Storyboard) but are not covered in depth here.

**Method & caveats**
- Compiled from public hospital/university Epic training material, health-system IT newsletters, and Epic-related vendor docs (see Sources). Epic's own official docs live behind the UserWeb/Galaxy login and were not accessible.
- I could not view live screenshots. **The ASCII wireframes below are my own schematic synthesis of the described layouts, not pixel-accurate.**
- Epic is **heavily customized per organization and per role**. Tab names, tab order, toolbar contents and which Storyboard you see differ between hospitals, departments (inpatient vs. ambulatory vs. ED), and users. Treat this as the common skeleton, not a universal spec.
- Items marked *(older)* describe pre-2020 or pre-2023 layouts that many sites have since moved off.

---

## 1. Mental Model (the 6 layers)

The **title bar** is the operating-system window/browser-tab title, not part of the Hyperspace UI. The Hyperspace UI itself starts at the toolbar.

| Layer | What it is | Where it lives |
|---|---|---|
| 1. **Window title** | The OS window / browser tab title (outside the app UI): environment (e.g. Production), login department, logged-in user | Window chrome, above the app |
| 2. **Hyperspace toolbar** | Global, always-visible shortcuts (Schedule, Patient Lists, In Basket, Patient Lookup, etc.) plus the **Epic button** menu, Chart Search, notifications, Log Out | **Very top of the Hyperspace UI** |
| 3. **Workspace tabs** | One tab per open patient chart (or per major workspace). Older guidance says up to ~4 open at once | Below global toolbar |
| 4. **Storyboard** | Persistent patient "story" banner: name, age/sex, MRN, allergies, problems, code status, etc. | **Left vertical column** inside a patient chart (modern); previously a banner across the top *(older)* |
| 5. **Activity tabs** | Per-patient work areas (Summary, Chart Review, Results Review, Orders, Notes, etc.) | **Across the top** of the patient workspace (modern); previously a left sidebar *(older)* |
| 6. **Content area** | The active activity; often has its own sub-tabs, a toolbar, and sometimes a right-hand sidebar | Center/right |

---

## 2. Global Frame (outside any patient chart)

### 2.1 Schematic

```
  (Window title, outside the app: "Hyperspace – Production | Login Dept | User")
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Epic ▾] [Chart Search]  Schedule | Patient Lists | In Basket | Patient      │
│ Lookup | (pinned items…)             🔔 Notification Center   🔒  Log Out    │
├──────────────────────────────────────────────────────────────────────────────┤
│ WORKSPACE TABS:  [ Schedule ] [ Patient Lists ] [ Doe, Jane ✕ ] [ + ]       │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│                         ACTIVE WORKSPACE CONTENT                             │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Components

- **Window title** — the OS window / browser tab title, not an in-app bar; shows the environment, login department, and signed-in user. The Hyperspace toolbar is the topmost element inside the app.
- **Hyperspace toolbar** — your most-used activities/workflows. Users can customize it. Since a mid-2023 upgrade at some sites: **"Pin it" and drag-and-drop to reorder** toolbar items (replacing the old "wrench").
- **Epic button** — a menu holding all additional activities/workflows you have access to based on your training/security. Opens with the **Alt** key. Also hosts help (F1 menu), and *(older)* Desktop → Change Context.
- **Chart Search** — type to jump to any activity or report. As of the 2023 upgrade it moved to the left, under the Epic button (Alt opens the search field).
- **Notification Center** (2023+) — consolidates **In Basket**, **Secure Chat**, and general notifications (device alerts, print jobs, provider deficiency warnings, "What's New") in one place. You pick which 4 In Basket folders show on the toolbar. Secure Chat unread count shows in purple; important messages in yellow.
- **Log Out** — upper right of the toolbar area.
- **Common home-screen activities** (names vary): **Schedule**, **Patient Lists**, **In Basket**, **Secure Chat**, **Patient Lookup**, plus role-specific ones (Appointment Desk, Check-in, Registration, Department Activity Report, etc.).

---

## 3. Login → Open Patient → Sign Flow

### 3.1 Login / session start

```
[Hospital workstation / VDI / Citrix portal]
        │  (network login, SSO, or badge tap)
        ▼
 Launch "Epic Hyperspace (Production)" icon
        │
        ▼
 Epic Login screen  ── User ID → Tab → Password → Log In
        │               (some sites: badge tap / Imprivata, Duo-style 2nd factor, or SSO with no password prompt)
        ▼
 Select LOGIN DEPARTMENT / context (search by name or ID)
        │   (students may then see a co-signer prompt)
        ▼
 Land in Hyperspace – first activity tab is commonly Schedule (clinic) or Patient Lists (inpatient)
```

Notes:
- Most hospitals deliver Hyperspace as a **published Citrix/VDI app**; users first sign into a portal, then double-click the Hyperspace icon.
- **Department selection matters** — it determines which schedule/patient lists/defaults you see. It can be changed mid-session via the Epic menu → *Change Context* (close open charts first); you don't need to log out.
- Many sites use **single sign-on** (no separate Epic password) or **badge tap-in/tap-out** at shared workstations; the session can log off or lock on tap-out.
- **Log Out** (top right) when leaving a workstation.

### 3.2 Four ways to open a patient

| Entry point | How |
|---|---|
| **Schedule** (ambulatory) | Open Schedule → pick your (or another provider's) schedule/date → **double-click the patient/appointment row**, or select and click the Charting/Chart icon. Date shortcuts like `t+1`, `t-1`, `w+1` jump days. |
| **Patient Lists** (inpatient) | Open Patient Lists → choose a list (My Lists, Available Lists, Shared Lists, System Lists) → **double-click the patient**. |
| **Patient Lookup** | Toolbar search → name / MRN / DOB → select. Updated 2023 UI has a pinnable **Recent Patients** tab. |
| **In Basket / Secure Chat / Chart Search** | Open a message linked to a patient and jump to the chart; chat recipients can open an attached patient's chart directly. |

On open, the chart typically lands on a default activity (often **Summary**, or **Chart Review → Encounters** at some sites). For hospital-based flows you often select the current admission **Encounter** and click *Encounter* to enter that visit context.

### 3.3 Typical inpatient "sign in" to a patient
- Inpatient list toolbars include **Sign In / Sign In Others** buttons that associate you with the patient's provider team (feeds Treatment Team, signed-in staff report, and team messaging).

### 3.4 Documenting & signing
- **Notes:** Notes activity → choose type (Progress, Consult, H&P…) → *New Note* → template (SmartText) opens. `***` wildcards and SmartLists must be completed (press **F2** to jump between them) before signing. Click **Accept** to save; default is *sign on saving note* (alternatively *sign when signing visit*). Signed notes are edited via **addendum**.
- **Orders:** place/modify in Orders / Manage Orders; **Sign Orders** (Alt+S). Students/trainees typically *pend* orders; the attending reviews and signs. A **Cosign** tab provides one-click sign-all for cosign orders.
- **Close:** close the patient's workspace tab (Ctrl+W); unfiled flowsheet data is auto-filed on close/log out.
- **Log out** from the top-right button.

---

## 4. Inside a Patient Chart

### 4.1 Modern layout (Storyboard era, ~2020+)

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ HYPERSPACE TOOLBAR  (global, as above; window title is outside the app)       │
├───────────────────────────────────────────────────────────────────────────────┤
│ WORKSPACE TABS:  [ Schedule ] [ Doe, Jane ✕ ]                                 │
├───────────────┬───────────────────────────────────────────────────────────────┤
│ STORYBOARD    │ ACTIVITY TABS:                                                │
│ (left column) │ Summary | Chart Review | Results Review | Flowsheets |        │
│               │ MAR | Orders | Notes | Demographics | More ▾ | ⚙ Customize     │
│ ┌───────────┐ ├───────────────────────────────────────────────────────────────┤
│ │ Photo/    │ │ [Sub-tabs / toolbar of the active activity]                   │
│ │ initials  │ ├───────────────────────────────────────────────┬───────────────┤
│ │ Name      │ │                                               │ OPTIONAL      │
│ │ Age/Sex   │ │                MAIN CONTENT AREA              │ RIGHT SIDEBAR │
│ │ MRN       │ │      (lists, reports, note editor, grids)     │ (e.g. order   │
│ │ Allergies │ │                                               │ entry, report │
│ │ Problems  │ │                                               │ preview, note │
│ │ Code stat │ │                                               │ writer aids)  │
│ │ Care team │ │                                               │               │
│ │ Icons     │ │                                               │               │
│ └───────────┘ │                                               │               │
└───────────────┴───────────────────────────────────────────────┴───────────────┘
```

- **Storyboard** is always present at the leftmost column; summarized details (demographics, allergies, problems, meds, SDOH, etc.) remain visible regardless of what else is on screen. "Hover to discover" expands detail; click key info to edit/act. There are many variants (reportedly ~68) that change with **user role and encounter type/location**.
- **Activity tabs** across the top are customizable (Customize button / drag-and-drop). The system may auto-simplify tabs based on actual usage when Storyboard is first enabled.
- **Layout button** in some activity toolbars lets you pick a two-column or two-row arrangement.

### 4.2 Legacy layout *(older, pre-Storyboard)*
Patient header/banner across the top; activity tabs in a **left vertical sidebar**. Some sites let users toggle between them (Customize → "Move Tabs to Top").

---

## 5. Activity Tab Inventory (what's in each)

> Names/availability vary by role and organization. Bold = commonly present.

### 5.1 **Summary**
At-a-glance report hub for the current admission/visit. Contains "accordion" style reports/sub-tabs such as: Overview/Snapshot, **Active orders**, **Event Log** (chronological record of flowsheets, MAR, notes during an admission), **System Review** (with LDAs — lines/drains/airways — and an "avatar" visual), **Intake/Output** summaries, and others. Users personalize which sub-tabs appear.

### 5.2 **Chart Review**
Historical longitudinal record across all encounters. Top sub-tabs (commonly):
`Encounters · Notes · Labs · Micro · Imaging · Cardiology/Heart-Vascular · Procedures · Surgeries · Meds · Media · Consents · Letters · Other Orders · LDAs · Episodes · Bookmarks`
- **Toolbar** (typical buttons): Refresh (with timestamp), Review Selected, Synopsis, Preview, Encounter, Add to Bookmarks, More.
- **Filters** and **Quick Filters** reduce noise; **Bookmarks** save key items (and can show colleagues' bookmarks).
- Selecting an item opens a preview/report pane; Report Viewer may open in its own activity tab.

### 5.3 **Results Review**
Longitudinal lab/imaging/EKG/diagnostic results grouped into expandable lists with reference ranges; supports graphing of components and flowsheet-style trend views.

### 5.4 **Flowsheets** (a.k.a. Doc Flowsheets)
Nursing/clinical data entry grid: vitals, I&O, assessments, LDAs. Entered values are "pending" until **File**; unfiled data is lost if not filed (auto-filed at certain events). Rows/templates selectable by tab.

### 5.5 **MAR (Medication Administration Record)**
Nurse-facing administration view; organized into tabs such as **Continuous** (confirmed in sources) and, at most sites, Scheduled/PRN-style tabs (from general knowledge, not confirmed in the sources reviewed).

### 5.6 **Orders / Manage Orders**
Two-pane pattern: **existing orders on the left**, **ordering sidebar on the right**. Includes Cosign tab, Sign Orders, Order Review, Signed & Held, order sets/SmartSets, preference lists, and *future outpatient orders* from Manage Orders.

### 5.7 **Notes**
Review all notes (filter sub-tabs like H&P, Progress, Consult, Procedures); create, edit, cosign if authorized. Note editor uses **SmartText, SmartPhrases (dot-phrases), SmartLinks, SmartLists, `***` wildcards**. A sidebar can show other chart reports alongside the note.

### 5.8 **Synopsis**
Customizable at-a-glance overview (vitals, key results, events), with "spotlights".

### 5.9 **Demographics**
Patient registration details; also reachable via Storyboard hover or More menu.

### 5.10 **Navigators (guided workflows)**
Table-of-contents (TOC) driven wizards that walk through required documentation:
- **Inpatient:** Admission Navigator, Rounding Navigator, Transfer Navigator, Discharge Navigator (med reconciliation, problem list, orders).
- **Ambulatory:** **Visit Navigator / Rooming / Plan / Wrap-Up** — TOC appears at the top of navigator-based activities. Sections include Chief Complaint, Vitals, Allergies, Medications (with reconciliation), History (PMH/PSH/Family/Social), Problem List, **Visit Diagnoses**, Orders/SmartSets, Immunizations, Follow-up, Patient Instructions/AVS.
- A **Sidebar Report** gives constant access to extra clinical info; **SnapShot** shows key demographics/problems/meds.

### 5.11 Other common items
Immunizations · Problem List · Allergies · Medications (med documentation/reconciliation) · Sticky notes · Care Everywhere (outside records icon in Storyboard) · Patient Instructions/AVS · Connect to Video (telehealth) · Wrap-Up.

---

## 6. Non-Chart Activities

### 6.1 **Schedule** (ambulatory)
- List of appointments for a user/department/date; columns include time, patient, reason/notes, status. Switch providers via **+** to expand department providers; add a patient photo column; shows unavailable times.
- Double-click a row to open the chart.

### 6.2 **Patient Lists** (inpatient/hub)
```
┌──────────────┬────────────────────────────────────────────────┐
│ LIST TREE    │ PATIENT ROWS (customizable columns)            │
│ My Lists     │ Room/Bed | Name | Age/Sex | Dx | Status | …    │
│ Available    │                                                │
│  Lists       │ Toolbar: Sign In / Sign In Others, Assign,     │
│ Shared Lists │ Print, Reminders …                             │
│ System Lists │ Right-click a patient for quick actions        │
└──────────────┴────────────────────────────────────────────────┘
```
- **My Lists** (you manage), **Shared** lists, **System lists** (auto-populated), **Available Lists** (e.g., new consults by specialty). Columns are customizable.

### 6.3 **In Basket**
```
┌──────────────────┬──────────────────────────────┬─────────────────────┐
│ FOLDERS (left)   │ MESSAGE LIST                 │ MESSAGE / PREVIEW   │
│ Result Notes     │ priority icons, patient,     │ content + context   │
│ Patient Calls    │ subject, date                │ buttons by type     │
│ Pt Medical Adv.  │                              │ (Reply, Forward,    │
│ CC'd Charts      │ Toolbar changes per message  │ Mark Reviewed,      │
│ Refills, etc.    │ type; QuickActions           │ QuickActions)       │
└──────────────────┴──────────────────────────────┴─────────────────────┘
```
- Folders in the **left pane**; each message type has its own toolbar/functions. Supports **pools** (shared inboxes), result notes, "Mark Reviewed", search, New Msg. Messages link back to the patient chart.

### 6.4 **Secure Chat**
Embedded instant messaging (not part of the medical record; purged after a period). Availability/auto-forward settings; can attach a patient so recipients open the chart.

### 6.5 Other role-specific workspaces
Appointment Desk / Group Appointment Desk, Check-in / Registration (Patient Station), Department Activity Report, ED track board, Radiology/Imaging worklists, Reporting Workbench / My Reports, Analytics Catalog.

---

## 7. Common Keyboard / Interaction Patterns

| Action | Shortcut / pattern |
|---|---|
| Open Epic button menu | **Alt** |
| Close current patient workspace | **Ctrl+W** |
| Sign orders | **Alt+S** |
| Jump to next SmartList/wildcard in a note | **F2** |
| Find text in a report | **Ctrl+F** |
| Go to Visit Diagnoses navigator section | **Ctrl+Shift+G** |
| Open patient | Double-click row |
| Customize | Pin/drag-drop toolbar items; Customize button for activity tabs |

Design patterns worth noting: speed buttons, preference lists, right-click quick actions, "hover to discover" in Storyboard, dot-phrase text expansion, global Chart Search as a command palette.

---

## 8. Typical End-to-End Flows

**Ambulatory visit**
`Log in → select clinic department → Schedule → double-click patient → Chart Review (pre-chart) → Rooming/Visit Navigator (CC, vitals, allergies, meds, history) → Notes (SmartText, F2) → Visit Diagnoses → Orders/SmartSet → Sign orders → Wrap-Up (follow-up, AVS) → Sign note → close chart → next patient`

**Inpatient rounding**
`Log in → select unit/department → Patient Lists → Sign In → double-click patient → Summary (Event Log, Active Orders, I&O) → Chart Review (Labs/Imaging/Notes) → Results Review → Manage Orders → Notes (progress note) → Sign → close chart`

**Admission / Discharge**
`Admission Navigator (allergies, PTA meds, VTE, orders) … Discharge Navigator (med rec, problem list, orders)`

---

## 9. Design Takeaways (for building or analyzing an EHR UI)

1. **Persistent patient context:** an always-visible patient banner/sidebar (Storyboard) prevents wrong-patient errors and cuts navigation.
2. **Three-level navigation:** global toolbar → workspace (patient) tabs → activity tabs → sub-tabs.
3. **Role/encounter-aware defaults:** same skeleton, different content per specialty/role.
4. **Longitudinal vs. current-visit split:** Chart Review (all history) vs. Summary (current encounter).
5. **Two-pane work pattern:** list/review on one side, action/entry sidebar on the other (Orders, Notes).
6. **Navigators/wizards** with a table of contents enforce required documentation.
7. **Command-style search** (Chart Search) as a power-user layer on top of tabbed navigation.
8. **Heavy personalization** (pins, drag-drop, saved filters) is a core feature, not an afterthought.
9. **Messaging/inbox is first-class** (In Basket, Secure Chat, Notification Center) and links back to chart context.
10. **Safety gating:** pended vs. signed orders, cosign, required wildcards before sign, department/context selection at login.

---

## Sources
- Johns Hopkins Dept. of Medicine, Epic tips (Storyboard, Secure Chat, Notification Center, upgraded Hyperspace): https://medicine-matters.blogs.hopkinsmedicine.org/2020/02/epic-tip-of-the-week-february-28-2020/ · https://medicine-matters.blogs.hopkinsmedicine.org/2023/05/epic-upgraded-hyperspace-tips-may-26-2023/ · https://medicine-matters.blogs.hopkinsmedicine.org/2021/08/epic-tip-of-the-week-august-6-2021/
- Houston Methodist — Storyboard switch: https://it.houstonmethodist.org/physician-support/
- UNMC One Chart Storyboard: https://www.unmc.edu/newsroom/?p=66615
- Connect Care (Alberta) — Storyboard definition: https://ehealth.connect-care.ca/epic-systems/epic-modules/storyboard
- Hyperspace component definitions (window title, toolbar, Epic button, workspace tabs): https://files.constantcontact.com/28135a5d801/3d92edff-4115-4666-a3de-bf5a59e18d09.pdf
- Western University — Getting Started with Epic (chart review, rooming, visit diagnosis): https://support.westernu.edu/TDClient/1848/Portal/KB/ArticleDet?ID=155956 · https://support.westernu.edu/TDClient/1848/Portal/KB/ArticleDet?ID=155957 · https://support.westernu.edu/TDClient/1848/Portal/KB/ArticleDet?ID=157312
- UMass Pediatrics intern Epic setup (Chart Review tab list): https://www.umassmed.edu/globalassets/pediatrics/pediatrics-residency-program/woo-insider/logistics/internepicsetup.june2025.docx
- UCSF 5M orientation (Chart Review toolbar): https://courses.ucsf.edu/mod/resource/view.php?id=698828
- Univ. of Iowa Epic Support (Chart Review, Orders, Results Review, Diagnoses, Nursing): https://epicsupport.sites.uiowa.edu/node/386 · https://epicsupport.sites.uiowa.edu/node/1531 · https://epicsupport.sites.uiowa.edu/node/1001 · https://epicsupport.sites.uiowa.edu/node/496 · https://epicsupport.sites.uiowa.edu/epic-resources/nursing
- Loyola ambulatory Epic handout (login, department, schedule): https://stritch.luc.edu/lumen/meded/ipm/ipm3/clinicalskills3rdyr/epic/3rdyearmedstudentambulatoryhandout.pdf
- UHN Virtual Care Epic guides (login, schedule, open chart): https://www.uhn.ca:443/corporate/AboutUHN/Virtual_Care/Documents/Care-Provider-Virtual-ED-Epic-MSTeams-Hyperspace.pdf
- CHS Buffalo provider quick guide (Schedule, Patient Lists, patient chart): https://medstaff.chsbuffalo.org/wp-content/uploads/2020/11/Medicine-Provider-Quick-Guides-Epic-v5-002.pdf
- Citrix/Hyperspace login guides: https://clasi.edvance360.com/upload/covhs/media/dropbox/245200-citrixloginkiosk.pdf · https://www.chnola.org/documents/Provider%20Onboarding/Accessing-Epic-Production-from-a-Personal-Device.pdf
- Imprivata badge-tap login: https://bridge.trihealth.com/-/media/bridge/public/our-stories-images/2020/july/imprivata-onesign-tip-sheets_final.pdf
- Epic nursing/student chart-navigation exercises (Summary, Flowsheets, MAR, Event Log): https://assets.childrens.com/m/4317d066f612291/original/EpicStudentNurseAssessmentKey.pdf · https://clasi.edvance360.com/upload/bson/media/dropbox/84544-epicemrclassprep1.pdf
- Docsie tutorial — searching a patient & chart review: https://www.docsie.io/tutorials/epic/search-for-a-patient/
- In Basket layout (Epic community-user guides): https://fhcp.com/documents/files/epic/faqs/Community-User-In-Basket.pdf
- SmartTools / note signing: https://fhcp.com/documents/files/epic/faqs/Community-User-SmartTools.pdf · https://www.research.uky.edu/sites/default/files/uploads/2023-03/Writing%20a%20Research%20Note.pdf
- Keyboard shortcuts: https://textexpander.com/blog/epic-shortcuts
- Houston Methodist Epic update companions (layout button, Hey Epic): https://it.houstonmethodist.org/wp-content/uploads/2021/01/Feb-21-2021-Radiologist-Companion.pdf
