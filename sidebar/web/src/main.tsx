import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@app/ui/styles.css';
import './sidebar.css';
import { SidebarApp } from './SidebarApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode><SidebarApp /></StrictMode>,
);
