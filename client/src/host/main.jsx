import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/rye';
import '@fontsource-variable/fredoka';
import '../styles.css';
import { HostApp } from './HostApp.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HostApp />
  </StrictMode>,
);
