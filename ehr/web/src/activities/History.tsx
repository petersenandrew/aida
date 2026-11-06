import { Check, Cigarette, HeartPulse, Scissors, Users, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { PatientChart } from '@app/contracts';
import type { ViewProps } from '../chartData';
import { EpicSection, EpicToolbar, Fields, ToolButton } from './shared';

// History entries are free text; a trailing "(date)" becomes the Date column
const dated = (text: string) => {
  const match = text.match(/^(.*?)\s*\(([^()]*\d{4}[^()]*)\)\s*$/);
  return match ? { name: match[1], date: match[2] } : { name: text, date: '' };
};
const social = (chart: PatientChart, pattern: RegExp) => chart.patient.history.social.filter((line) => pattern.test(line));
const tobacco = /smok|tobacco|cigar|vap|pack/i;
const alcohol = /alcohol|drink|beer|wine/i;
const drugs = /drug|marijuana|cannabis|substance/i;
const sexual = /sexual/i;

export function HistoryTable({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return <table className="epic-history-table">
    <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.length === 0 ? <tr><td colSpan={headers.length} className="muted-text">No pertinent history.</td></tr> : rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
  </table>;
}

export function MedicalHistory({ chart }: { chart: PatientChart }) {
  return <><h4 className="epic-subhead">Past Medical History</h4><HistoryTable headers={['Diagnosis', 'Date', 'Comments']} rows={chart.patient.history.medical.map((line) => { const item = dated(line); return [item.name, item.date, '']; })} /></>;
}
export function SurgicalHistory({ chart }: { chart: PatientChart }) {
  return <><h4 className="epic-subhead">Past Surgical History</h4><HistoryTable headers={['Procedure', 'Laterality', 'Date', 'Comments']} rows={chart.patient.history.surgical.map((line) => { const item = dated(line); return [item.name, /right/i.test(item.name) ? 'Right' : /left/i.test(item.name) ? 'Left' : 'N/A', item.date, '']; })} /></>;
}
export function FamilyHistory({ chart }: { chart: PatientChart }) {
  return <><h4 className="epic-subhead">Family History</h4><HistoryTable headers={['Relation', 'Problem', 'Comments']} rows={chart.patient.history.family.map((line) => { const [relation, ...rest] = line.split(':'); return rest.length ? [relation, rest.join(':').trim(), ''] : ['', line, '']; })} /></>;
}
// Tobacco, alcohol and drug use in Epic's label-over-value layout
export function SubstanceHistory({ chart, includeSexual = false }: { chart: PatientChart; includeSexual?: boolean }) {
  const first = (pattern: RegExp) => social(chart, pattern)[0] ?? 'Not Asked';
  return <>
    <h4 className="epic-subhead">Tobacco History</h4>
    <Fields items={[['Smoking Status', first(tobacco)], ['Smoking Frequency', ''], ['Smoking Tobacco Type', ''], ['Smokeless Tobacco Use', 'Never']]} />
    <h4 className="epic-subhead">Alcohol History</h4>
    <Fields items={[['Alcohol Use Status', first(alcohol)], ['Drinks per Week', '']]} />
    <h4 className="epic-subhead">Drug Use</h4>
    <Fields items={[['Drug Use Status', first(drugs)], ['Types', '']]} />
    {includeSexual && <><h4 className="epic-subhead">Sexual Activity</h4><Fields items={[['Sexually Active', social(chart, sexual)[0] ?? 'Not Asked'], ['Birth Control/Protection', ''], ['Partners', '']]} /></>}
  </>;
}
export function AdlHistory() {
  return <><h4 className="epic-subhead">Activities of Daily Living</h4><Fields items={[['Bathing', ''], ['Dressing', ''], ['Feeding', ''], ['Toileting', ''], ['Ambulation', ''], ['Assistive Device', '']]} /></>;
}

const tabs: Record<string, { title: string; icon: LucideIcon; body: (chart: PatientChart) => ReactNode }> = {
  Medical: { title: 'Medical History', icon: HeartPulse, body: (chart) => <MedicalHistory chart={chart} /> },
  Surgical: { title: 'Surgical History', icon: Scissors, body: (chart) => <SurgicalHistory chart={chart} /> },
  Family: { title: 'Family History', icon: Users, body: (chart) => <FamilyHistory chart={chart} /> },
  'Substance & Sexual Activity': { title: 'Substance & Sexual Activity', icon: Cigarette, body: (chart) => <><SubstanceHistory chart={chart} includeSexual /><AdlHistory /></> },
  Socioeconomic: { title: 'Socioeconomic History', icon: Users, body: (chart) => <Fields items={[['Marital Status', chart.patient.demographics.maritalStatus], ['Spouse Name', ''], ['Number of Children', ''], ['Years of Education', ''], ['Highest Education Level', ''], ['Occupation', chart.patient.demographics.employer], ['Preferred Language', chart.patient.profile.language], ['Interpreter Needed', chart.patient.demographics.interpreterNeeded ? 'Yes' : 'No'], ['Ethnicity', chart.patient.demographics.ethnicity], ['Race', chart.patient.demographics.race]]} /> },
  'Social Documentation': { title: 'Social Documentation', icon: Users, body: (chart) => <ul className="epic-plain-list">{chart.patient.history.social.map((line) => <li key={line}>{line}</li>)}</ul> },
};

// History activity: one section per sub-tab, with Epic's "Mark as Reviewed" in the toolbar
export function History({ chart, subtab }: ViewProps) {
  const [reviewed, setReviewed] = useState(false);
  const tab = tabs[subtab] ?? tabs.Medical;
  return <div className="epic-page">
    <EpicToolbar>
      <ToolButton icon={<Check size={14} />} label={reviewed ? 'Reviewed' : 'Mark as Reviewed'} pressed={reviewed} onClick={() => setReviewed(!reviewed)} />
      <span className="toolbar-note">{reviewed ? 'History reviewed this encounter' : 'Not reviewed this encounter'}</span>
    </EpicToolbar>
    <div className="epic-stack">
      <EpicSection title={tab.title} accent="magenta" icon={<tab.icon size={14} />} editable>{tab.body(chart)}</EpicSection>
    </div>
  </div>;
}
