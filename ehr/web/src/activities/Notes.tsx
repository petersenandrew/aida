import { ArrowLeft, Binoculars, ChevronsUp, Copy, FilePen, FilePlus2, Filter, Forward, ListOrdered, PenLine, Printer, RefreshCw, RotateCcw, Signature, Trash2, Wrench, ZoomIn, ZoomOut, BookOpen, Sparkle, ChevronDown, ChevronsDown, ArrowDownWideNarrow } from 'lucide-react';
import { useState } from 'react';
import type { Note } from '@app/contracts';
import { groupBy, initialsOf, nameOf, type ViewProps } from '../chartData';
import { formatDay, formatTime } from '../format';
import { EpicToolbar, NoteText, ToolButton } from './shared';

// Which note types each sub-tab shows; Incomplete is unsigned notes of any type
const noteFilters: Record<string, RegExp | null> = {
  'All Notes': null, 'H&P': /^H&P$/, Progress: /^Progress/, Nursing: /^(Nursing|Handoff)/, Procedures: /^(Procedure|Op) note/, Consults: /^Consult/,
  'TRNS/DC Sum': /^(Discharge summary|Transfer)/, 'Allied Health': /^(Therapy|Pharmacy|Care coordination|Nutrition|Social work|Wound care|Diabetes education)/, 'ED Notes': /^ED /, 'Care Plan': /^Care plan/, ACP: /^(ACP|Advance care)/, Incomplete: null,
};
const monthOf = (stamp: string) => new Date(stamp).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const shortStamp = (stamp: string) => `${formatDay(stamp).slice(0, 6)}${stamp.slice(2, 4)} ${formatTime(stamp).replace(':', '')}`;
const roleOf = (name: string) => name.startsWith('Dr.') ? '*PHYSICIAN' : /PharmD/.test(name) ? '.PHARMACIST' : /CCM/.test(name) ? 'CASE MANAGER' : /PT|OT/.test(name) ? 'THERAPIST' : /RN/.test(name) ? 'REGISTERED NURSE' : '';
const fileTime = (note: Note) => note.createdAt.slice(0, 16);

