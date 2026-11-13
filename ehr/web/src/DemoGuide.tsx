import { ArrowLeft, ArrowRight, X } from 'lucide-react';

export type DemoStep = 'patient' | 'summary' | 'discharge';

const steps: { id: DemoStep; title: string; detail: string }[] = [
  { id: 'patient', title: 'Open a patient', detail: 'Pick a patient from the list to open their chart.' },
  { id: 'summary', title: 'Review the Summary', detail: 'The Summary shows the patient at a glance: overview, SBAR and the discharge checklist.' },
  { id: 'discharge', title: 'Plan the discharge', detail: 'The Discharge navigator brings together discharge status, orders, instructions and the summary.' },
];

// The demo's coach card: which step we're on, with buttons to move between steps or leave the demo
export function DemoGuide({ step, onBack, onNext, onExit }: { step: DemoStep; onBack?: () => void; onNext?: () => void; onExit: () => void }) {
  const index = steps.findIndex((item) => item.id === step);
  const current = steps[index];
  return <div className="demo-guide" role="dialog" aria-label="Demo guide">
    <div className="demo-guide-header"><span>Demo · Step {index + 1} of {steps.length}</span><button className="demo-guide-close" onClick={onExit} aria-label="Exit demo"><X size={14} /></button></div>
    <ol className="demo-guide-steps">{steps.map((item, i) => <li key={item.id} className={i === index ? 'demo-step-current' : i < index ? 'demo-step-done' : ''}>{item.title}</li>)}</ol>
    <p>{current.detail}</p>
    <div className="demo-guide-actions">
      {onBack && <button onClick={onBack}><ArrowLeft size={13} /> Back</button>}
      <span className="toolbar-spacer" />
      {onNext ? <button className="demo-guide-primary" onClick={onNext}>Next <ArrowRight size={13} /></button> : index === steps.length - 1 && <button className="demo-guide-primary" onClick={onExit}>Finish</button>}
    </div>
  </div>;
}
