import { Check, Plus, X } from 'lucide-react';

export function PickerDialog({ id, title, description, items, selectedItems, selectedHint = 'Selected', unselectedHint = 'Add', onSelect, onClose }: {
  id: string;
  title: string;
  description: string;
  items: string[];
  selectedItems: string[];
  selectedHint?: string;
  unselectedHint?: string;
  onSelect: (item: string) => void;
  onClose: () => void;
}) {
  return <div className="picker-dialog-backdrop" role="presentation" onClick={onClose}>
    <section className="picker-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onClick={(event) => event.stopPropagation()}>
      <header className="picker-dialog-header">
        <div><h2 id={`${id}-title`}>{title}</h2><p>{description}</p></div>
        <button onClick={onClose} aria-label={`Close ${title} dialog`}><X size={18} /></button>
      </header>
      <div className="picker-dialog-list">{items.map((item) => {
        const selected = selectedItems.includes(item);
        return <button key={item} className={selected ? 'picker-dialog-item selected' : 'picker-dialog-item'} onClick={() => onSelect(item)}>
          <span className="picker-dialog-check">{selected ? <Check size={14} /> : <Plus size={14} />}</span><span>{item}</span><small>{selected ? selectedHint : unselectedHint}</small>
        </button>;
      })}</div>
    </section>
  </div>;
}
