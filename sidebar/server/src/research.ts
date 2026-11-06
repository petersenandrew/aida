import type { NurseContext } from '@app/contracts';
import type { DischargeStage } from '@app/contracts/sidebar';

// What two nurses told us in the co-design session: a discharge nurse navigator (P_01) and a
// bedside nurse (P_02). researchBrief() turns it into the guidance the model gets when it generates
// the sidebar (composeView.ts): what this nurse wants to see at this point in their workflow. The
// offline fallback (modules.ts) ranks its rule-built modules with the same numbers. Retune here.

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

// The questions each workflow answers, in the order the nurses worked through them
export const taskFlow: Record<Workflow, string> = {
  overview: 'Who is my patient and why are they here? What is the plan, and why are they still here? What changed since yesterday (new results, change in condition, escalation)? What is still pending?',
  discharge: 'Are we discharging the patient (discharge order, target date)? If not, why not: medical, logistics or emotional, and what is pending? Once discharging: are services and equipment in place, teaching and the after-visit summary done, lines out and belongings gathered?',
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

// What the nurses said, for each workflow, word for word
const quotes: Record<Workflow, string[]> = {
  overview: [
    'P_01: "All the progress notes of every doctor. There\'s so many to comb through. I would like it if it would show what changed from day to day, and then what is the barrier to a discharge."',
    'P_02: "I had this patient yesterday. What has changed? Are they presenting with something new? Change in condition? Escalation of care? Were labs sent? Critical results?"',
    'P_01: "Vital signs ... is their blood pressure stabilized, the orthostatics." Oxygen requirement decides what resources they need after discharge.',
    'P_01: "Imaging and test results are really important for us ... so that I could be like, hey doctor, the test results are back. Can we discharge this patient?"',
    'P_02: lab and imaging results should only show the pertinent ones, not ones that came back normal. Code status and the team to call matter if the patient codes before she knows them.',
    'P_02: the doctors\' notes "update it daily"; she trusts them over the summary, and wants to see where each fact came from and when.',
  ],
  discharge: [
    'P_01: "First thing I look is like, are all the milestones completed? ... patient education, med rec, official discharge order, and transportation ... then I would look at the after visit summary."',
    'P_02: "I want to know why the patient is not ready. Is it emotional, is it logistics? ... if there\'s anything pending ... Did they change the EDD, is there a discharge order present? Is the DME delivered?"',
    'P_02: on the way out she checks vitals, lines, drains and airways (keep or remove?), skin, and belongings.',
    'P_01: a skilled nursing facility is "strict ... we can\'t take him if it\'s over 180", so recent vitals matter for placement.',
    'P_01: the after-visit summary needs "the discharge medications ... follow-up appointments ... and self care instructions"; doctors often leave them out and nurses "close that loop".',
    'P_01: a change in plan, "like say they were home health, but they got changed to skilled nursing facility ... that changes a lot of the care."',
  ],
};

// Principles from the session the model follows when generating
export const principles = [
  'Show what changes. Name, age, allergies, code status, admit date and the target date are already on the patient header, so only give them a tile when they matter right now.',
  'Pertinent only: abnormal results and things to act on, not normal ones, unless normal is the answer the nurse is waiting for (e.g. "Hgb stable before discharge").',
  'Fewer, compact modules: "If it\'s too much information, people probably won\'t look at it." Short lines, no filler, no advice the chart doesn\'t support.',
  'Notes are the most current source of the plan and the barriers. Say who wrote it and when ("Case management · 10/31 08:30").',
  'Flag what changed since yesterday, and put what needs action first.',
];

const stageLabel: Record<DischargeStage, string> = { admission: 'newly admitted', treatment: 'treatment underway', planning: 'early discharge planning', discharge: 'discharge day (order signed)' };

// The research as the model's brief for this tab and stage: the questions the nurse is answering,
// what they rated most and least important here, and what they said
export function researchBrief(context: NurseContext, stage: DischargeStage): string {
  const workflow = workflowOf(context);
  const onSummary = context.activity === 'Summary';
  const topics = Object.keys({ ...importance.overview, ...importance.discharge }) as Topic[];
  const scored = topics.map((topic) => ({ topic, score: topicScore([topic], workflow, stage, onSummary) })).sort((a, b) => b.score - a.score);
  const page = [context.activity, context.subtab].filter(Boolean).join(' › ');
  return [
    `The nurse has ${page} open. ${workflow === 'discharge' ? 'This is discharge navigation' : onSummary ? 'This is the patient overview' : `Lead with what helps on ${page}, then the overview`}: ${taskFlow[workflow]}`,
    `The patient is ${stageLabel[stage]}. ${stageEmphasis[workflow][stage].why}`,
    `What nurses rated most important here, most first: ${scored.filter((item) => item.score >= 2.5).map((item) => item.topic).join(', ')}.`,
    `Rated least important here, so leave out unless something is wrong: ${scored.filter((item) => item.score <= 1).map((item) => item.topic).join(', ')}.`,
    'What they said:',
    ...quotes[workflow].map((quote) => `- ${quote}`),
    'Principles:',
    ...principles.map((principle) => `- ${principle}`),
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
