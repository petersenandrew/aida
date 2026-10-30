import type { ReactNode } from 'react';

export function Badge({ children }: { children: ReactNode }) {
  return <b className="badge">{children}</b>;
}
