import type { NurseContext } from '@app/contracts';
import type { DischargeStage } from '@app/contracts/sidebar';

// What two nurses told us in the co-design session: a discharge nurse navigator (P_01) and a
// bedside nurse (P_02). The model gets only a short brief per tab (researchBrief: the nurse's task on
// that tab and what to build for it). The importance ratings and stage emphasis rank the offline
// fallback's rule-built modules (modules.ts).

export type Topic =
  | 'Patient demographics' | 'Primary diagnosis' | 'Reason for admission' | 'Medical history' | 'Allergies'
  | 'Vital signs' | 'Current symptoms' | 'Lab results' | 'Imaging & test results' | 'Recent changes in condition'
  | 'Risk factors & safety alerts' | 'Current medications' | 'Medication changes' | 'Treatments & procedures'
  | 'Care plan' | 'Treatment progress' | 'Pending tests & results' | 'Home care needs' | 'Discharge medications'
  | 'Follow-up appointments' | 'Warning signs & when to seek help' | 'After visit summary' | 'Self-care instructions'
  | 'Caregiver & family support'
  // Added by the nurses
  | 'MD progress notes' | 'Discharge milestones' | 'Code status' | 'Team following patient' | 'Admission date'
  | 'Isolation status' | 'Active orders' | 'Estimated discharge date' | 'Discharge order present' | 'Discharge plan'
  | 'DME delivered' | 'Outpatient care established' | 'Lines, drains & airways' | 'Skin check' | 'Patient belongings';

// The two workflows we studied. "overview" is the Summary tab; "discharge" is Navigators › Discharge.
// Every other tab uses the overview ratings, but leads with modules about that tab.
export type Workflow = 'overview' | 'discharge';

// Average importance, 0 to 3, from the card sort. Topics a workflow didn't rate count as 0.
export const importance: Record<Workflow, Partial<Record<Topic, number>>> = {
  overview: {
    'Patient demographics': 1, 'Primary diagnosis': 2, 'Reason for admission': 2.5, 'Medical history': 3, Allergies: 1.5,
    'Vital signs': 2.5, 'Current symptoms': 2, 'Lab results': 2.5, 'Imaging & test results': 2.5, 'Recent changes in condition': 2.5,
    'Risk factors & safety alerts': 2, 'Current medications': 1.5, 'Medication changes': 1, 'Treatments & procedures': 2.5,
    'Care plan': 0.5, 'Treatment progress': 2.5, 'Pending tests & results': 2.5, 'Home care needs': 1.5, 'Discharge medications': 1.5,
    'Follow-up appointments': 1.5, 'Warning signs & when to seek help': 1, 'After visit summary': 1.5, 'Self-care instructions': 1.5,
    'Caregiver & family support': 1,
    // "Progress notes of MDs and discharge mile markers" was one card, rated 3
    'MD progress notes': 3, 'Discharge milestones': 3, 'Code status': 3, 'Team following patient': 3, 'Admission date': 3,
    'Isolation status': 2, 'Active orders': 1,
  },
  discharge: {
    'Patient demographics': 1.5, 'Primary diagnosis': 0.5, 'Reason for admission': 1.5, 'Medical history': 1, Allergies: 0.5,
    'Vital signs': 2, 'Current symptoms': 1, 'Lab results': 1.5, 'Imaging & test results': 2.5, 'Recent changes in condition': 1,
    'Risk factors & safety alerts': 1.5, 'Current medications': 1.5, 'Medication changes': 1.5, 'Treatments & procedures': 3,
    'Care plan': 0.5, 'Treatment progress': 3, 'Pending tests & results': 2.5, 'Home care needs': 1.5, 'Discharge medications': 1.5,
    'Follow-up appointments': 1.5, 'Warning signs & when to seek help': 1.5, 'Self-care instructions': 1.5,
    'Caregiver & family support': 1.5,
    'Estimated discharge date': 3, 'Discharge order present': 3, 'Discharge plan': 3, 'DME delivered': 3, 'Outpatient care established': 3,
    'Lines, drains & airways': 2, 'Skin check': 2, 'After visit summary': 2, 'Patient belongings': 2,
    // Not a card in this sort, but P_01: "First thing I look is like, are all the milestones completed?"
    'Discharge milestones': 3,
    // P_02 finds treatment progress and the discharge plan "in notes"
    'MD progress notes': 2.5,
  },
};

