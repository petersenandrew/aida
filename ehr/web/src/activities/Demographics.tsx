import { InfoField, Panel } from '@app/ui';
import { nameOf, type ViewProps } from '../chartData';
import { formatDay } from '../format';

export function Demographics({ chart, practitioners }: ViewProps) {
  const { patient, encounter } = chart;
  const { demographics: d, profile } = patient;
  const age = Math.floor((new Date(chart.encounter?.startedAt ?? Date.now()).getTime() - new Date(patient.birthDate).getTime()) / 31_557_600_000);
  const fields = (items: [string, string][]) => <div className="demographics">{items.map(([label, value]) => <InfoField key={label} label={label} value={value} />)}</div>;
  return <div className="summary-board demographics-board">
    <Panel title="Patient">{fields([
      ['Legal name', `${patient.name.family}, ${patient.name.given}`], ['Preferred name', d.preferredName], ['MRN', patient.mrn], ['Date of birth', `${formatDay(`${patient.birthDate}T12:00:00`)} (${age} y)`],
      ['Legal sex', { F: 'Female', M: 'Male', X: 'Other' }[patient.sex]], ['Gender identity', d.genderIdentity], ['Marital status', d.maritalStatus], ['Religion', d.religion],
      ['Race', d.race], ['Ethnicity', d.ethnicity], ['Preferred language', profile.language], ['Interpreter needed', d.interpreterNeeded ? 'Yes' : 'No'],
    ])}</Panel>
    <Panel title="Contact">{fields([['Address', d.address], ['Phone', d.phone], ['Email', d.email], ['Employment', d.employer]])}</Panel>
    <Panel title="Emergency contacts">
      <table className="flat-table"><thead><tr><th>NAME</th><th>RELATIONSHIP</th><th>PHONE</th></tr></thead><tbody>{d.emergencyContacts.map((contact) => <tr key={contact.name}><td><strong>{contact.name}</strong></td><td>{contact.relationship}</td><td>{contact.phone}</td></tr>)}</tbody></table>
    </Panel>
    <Panel title="Coverage">{fields([['Primary coverage', profile.primaryCoverage], ['Member ID', d.memberId], ['Secondary coverage', d.secondaryCoverage], ['Guarantor', `${patient.name.family}, ${patient.name.given} (self)`]])}</Panel>
    <Panel title="Care providers and preferences">{fields([
      ['Primary care provider', d.primaryCareProvider], ['Attending (this admission)', nameOf(practitioners, profile.attendingId)], ['Preferred pharmacy', d.preferredPharmacy],
      ['Current location', encounter ? `${profile.location} · ${encounter.room}` : profile.location],
    ])}</Panel>
    <Panel title="Advance care planning">{fields([['Code status', patient.codeStatus], ['Advance directive', d.advanceDirective], ['Legal guardian', profile.legalGuardian], ['COVID-19 vaccine', profile.covidVaccine]])}</Panel>
  </div>;
}
