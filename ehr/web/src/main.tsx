import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@app/ui/styles.css';
import './ehr.css';
import { EhrPage } from './EhrPage';

createRoot(document.getElementById('root')!).render(
  <StrictMode><EhrPage /></StrictMode>,
);
