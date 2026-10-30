export function InfoField({ label, value }: { label: string; value: string }) {
  return <div className="info-field"><label>{label}</label><strong>{value}</strong></div>;
}