// How each discharge stage shifts emphasis, from the scenario activities. Raised topics count one
// point more, lowered ones one less.
type Emphasis = { raise: Topic[]; lower: Topic[]; why: string };
export const stageEmphasis: Record<Workflow, Record<DischargeStage, Emphasis>> = {
  overview: {
    admission: {
      raise: ['Pending tests & results', 'Reason for admission', 'Code status', 'Risk factors & safety alerts'],
      lower: ['Recent changes in condition', 'Discharge milestones'],
      why: 'Newly admitted: what came up from the ED, what is still pending, and who to call if they decline.',
    },
    treatment: {
      raise: ['Recent changes in condition', 'Imaging & test results', 'MD progress notes', 'Treatment progress'],
      lower: ['Pending tests & results', 'Admission date'],
      why: '"I had this patient yesterday. What has changed?" Results that came back, changes in condition, the latest plan.',
    },
    planning: {
      raise: ['Recent changes in condition', 'Estimated discharge date', 'Discharge plan', 'MD progress notes'],
      lower: ['Admission date', 'Reason for admission'],
      why: 'Discharge is being planned alongside care: what changed, and what still stands between the patient and going home.',
    },
    discharge: {
      raise: ['Discharge milestones', 'Discharge order present', 'Medication changes', 'Follow-up appointments'],
      lower: ['Pending tests & results', 'Treatment progress', 'Admission date'],
      why: 'Leaving today: what is left to finish before they go.',
    },
  },
  discharge: {
    admission: {
      raise: ['Recent changes in condition', 'Pending tests & results', 'Home care needs'],
      lower: ['Patient belongings', 'Skin check', 'After visit summary'],
      why: 'Too early to discharge: what the patient will likely need at home, and anything that could delay it.',
    },
    treatment: {
      raise: ['Recent changes in condition', 'Pending tests & results', 'Treatment progress'],
      lower: ['Patient belongings', 'Skin check', 'After visit summary'],
      why: 'No discharge plan yet: is the patient progressing toward one, and what could block it?',
    },
    planning: {
      raise: ['Recent changes in condition', 'Pending tests & results', 'Discharge plan', 'DME delivered', 'Outpatient care established'],
      lower: ['Patient belongings', 'Skin check', 'Lines, drains & airways'],
      why: 'Early discharge planning: "I want to know why the patient is not ready." A change in condition or a pending result can block discharge.',
    },
    discharge: {
      raise: ['Discharge milestones', 'Patient demographics', 'Follow-up appointments', 'After visit summary', 'Lines, drains & airways', 'Patient belongings', 'Skin check'],
      lower: ['Treatment progress', 'Treatments & procedures', 'Pending tests & results'],
      why: 'Ready for discharge: "Now that we are discharging, make sure they are ready." Treatment progress matters less; who is picking them up and new follow-ups matter more.',
    },
  },
};

