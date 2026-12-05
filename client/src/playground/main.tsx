import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/rye';
import '@fontsource-variable/fredoka';
import '../styles.css';
import { Playground } from './Playground.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Playground />
  </StrictMode>,
);
