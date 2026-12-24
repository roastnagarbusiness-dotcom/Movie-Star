import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { SpeedInsights } from '@vercel/speed-insights/react';
import App from './App.tsx';
import './index.css';

// Register service worker for PWA installability and offline support
if (typeof window !== 'undefined') {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <SpeedInsights />
  </>
);
