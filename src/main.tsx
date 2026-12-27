import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Load Google Fonts non-blockingly so first paint is never delayed waiting on external stylesheets
if (typeof document !== 'undefined') {
  const fontHref =
    'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=JetBrains+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Playfair+Display:ital,wght@0,500;0,600;0,700;0,800;1,500&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=Space+Grotesk:wght@400;500;600;700&display=swap';
  if (!document.querySelector(`link[href="${fontHref}"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = fontHref;
    document.head.appendChild(link);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (typeof document !== 'undefined') {
  const bootOverlay = document.getElementById('kh-boot-overlay');
  if (bootOverlay) {
    requestAnimationFrame(() => {
      bootOverlay.classList.add('kh-boot-exit');
      window.setTimeout(() => {
        bootOverlay.remove();
      }, 170);
    });
  }
}
