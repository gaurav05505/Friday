import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { OverlayApp } from './overlay/OverlayApp.tsx';

const isOverlayMode =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('mode') === 'overlay';

if (isOverlayMode && typeof document !== 'undefined') {
  document.documentElement.classList.add('friday-overlay-mode');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isOverlayMode ? <OverlayApp /> : <App />}
  </StrictMode>
);
