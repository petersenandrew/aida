import { Phone, RefreshCw, UserMinus, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { initialsOf, nameOf, type ViewProps } from '../chartData';
import { formatDateTime, formatDay } from '../format';
import { EpicSection, EpicToolbar, ToolButton } from './shared';

// The signed-in nurse (see the window title in EhrPage)
const me = 'nurse-a';
const roleOf = (id: string, name: string, attendingId: string) => id === attendingId ? 'Attending' : name.startsWith('Dr.') ? 'Consulting Physician' : /CCM/.test(name) ? 'Case Manager' : /PharmD/.test(name) ? 'Pharmacist' : /PT|OT/.test(name) ? 'Physical Therapist' : /RN/.test(name) ? 'Registered Nurse' : 'Care Team';

export function Teams({ chart, practitioners, subtab }: ViewProps) {
  const [added, setAdded] = useState(false);
  const name = (id: string) => nameOf(practitioners, id);
  if (subtab === 'Care Team') {
    const episodes = chart.episodes.filter((item) => item.status === 'active');
    return <div className="epic-page">
      <EpicToolbar><ToolButton icon={<UserPlus size={14} />} label="Add" /><ToolButton icon={<RefreshCw size={14} className="icon-ok" />} label="Refresh" /></EpicToolbar>
      <div className="epic-stack">
        <EpicSection title="Patient Care Team" accent="orange" icon={<Users size={13} />} editable>
          <table className="epic-history-table"><thead><tr><th>Name</th><th>Relationship</th><th>Specialty</th><th>Start</th><th>Phone</th></tr></thead>
            <tbody>
              <tr><td><strong>{chart.patient.demographics.primaryCareProvider}</strong></td><td>PCP - General</td><td>Primary Care</td><td /><td /></tr>
              {episodes.map((item) => <tr key={item.id}><td><strong>{name(item.providerId)}</strong></td><td>Specialist</td><td>{item.display}</td><td>{formatDay(item.startedAt)}</td><td /></tr>)}
            </tbody></table>
        </EpicSection>
        <EpicSection title="Preferred Pharmacy" accent="teal"><p>{chart.patient.demographics.preferredPharmacy || '—'}</p></EpicSection>
      </div>
    </div>;
  }
  const current = chart.assignments.filter((item) => !item.endedAt);
  const past = chart.assignments.filter((item) => item.endedAt);
  const onTeam = added || current.some((item) => item.practitionerId === me);
  const rows = (items: typeof chart.assignments) => items.map((item) => <tr key={item.id}>
    <td><span className="team-member"><span className="note-avatar">{initialsOf(practitioners, item.practitionerId)}</span><strong>{name(item.practitionerId)}</strong></span></td>
    <td>{roleOf(item.practitionerId, name(item.practitionerId), chart.patient.profile.attendingId)}</td>
    <td>{chart.encounter?.department ?? ''}</td>
    <td>{formatDateTime(item.startedAt)}</td>
    <td>{item.endedAt ? formatDateTime(item.endedAt) : ''}</td>
    <td><button className="icon-button" aria-label={`Contact ${name(item.practitionerId)}`}><Phone size={13} /></button></td>
  </tr>);
  const headers = <thead><tr><th>Name</th><th>Relationship</th><th>Department</th><th>Start</th><th>End</th><th>Contact</th></tr></thead>;
  return <div className="epic-page">
    <EpicToolbar>
      <ToolButton icon={<UserPlus size={14} className="icon-ok" />} label="Add Me" disabled={onTeam} onClick={() => setAdded(true)} />
      <ToolButton icon={<UserMinus size={14} />} label="Remove Me" disabled={!onTeam} onClick={() => setAdded(false)} />
      <ToolButton icon={<UserPlus size={14} />} label="Add" />
      <ToolButton icon={<RefreshCw size={14} className="icon-ok" />} label="Refresh" />
    </EpicToolbar>
    <div className="epic-stack">
      <EpicSection title="Treatment Team" accent="orange" icon={<Users size={13} />}>
        <table className="epic-history-table">{headers}<tbody>{rows(current)}{added && !current.some((item) => item.practitionerId === me) && <tr><td><span className="team-member"><span className="note-avatar">{initialsOf(practitioners, me)}</span><strong>{name(me)}</strong></span></td><td>Registered Nurse</td><td>{chart.encounter?.department ?? ''}</td><td>Now</td><td /><td /></tr>}</tbody></table>
      </EpicSection>
      <EpicSection title="Past Treatment Team" accent="slate" collapsible startCollapsed={past.length === 0}>
        {past.length === 0 ? <p className="muted-text">None.</p> : <table className="epic-history-table">{headers}<tbody>{rows(past)}</tbody></table>}
      </EpicSection>
    </div>
  </div>;
}