// What the nurse is doing on each EHR tab, and what to build beside it. The sidebar sits next to the
// tab, so every module serves that task: P_01 asked for "summaries for specific tabs ... a summary
// specifically for progress notes" rather than one general overview, and P_02 for "information that
// changes" rather than what the chart already shows. A sub-tab entry wins over its activity's.
const notesTask = 'Reading notes. Build: (1) a noteExcerpt module with the 2 or 3 notes that matter most right now (the newest physician progress note, case management, any note that changed the plan), quoting the exact sentences that matter, each with "why" it matters now; (2) 2 tiles with the numbers those notes hinge on (a lab or vital they track, a result they wait on, a date they set); (3) one bullets module of what changed in the plan across the notes since yesterday, each line stamped with author and time. P_01: "all the progress notes of every doctor. There\'s so many to comb through. I would like it if it would show what changed from day to day, and then what is the barrier to a discharge."';
const tabTasks: Record<string, string> = {
  Summary: 'Getting the whole picture at a glance. Build: (1) "Key points": a bullets module of 3 to 5 short lines a nurse can read in 15 seconds: why they are here, how they are doing now, the plan, and what happens next (e.g. when they go home); (2) 2 or 4 tiles with the numbers that matter today (a vital or lab being watched, oxygen, the discharge order or target date, hospital day); (3) at most two cards: what needs attention now, and what changed since yesterday.',
  'Navigators/Discharge': 'Working the discharge. Build: (1) 2 or 4 tiles: discharge order (signed or not), departure time or target date, checklist progress (done / total, from chart.dischargeChecklistSummary), and the biggest blocker; (2) the discharge checklist as a checklist module: open items first with who owns each or where it stands in "detail", then done items; (3) services and equipment: confirmed or not; (4) teaching and teach-back still needed, if any. Leave out the hospital course unless it blocks discharge.',
  Notes: notesTask,
  'Chart Review/Notes': notesTask,
  Results: 'Reviewing results. Build: (1) 2 or 4 tiles for the results the team is watching, with the value before in the caption; (2) a trend for anything changing over days; (3) pertinent results only: abnormal or newly back, with what each means for the plan, so the nurse can tell the doctor; (4) what is still pending and what it would change.',
  'Chart Review/Labs': 'Reviewing labs. Build: tiles for the labs the team is watching (value before in the caption), a trend for what is changing, pertinent abnormal results only, and what is pending.',
  'Chart Review/Imaging': 'Reviewing imaging. Build: what came back with its impression in plain words, what is still pending, and what the plan says about it.',
  'Chart Review/Meds': 'Reviewing home medications. Build: which are held, changed, resumed or stopped this stay and why, and what goes home.',
  'Chart Review/Encounters': 'Reviewing visits. Build: why they were admitted, the hospital day against the expected stay, and follow-up visits booked.',
  'Chart Review': 'Reviewing past records. Build: what in the history matters for this stay and the discharge plan.',
  MAR: 'Giving medications. Build: (1) tiles: the next dose due and its time, anything overdue, the last PRN given and its effect; (2) a timeline of doses due this shift; (3) checks before dosing as metrics: the vital or lab that gates a dose (potassium, glucose, blood pressure, a drug level), with the hold parameter in the caption; (4) medication changes since yesterday.',
  Orders: 'Working with orders. Build: new or changed orders since yesterday, orders still to acknowledge, held and discharge orders, and services or equipment ordered but not confirmed.',
  'Orders/Signed & Held': 'Checking orders held until discharge. Build: what is held, the discharge order and disposition, and discharge prescriptions.',
  'Intake/Output': 'Charting intake and output. Build: the 24-hour balance as metrics, running IV fluids, and labs that bear on fluids (creatinine, sodium, potassium).',
  'Navigators/Admission': 'Admitting the patient. Build: why they are here, code status and who to call, isolation and allergies, what came from the ED, safety risks, and what is pending.',
  Navigators: 'Working through a navigator. Build: what this navigator still needs, and the facts that answer it.',
  Teams: 'Looking at the care team. Build: who is following the patient with their latest note in one line, the case manager\'s plan, and family to call.',
  History: 'Reading the history. Build: what in the medical and social history matters for this stay and for going home (lives alone, stairs, caregiver).',
  'Flowsheets/Vitals': 'Charting vitals. Build: the latest set as metrics with the 24-hour range in each caption, oxygen, a trend for anything drifting, and limits a placement would check (P_01: a skilled nursing facility "can\'t take him if it\'s over 180").',
  'Flowsheets/Shift Assessment': 'Charting the shift assessment. Build: abnormal findings and what changed since the last assessment.',
  'Flowsheets/LDA': 'Charting lines, drains and airways. Build: what is in place, the last check, and whether each stays or comes out for discharge.',
  'Flowsheets/Pain': 'Charting pain. Build: recent scores, PRN doses given and their effect, and the pain plan.',
  'Flowsheets/Education': 'Charting teaching. Build: what has been taught, what still needs teach-back or a return demonstration, and who is learning it.',
  Flowsheets: 'Charting flowsheet rows. Build: what in this flowsheet is abnormal or changed, and what the plan says about it.',
};

function tabTask(context: NurseContext) {
  return tabTasks[`${context.activity}/${context.subtab}`] ?? tabTasks[context.activity] ?? 'Build what helps with what this tab shows.';
}

const stageLabel: Record<DischargeStage, string> = { admission: 'newly admitted', treatment: 'treatment underway', planning: 'early discharge planning', discharge: 'discharge day (order signed)' };

// The model's brief for this tab: the nurse's task here and what to build for it, and the stage
export function researchBrief(context: NurseContext, stage: DischargeStage): string {
  const page = [context.activity, context.subtab].filter(Boolean).join(' › ');
  return [
    `The nurse has ${page} open. Their task here: ${tabTask(context)}`,
    'Every module must help with that task. Only Summary and Navigators › Discharge show discharge progress (milestones, the checklist, departure); elsewhere mention discharge only where something on this tab holds it up.',
    `The patient is ${stageLabel[stage]}. ${stageEmphasis[workflowOf(context)][stage].why}`,
  ].join('\n');
}

export function workflowOf(context: NurseContext): Workflow {
  return context.activity === 'Navigators' && context.subtab === 'Discharge' ? 'discharge' : 'overview';
}

// How much a module's topics matter in this workflow and stage, 0 to 4. Summary at the planning
// and discharge stages also counts the discharge ratings at half weight: the patient is heading home.
export function topicScore(topics: Topic[], workflow: Workflow, stage: DischargeStage, onSummary: boolean): number {
  if (topics.length === 0) return 1;
  const { raise, lower } = stageEmphasis[workflow][stage];
  const score = (topic: Topic) => {
    let value = importance[workflow][topic] ?? 0;
    if (onSummary && (stage === 'planning' || stage === 'discharge')) value = Math.max(value, (importance.discharge[topic] ?? 0) / 2 + 1);
    return value + (raise.includes(topic) ? 1 : 0) - (lower.includes(topic) ? 1 : 0);
  };
  return Math.max(...topics.map(score));
}
