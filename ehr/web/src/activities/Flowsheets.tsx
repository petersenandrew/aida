import { BarChart3, Clock, ListPlus, PlusSquare, RefreshCw, Rows3, Search } from 'lucide-react';
import { useState } from 'react';
import type { PatientChart } from '@app/contracts';
import { flagOf, formatValue, initialsOf, nameOf, vitals, type ViewProps } from '../chartData';
import { formatMonthDay, formatTime } from '../format';
import { EpicToolbar, TimeGrid, ToolButton, oldestFirst, type GridCell, type GridSection } from './shared';

type Cells = Record<string, GridCell>;
type RowSpec = { label: string; detail?: string; cells?: (chart: PatientChart, practitioners: Map<string, string>) => Cells };
type GroupSpec = { title: string; rows: RowSpec[] };
type Template = (chart: PatientChart) => GroupSpec[];

const vital = (code: string): RowSpec['cells'] => (chart, practitioners) => Object.fromEntries(vitals(chart).filter((item) => item.code.code === code).map((item) => [item.effectiveAt, { text: formatValue(item), flag: flagOf(item), title: `Filed by ${nameOf(practitioners, item.performerId)}` }]));
const bloodPressure: RowSpec['cells'] = (chart) => Object.fromEntries(vitals(chart).filter((item) => item.code.code === 'systolic-bp').map((item) => {
  const dia = vitals(chart).find((other) => other.code.code === 'diastolic-bp' && other.effectiveAt === item.effectiveAt);
  return [item.effectiveAt, { text: `${item.value}/${dia?.value ?? ''}`, flag: flagOf(item) || (dia ? flagOf(dia) : '') }];
}));
const meanPressure: RowSpec['cells'] = (chart) => Object.fromEntries(vitals(chart).filter((item) => item.code.code === 'systolic-bp').flatMap((item) => {
  const dia = vitals(chart).find((other) => other.code.code === 'diastolic-bp' && other.effectiveAt === item.effectiveAt);
  return dia ? [[item.effectiveAt, { text: String(Math.round((item.value + 2 * dia.value) / 3)) }]] : [];
}));
const assessed = (pattern: RegExp): RowSpec['cells'] => (chart, practitioners) => Object.fromEntries(chart.assessments.filter((item) => pattern.test(item.group)).map((item) => [item.recordedAt, { text: item.finding, abnormal: item.abnormal, title: `${item.abnormal ? 'Exception to WDL' : 'WDL'} · ${nameOf(practitioners, item.performerId)}` }]));
const intakeOutput = (direction: 'intake' | 'output', type: string): RowSpec['cells'] => (chart) => Object.fromEntries(chart.intakeOutput.filter((item) => item.direction === direction && item.type === type).map((item) => [item.recordedAt, { text: String(item.volumeMl) }]));
// Rows without their own source show documentation filed under the row's name (e.g. "O2 Device")
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const blank = (...labels: string[]): RowSpec[] => labels.map((label) => ({ label, cells: assessed(new RegExp(`^${escape(label)}$`, 'i')) }));