export function Notes({ chart, practitioners, subtab, recordId }: ViewProps) {
  const [sort, setSort] = useState<'Date' | 'Note Type'>('Date');
  const [selectedId, setSelectedId] = useState<string | null>(recordId ?? null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [read, setRead] = useState<string[]>([]);
  const filter = noteFilters[subtab];
  const rows = chart.notes
    .filter((note) => subtab === 'Incomplete' ? note.status === 'pended' : !filter || filter.test(note.type))
    .sort((a, b) => sort === 'Date' ? b.createdAt.localeCompare(a.createdAt) : a.type.localeCompare(b.type) || b.createdAt.localeCompare(a.createdAt));
  const selected = rows.find((note) => note.id === selectedId) ?? rows[0];
  const name = (id: string) => nameOf(practitioners, id);
  const open = (note: Note) => { setSelectedId(note.id); setRead((items) => [...items, note.id]); };
  return <div className="notes-activity">
    <EpicToolbar>
      <ToolButton icon={<FilePlus2 size={14} className="icon-ok" />} label="New Note" />
      <ToolButton icon={<FilePen size={14} />} label="Create in NoteWriter" disabled />
      <ToolButton icon={<Signature size={14} />} label="Cosign Note" disabled />
      <ToolButton icon={<ListOrdered size={14} />} label="Legend" />
      <ToolButton icon={<Filter size={14} />} label="Filter" />
      <ToolButton icon={<ArrowLeft size={14} />} label="My Last Note" disabled />
      <ToolButton icon={<Sparkle size={14} />} label="Mark All as Not New" onClick={() => setRead([])} />
      <ToolButton icon={<RefreshCw size={14} className="icon-ok" />} label="Refresh" />
      <ToolButton icon={<RotateCcw size={14} />} label="Reset Notes Activity Cache" />
    </EpicToolbar>
    <div className="notes-status"><strong>Number of notes shown: {rows.length} out of {rows.length}. All loaded.</strong>{rows.some((note) => !read.includes(note.id)) && <span className="notes-banner">✲ There are new updates. <button className="epic-link" onClick={() => setSort('Date')}>Sort by new notes</button></span>}</div>
    <div className="notes-body">
      <div className="notes-list">
        <div className="notes-sort">Sort: {(['Date', 'Note Type'] as const).map((item) => <button key={item} className={sort === item ? 'sort-chip sort-on' : 'sort-chip'} onClick={() => setSort(item)}>{item}</button>)}<button className="sort-chip">More <ChevronDown size={11} /></button>
          <span className="toolbar-spacer" /><button className="icon-button" aria-label="Sort direction"><ArrowDownWideNarrow size={13} /></button><button className="icon-button" aria-label="Collapse all" onClick={() => setCollapsed(groupBy(rows, (note) => monthOf(note.createdAt)).map(([month]) => month))}><ChevronsUp size={13} /></button><button className="icon-button" aria-label="Settings"><Wrench size={13} /></button></div>
        {rows.length === 0 ? <p className="muted-text cr-empty">No notes.</p> : groupBy(rows, (note) => sort === 'Date' ? monthOf(note.createdAt) : note.type).map(([group, notes]) => <section key={group}>
          <button className="notes-month" onClick={() => setCollapsed((items) => items.includes(group) ? items.filter((item) => item !== group) : [...items, group])}>{group}{collapsed.includes(group) ? <ChevronsDown size={13} /> : <ChevronsUp size={13} />}</button>
          {!collapsed.includes(group) && notes.map((note) => {
            const author = name(note.authorId);
            const unread = !read.includes(note.id);
            return <button key={note.id} className={`note-card${note === selected ? ' note-selected' : ''}${unread ? ' note-new' : ''}`} onClick={() => open(note)}>
              <span className="note-avatar">{initialsOf(practitioners, note.authorId)}</span>
              <span className="note-card-text">
                <span className="note-line"><strong>{author}</strong><em>{note.type}</em></span>
                <span className="note-line"><span>{roleOf(author)}</span><span>Date of Service: {shortStamp(note.createdAt)}</span></span>
                <span className="note-line"><span>{note.service.toUpperCase()}</span><span>File Time: {shortStamp(fileTime(note))}</span></span>
                <span className="note-line"><span /><span>{note.status === 'signed' ? 'Signed' : 'Incomplete'}</span></span>
              </span>
            </button>;
          })}
        </section>)}
      </div>
      <div className="notes-viewer">
        <EpicToolbar>
          <ToolButton icon={<PenLine size={14} />} label="Addendum" disabled={!selected || selected.status !== 'signed'} />
          <ToolButton icon={<Copy size={14} />} label="Copy" />
          <ToolButton icon={<Signature size={14} />} label="Cosign" disabled />
          <ToolButton icon={<BookOpen size={14} />} label="Attest" disabled />
          <ToolButton icon={<Trash2 size={14} />} label="Delete" disabled={!selected || selected.status === 'signed'} />
          <ToolButton icon={<Signature size={14} />} label="Sign" disabled={!selected || selected.status === 'signed'} />
          <ToolButton icon={<Forward size={14} />} label="Route" />
        </EpicToolbar>
        <div className="viewer-nav"><button className="icon-button" aria-label="Back"><ArrowLeft size={14} /></button><span className="toolbar-spacer" /><button className="icon-button" aria-label="Find"><Binoculars size={14} /></button><button className="icon-button" aria-label="Print"><Printer size={14} /></button><button className="icon-button" aria-label="Copy"><Copy size={14} /></button><span className="toolbar-spacer" /><button className="icon-button" aria-label="Zoom out"><ZoomOut size={14} /></button><button className="icon-button" aria-label="Zoom in"><ZoomIn size={14} /></button></div>
        {selected ? <article className="note-document">
          <header className="note-header">
            <span className="note-avatar note-avatar-lg">{initialsOf(practitioners, selected.authorId)}</span>
            <div><strong>{name(selected.authorId)}</strong><span>{roleOf(name(selected.authorId))}</span><span>Specialty: {selected.service.toUpperCase()}</span></div>
            <div><strong>{selected.type}</strong><span>{selected.status === 'signed' ? 'Signed' : 'Incomplete'}</span></div>
            <div><span>Encounter Date: {formatDay(selected.createdAt)}</span></div>
          </header>
          {chart.encounter && <p className="note-related">Related encounter: {chart.encounter.type} from {formatDay(chart.encounter.startedAt)} in {chart.encounter.department}</p>}
          <NoteText text={selected.text} />
          <p className="note-revision">Revision History <ChevronsDown size={13} /></p>
        </article> : <p className="muted-text cr-empty">Select a note.</p>}
      </div>
    </div>
  </div>;
}
