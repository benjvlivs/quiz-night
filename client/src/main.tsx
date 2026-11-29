import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource-variable/nunito';
import '@fontsource-variable/fredoka';
import './index.css';
import './lib/clock';
import './lib/audioPlayer';
import './lib/drawStore';
import './lib/cardStore';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
