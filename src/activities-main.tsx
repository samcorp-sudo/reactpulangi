import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Activities from './Activities';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Activities />
  </StrictMode>,
);
