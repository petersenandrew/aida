import { BedSingle, HeartPulse, Stethoscope, User } from 'lucide-react';
import { chartNow, flagOf, formatValue, latestByCode, nameOf, vitals, type ViewProps } from '../chartData';
import { EpicSection, Fields } from './shared';

// The right pane's at-a-glance tab: who the patient is, why they're here, latest vitals and problems
export function SidebarSummary({ chart, practitioners }: ViewProps) {
  const { patient, encounter } = chart;
  const birth = new Date(`${patient.birthDate}T00:00:00`);
  const age = new Date().getFullYear() - birth.getFullYear();
  const days = encounter ? Math.floor((chartNow(chart) - new Date(encounter.startedAt).getTime()) / 86_400_000) + 1 : 0;
  const problems = chart.conditions.filter((item) => item.status === 'active');
  const careTeam = chart.assignments.filter((item) => !item.endedAt);
  return <div className="epic-page">
    <div className="epic-stack">
      <EpicSection title="Patient" accent="blue" icon={<User size={14} />}>
        <Fields items={[
          ['Name', `${patient.name.family}, ${patient.name.given}`],
          ['Age / Sex', `${age} y.o. ${patient.sex}`],
          ['DOB', birth.toLocaleDateString()],
          ['MRN', patient.mrn],
          ['Language', patient.profile.language],
          ['Code Status', patient.codeStatus],
          ['Isolation', patient.profile.isolation],
          ['Allergies', patient.allergies.join(', ') || 'None'],
        ]} />
      </EpicSection>
      <EpicSection title="Encounter" accent="teal" icon={<BedSingle size={14} />}>
        <Fields items={[
          ['Unit / Bed', encounter ? `${encounter.department} ${encounter.room}` : '—'],
          ['Admitted', encounter ? `${new Date(encounter.startedAt).toLocaleDateString()} (day ${days})` : '—'],
          ['Reason', encounter?.reason ?? '—'],
          ['Attending', nameOf(practitioners, patient.profile.attendingId)],
          ['Expected Discharge', patient.profile.expectedDischarge],
          ['Care Team', careTeam.map((item) => nameOf(practitioners, item.practitionerId)).join(', ') || '—'],
        ]} />
      </EpicSection>
      <EpicSection title="Latest Vitals" accent="green" icon={<HeartPulse size={14} />}>
        <Fields items={latestByCode(vitals(chart)).map((item) => [item.code.display, <span className={flagOf(item) ? 'text-abnormal' : undefined}>{formatValue(item)} {item.unit} {flagOf(item)}</span>])} />
      </EpicSection>
      <EpicSection title="Active Problems" accent="purple" icon={<Stethoscope size={14} />}>
        {problems.length === 0 ? <p className="muted-text">No active problems.</p> : <ul className="epic-plain-list">{problems.map((item) => <li key={item.id}>{item.display}</li>)}</ul>}
      </EpicSection>
    </div>
  </div>;
}