// Rows per flowsheet, in Epic's group order. Rows nobody has documented stay empty.
const templates: Record<string, Template> = {
  Vitals: () => [
    { title: 'Vital Signs', rows: [{ label: 'Temp', detail: '°F', cells: vital('temperature') }, ...blank('Temp Source'), { label: 'Heart Rate', cells: vital('heart-rate') }, ...blank('Heart Rate Source'), { label: 'Resp', cells: vital('resp-rate') }, { label: 'BP', detail: 'mmHg', cells: bloodPressure }, { label: 'MAP', detail: 'mmHg', cells: meanPressure }, ...blank('BP Location', 'BP Method', 'Patient Position')] },
    { title: 'Oxygen Therapy', rows: [{ label: 'SpO2', detail: '%', cells: vital('oxygen-sat') }, ...blank('O2 Device'), { label: 'O2 Flow Rate', detail: 'L/min', cells: vital('o2-flow') }, ...blank('FiO2 (%)')] },
    { title: 'Height and Weight', rows: [...blank('Height'), { label: 'Weight', detail: 'kg', cells: vital('weight') }, ...blank('Weight Method', 'BMI (Calculated)')] },
  ],
  'Shift Assessment': () => [
    { title: 'Neurological', rows: [{ label: 'Neuro (WDL)', cells: assessed(/^neurological/i) }, ...blank('Level of Consciousness', 'Orientation', 'Delirium Screen (CAM)', 'Speech', 'Pupils')] },
    { title: 'Cardiovascular', rows: [{ label: 'Cardiac (WDL)', cells: assessed(/^cardiac/i) }, { label: 'Edema', cells: assessed(/^edema/i) }, ...blank('Heart Rhythm', 'Capillary Refill', 'Peripheral Pulses')] },
    { title: 'Respiratory', rows: [{ label: 'Respiratory (WDL)', cells: assessed(/^respiratory/i) }, ...blank('Breath Sounds', 'Cough', 'Respiratory Effort', 'Incentive Spirometer')] },
    { title: 'Gastrointestinal', rows: [{ label: 'GI (WDL)', cells: assessed(/^gastro/i) }, ...blank('Bowel Sounds', 'Abdomen', 'Last BM')] },
    { title: 'Genitourinary', rows: [{ label: 'GU (WDL)', cells: assessed(/^genito/i) }, ...blank('Urine Color', 'Voiding Pattern')] },
    { title: 'Skin', rows: [{ label: 'Skin (WDL)', cells: assessed(/^skin$/i) }, { label: 'Incision', cells: assessed(/^incision/i) }, ...blank('Wound', 'Skin Color', 'Skin Temperature', 'Skin Integrity')] },
    { title: 'Musculoskeletal', rows: [{ label: 'Mobility', cells: assessed(/^mobility/i) }, ...blank('Neurovascular Check', 'Hip Precautions', 'Offloading', 'Gait', 'Range of Motion')] },
    { title: 'Psychosocial', rows: [{ label: 'Psychosocial (WDL)', cells: assessed(/^psychosocial/i) }, ...blank('Behavior', 'Mood/Affect', 'Coping')] },
  ],
  'Intake/Output': (chart) => {
    const types = (direction: 'intake' | 'output', defaults: string[]) => [...new Set([...defaults, ...chart.intakeOutput.filter((item) => item.direction === direction).map((item) => item.type)])];
    return [
      { title: 'Intake', rows: types('intake', ['PO', 'IV', 'IV Piggyback', 'Tube Feeding']).map((type) => ({ label: type, detail: 'mL', cells: intakeOutput('intake', type) })) },
      { title: 'Output', rows: types('output', ['Urine', 'Emesis', 'Stool']).map((type) => ({ label: type, detail: 'mL', cells: intakeOutput('output', type) })) },
    ];
  },
  LDA: (chart) => chart.ldas.filter((lda) => !lda.removedAt).map((lda) => ({
    title: `${lda.type} — ${lda.site}`,
    rows: [{ label: 'Assessment', cells: (_chart, practitioners) => Object.fromEntries(lda.assessments.map((item) => [item.recordedAt, { text: item.finding, title: nameOf(practitioners, item.performerId) }])) }, ...blank(/PICC/i.test(lda.type) ? 'PICC Site' : 'Site Assessment', 'Dressing Status', 'Line Status', 'Interventions')],
  })),
  Pain: () => [
    { title: 'Pain Assessment', rows: [{ label: '0-10 Pain Score', cells: vital('pain') }, { label: 'Pain Assessment', cells: assessed(/^pain/i) }, ...blank('Pain Location', 'Pain Quality', 'Pain Frequency', 'Pain Intervention(s)', 'Response to Interventions')] },
    { title: 'Sedation', rows: [{ label: 'POSS', cells: assessed(/sedation|poss/i) }, ...blank('RASS')] },
  ],
  Safety: () => [
    { title: 'Fall Risk', rows: [{ label: 'Morse Fall Score', cells: assessed(/^fall risk/i) }, ...blank('Fall Precautions', 'Bed Alarm', 'Non-skid Footwear')] },
    { title: 'Skin Risk', rows: [{ label: 'Braden Score', cells: assessed(/braden/i) }, ...blank('Pressure Injury Prevention', 'Turned/Repositioned')] },
    { title: 'Isolation', rows: blank('Contact Precautions') },
    { title: 'Restraints', rows: blank('Restraint Type', 'Order Verified', 'Circulation/Skin Check', 'Release/ROM') },
    { title: 'Safety Checks', rows: blank('Bed Low and Locked', 'Call Light Within Reach', 'Side Rails', 'Hourly Rounding') },
  ],
  ADLs: () => [
    { title: 'Hygiene', rows: blank('Bathing', 'Oral Care', 'Linen Change', 'Peri Care') },
    { title: 'Activity', rows: [{ label: 'Activity Level', cells: assessed(/^mobility/i) }, ...blank('Ambulation Distance (ft)', 'Assistance Level', 'Assistive Device', 'Repositioned')] },
    { title: 'Nutrition', rows: blank('Diet Tolerance', '% Meal Eaten', 'Feeding Assistance') },
    { title: 'Sleep', rows: blank('Sleep Pattern', 'Hours Slept') },
  ],
  Education: () => [
    { title: 'Learning Assessment', rows: blank('Primary Learner', 'Readiness to Learn', 'Barriers to Learning', 'Preferred Learning Method') },
    { title: 'Education', rows: [{ label: 'Topic / Content', cells: assessed(/^education$/i) }, ...blank('Method', 'Learner Response', 'Teach-back')] },
  ],
};

