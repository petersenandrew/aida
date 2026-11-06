import { Plus } from 'lucide-react';
import { SummaryBar } from '@app/ui';
import { nameOf, type ViewProps } from '../chartData';
import { formatShort } from '../format';
import { NoteDetail, RecordBrowser, StatusTag } from './shared';

const noteFilters: Record<string, string[] | null> = {
  'All Notes': null, 'H&P': ['H&P'], Progress: ['Progress note'], Consult: ['Consult'], Procedures: ['Procedure note', 'Op note'],
};

export function Notes({ chart, practitioners, subtab, recordId }: ViewProps) {
  const types = noteFilters[subtab] ?? null;
  const rows = chart.notes.filter((note) => !types || types.includes(note.type));
  const unsigned = rows.filter((note) => note.status === 'pended').length;
  return <>
    <SummaryBar label={subtab}>{rows.length} note{rows.length === 1 ? '' : 's'}{unsigned ? ` · ${unsigned} pended` : ''} · newest first</SummaryBar>
    <div className="action-bar action-bar-top"><button className="primary"><Plus size={14} /> New Note</button></div>
    <RecordBrowser key={subtab} rows={rows} initialSelectedId={recordId} empty={`No ${subtab === 'All Notes' ? '' : `${subtab} `}notes`} columns={[
      { label: 'Date', render: (note) => formatShort(note.createdAt) },
      { label: 'Note', render: (note) => <><strong>{note.type}</strong><small>{note.service}</small></> },
      { label: 'Author', render: (note) => nameOf(practitioners, note.authorId) },
      { label: 'Status', render: (note) => <StatusTag status={note.status} /> },
    ]} detail={(note) => <NoteDetail note={note} practitioners={practitioners} />} />
  </>;
}
