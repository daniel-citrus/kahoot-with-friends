import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/rye';
import '@fontsource-variable/fredoka';
import '../styles.css';
import { PlayerApp } from './PlayerApp.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PlayerApp />
  </StrictMode>,
);
