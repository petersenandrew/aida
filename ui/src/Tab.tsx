import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const tabColors = ['teal', 'blue', 'purple', 'orange', 'red', 'green', 'gold', 'indigo', 'slate', 'pink'] as const;
export type TabColor = typeof tabColors[number];

// "folder" is the colored tab used in the main tab bar; "plain" is the neutral tab used in side panes.
export function Tab({ label, icon, trailing, color = 'slate', variant = 'folder', selected = false, className, ...buttonProps }: {
  label: string;
  icon?: ReactNode;
  // After the label, e.g. a close control
  trailing?: ReactNode;
  color?: TabColor;
  variant?: 'folder' | 'plain';
  selected?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const classes = ['tab', `tab-${variant}`, `tab-${color}`, selected && 'tab-selected', className].filter(Boolean).join(' ');
  return <button className={classes} aria-selected={selected} {...buttonProps}>
    {icon && <span className="tab-icon">{icon}</span>}<span>{label}</span>{trailing}
  </button>;
}
