import type { NurseContext } from '@app/contracts';
import type { DischargeStage, Workflow } from '@app/contracts/sidebar';

// The co-design information needs from the design team's Rules (docs/sidebar-rules.md): the Value
// column of Data Analysis - Patient Overview and Data Analysis - Discharge Navigation. Value is
// internal retrieval priority, never shown and not a clinical risk score. Value 2 and up is what the
// sidebar covers at first; below 2 is offered under Add Card.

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

export const value: Record<Workflow, Partial<Record<Topic, number>>> = {
  overview: {
    // "Progress notes of MDs and discharge mile markers" was one card, Value 3
    'Medical history': 3, 'MD progress notes': 3, 'Discharge milestones': 3, 'Code status': 3, 'Team following patient': 3, 'Admission date': 3,
    'Reason for admission': 2.5, 'Vital signs': 2.5, 'Lab results': 2.5, 'Imaging & test results': 2.5, 'Recent changes in condition': 2.5,
    'Treatments & procedures': 2.5, 'Treatment progress': 2.5, 'Pending tests & results': 2.5,
    'Primary diagnosis': 2, 'Current symptoms': 2, 'Risk factors & safety alerts': 2, 'Isolation status': 2,
    Allergies: 1.5, 'Current medications': 1.5, 'Home care needs': 1.5, 'Discharge medications': 1.5, 'Follow-up appointments': 1.5,
    'After visit summary': 1.5, 'Self-care instructions': 1.5,
    'Patient demographics': 1, 'Medication changes': 1, 'Warning signs & when to seek help': 1, 'Caregiver & family support': 1, 'Active orders': 1,
    'Care plan': 0.5,
  },
  discharge: {
    'Treatments & procedures': 3, 'Treatment progress': 3, 'Estimated discharge date': 3, 'Discharge order present': 3, 'Discharge plan': 3,
    'DME delivered': 3, 'Outpatient care established': 3,
    'Imaging & test results': 2.5, 'Pending tests & results': 2.5,
    // "After visit summary" here is the specific bundle (medications, education, follow-up, warning signs), Value 2
    'Vital signs': 2, 'Lines, drains & airways': 2, 'Skin check': 2, 'After visit summary': 2, 'Patient belongings': 2,
    'Patient demographics': 1.5, 'Reason for admission': 1.5, 'Lab results': 1.5, 'Risk factors & safety alerts': 1.5, 'Current medications': 1.5,
    'Medication changes': 1.5, 'Home care needs': 1.5, 'Discharge medications': 1.5, 'Follow-up appointments': 1.5,
    'Warning signs & when to seek help': 1.5, 'Self-care instructions': 1.5, 'Caregiver & family support': 1.5,
    'Medical history': 1, 'Current symptoms': 1, 'Recent changes in condition': 1,
    'Primary diagnosis': 0.5, Allergies: 0.5, 'Care plan': 0.5,
  },
};

const topicsOf = (workflow: Workflow, keep: (score: number) => boolean) => (Object.entries(value[workflow]) as [Topic, number][]).filter(([, score]) => keep(score)).sort((a, b) => b[1] - a[1]).map(([topic]) => topic);
// What the sidebar searches for at first, highest Value first
export const initialTopics = (workflow: Workflow) => topicsOf(workflow, (score) => score >= 2);
// The Add Card list, before checking what the chart has
export const optionalTopics = (workflow: Workflow) => topicsOf(workflow, (score) => score < 2);

// The Rules' composer priorities: the stage sets baseline priorities, the open tab promotes what is
// directly relevant to it
export const stagePriorities: Record<DischargeStage, string> = {
  admitted: 'admission safety and workup',
  treating: 'treatment response, trends and open orders',
  planning: 'discharge preparation',
  ready: 'the documented remaining discharge steps',
};

// How each stage shifts emphasis in the offline fallback's ranking, from the co-design scenario
// activities. Raised topics count one point more, lowered ones one less.
type Emphasis = { raise: Topic[]; lower: Topic[] };
const stageEmphasis: Record<Workflow, Record<DischargeStage, Emphasis>> = {
  overview: {
    admitted: { raise: ['Pending tests & results', 'Reason for admission', 'Code status', 'Risk factors & safety alerts'], lower: ['Recent changes in condition', 'Discharge milestones'] },
    treating: { raise: ['Recent changes in condition', 'Imaging & test results', 'MD progress notes', 'Treatment progress'], lower: ['Pending tests & results', 'Admission date'] },
    planning: { raise: ['Recent changes in condition', 'Estimated discharge date', 'Discharge plan', 'MD progress notes'], lower: ['Admission date', 'Reason for admission'] },
    ready: { raise: ['Discharge milestones', 'Discharge order present', 'Medication changes', 'Follow-up appointments'], lower: ['Pending tests & results', 'Treatment progress', 'Admission date'] },
  },
  discharge: {
    admitted: { raise: ['Recent changes in condition', 'Pending tests & results', 'Home care needs'], lower: ['Patient belongings', 'Skin check', 'After visit summary'] },
    treating: { raise: ['Recent changes in condition', 'Pending tests & results', 'Treatment progress'], lower: ['Patient belongings', 'Skin check', 'After visit summary'] },
    planning: { raise: ['Recent changes in condition', 'Pending tests & results', 'Discharge plan', 'DME delivered', 'Outpatient care established'], lower: ['Patient belongings', 'Skin check', 'Lines, drains & airways'] },
    ready: { raise: ['Patient demographics', 'Follow-up appointments', 'After visit summary', 'Lines, drains & airways', 'Patient belongings', 'Skin check'], lower: ['Treatment progress', 'Treatments & procedures', 'Pending tests & results'] },
  },
};

// The model's brief: the information context, its initial topics, the open tab and the stage
export function researchBrief(workflow: Workflow, tab: NurseContext, stage: DischargeStage): string {
  const page = [tab.activity, tab.subtab].filter(Boolean).join(' › ');
  return [
    `Information context: ${workflow === 'discharge' ? 'Discharge Navigation' : 'Patient Overview'}.`,
    `Search the chart for these information needs, most important first, and cover what this chart has: ${initialTopics(workflow).join('; ')}.`,
    `The nurse has ${page} open: promote information directly relevant to what that tab shows, without dropping important safety information.`,
    `Care stage: ${stage}. It prioritizes ${stagePriorities[stage]}.`,
    // The server adds the EHR's discharge checklist itself in this context (composeView.ts)
    ...(workflow === 'discharge' ? ['The discharge checklist is added from the EHR as its own card: don\'t write a checklist card, and don\'t repeat its tasks elsewhere.'] : []),
  ].join('\n');
}

// How much a card's topics matter in this context and stage, for the offline fallback's ranking
export function topicScore(topics: Topic[], workflow: Workflow, stage: DischargeStage): number {
  if (topics.length === 0) return 1;
  const { raise, lower } = stageEmphasis[workflow][stage];
  return Math.max(...topics.map((topic) => (value[workflow][topic] ?? 0) + (raise.includes(topic) ? 1 : 0) - (lower.includes(topic) ? 1 : 0)));
}
