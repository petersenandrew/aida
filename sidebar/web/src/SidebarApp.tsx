import { useEffect, useState } from 'react';
import type { PatientChart, Practitioner } from '@app/contracts';
import { EmptyState, InfoField, Panel } from '@app/ui';

type SidebarContext = { chart: PatientChart; practitioners: Practitioner[] };

// The EHR launches the sidebar with the patient in context, e.g. /?patientId=pt-001.
const patientId = new URLSearchParams(window.location.search).get('patientId');

export function SidebarApp() {
  const [context, setContext] = useState<SidebarContext | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!patientId) return;
    fetch(`/api/sidebar/patients/${encodeURIComponent(patientId)}/context`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        return response.json() as Promise<SidebarContext>;
      })
      .then(setContext)
      .catch((reason: Error) => setError(reason.message));
  }, []);

  if (!patientId) return <EmptyState icon="✦" title="No patient in context" detail="Open the sidebar from a patient chart." />;
  if (error) return <EmptyState icon="!" title="Unable to load patient context" detail={error} />;
  if (!context) return <EmptyState icon="…" title="Loading patient context" />;

  const { patient, encounter } = context.chart;
  return <main className="sidebar-app">
    <Panel title="Patient in context">
      <InfoField label="Patient" value={`${patient.name.family}, ${patient.name.given}`} />
      <InfoField label="MRN" value={patient.mrn} />
      <InfoField label="Encounter" value={encounter ? `${encounter.type} · ${encounter.room}` : '—'} />
    </Panel>
    <EmptyState icon="✦" title="Your sidebar tool" detail="AI features will appear here." />
  </main>;
}