// Flowsheet activity: group list on the left (uncheck to hide), the documentation grid on the right
export function Flowsheets({ chart, practitioners, subtab }: ViewProps) {
  const [hidden, setHidden] = useState<string[]>([]);
  const groups = (templates[subtab] ?? templates.Vitals)(chart);
  const filled = groups.map((group) => ({ title: group.title, rows: group.rows.map((row, index) => ({ key: `${group.title}-${index}`, label: row.label, detail: row.detail, cells: row.cells?.(chart, practitioners) ?? {} })) }));
  const visible: GridSection[] = filled.filter((group) => !hidden.includes(group.title));
  const stamps = oldestFirst(visible.flatMap((group) => group.rows.flatMap((row) => Object.keys(row.cells))));
  const filedBy = (stamp: string) => {
    const performer = vitals(chart).find((item) => item.effectiveAt === stamp)?.performerId ?? chart.assessments.find((item) => item.recordedAt === stamp)?.performerId ?? chart.intakeOutput.find((item) => item.recordedAt === stamp)?.performerId;
    return performer ? initialsOf(practitioners, performer) : '';
  };
  const toggle = (title: string) => setHidden((items) => items.includes(title) ? items.filter((item) => item !== title) : [...items, title]);
  return <div className="flowsheet-activity">
    <EpicToolbar>
      <ToolButton icon={<ListPlus size={14} />} label="Add Rows" />
      <ToolButton icon={<PlusSquare size={14} />} label="Add Col" />
      <ToolButton icon={<Clock size={14} />} label="Insert Col" />
      <ToolButton icon={<Rows3 size={14} />} label="Last Filed" />
      <ToolButton icon={<BarChart3 size={14} />} label="Graph" />
      <span className="toolbar-spacer" />
      <label className="report-search"><input placeholder="Find row" aria-label="Find row" /><Search size={13} /></label>
      <ToolButton icon={<RefreshCw size={14} className="icon-ok" />} label="Refresh" />
    </EpicToolbar>
    <div className="flowsheet-layout">
      <nav className="flowsheet-groups" aria-label={`${subtab} groups`}>
        {filled.length === 0 ? <p className="muted-text">No active {subtab === 'LDA' ? 'lines, drains or airways' : 'groups'}.</p> : filled.map((group) => <label key={group.title}><input type="checkbox" checked={!hidden.includes(group.title)} onChange={() => toggle(group.title)} />{group.title}</label>)}
      </nav>
      <TimeGrid key={subtab} rowHeader={subtab} wrap={subtab === 'Shift Assessment' || subtab === 'LDA'} keepEmpty columns={stamps.map((stamp) => ({ key: stamp, label: <><span>{formatMonthDay(stamp)}</span><strong>{formatTime(stamp)}</strong><small>{filedBy(stamp)}</small></> }))} sections={visible} />
    </div>
  </div>;
}
