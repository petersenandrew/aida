import { ArrowLeft, ArrowRight, X } from 'lucide-react';

export type DemoStep = 'patient' | 'chart' | 'sidebar';

const steps: { id: DemoStep; title: string; detail: string }[] = [
  { id: 'patient', title: 'Open a patient', detail: 'Pick a patient from the list to open their chart.' },
  { id: 'chart', title: 'Summary or Discharge', detail: 'Look over the Summary Overview, or the Discharge navigator. Then click the ✨ AI button at the top right.' },
  { id: 'sidebar', title: 'AI sidebar', detail: 'The sidebar reads the chart and builds a view for the page you\'re on. Switch between Summary and Navigators to watch it adapt.' },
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
