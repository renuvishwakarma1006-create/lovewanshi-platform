import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import './styles/motion.css';
import { startMotion } from './motion/motion';
import { startWith, watchLinks } from './lib/prefetch';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppStoreProvider } from './store/AppStore';
import { I18nProvider } from './i18n/I18nProvider';

// Browsers that once opened the old demo mode still hold its settings and sample data; remove them.
try { ['lw.mode', 'lw.demo.state.v4', 'lw.demo.state.v3', 'lw.demo.state.v2', 'lw.demo.state'].forEach((k) => localStorage.removeItem(k)); } catch { /* storage blocked */ }

startMotion();
watchLinks();
startWith(window.location.pathname);
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <AppStoreProvider>
        <ErrorBoundary full><App /></ErrorBoundary>
      </AppStoreProvider>
    </I18nProvider>
  </React.StrictMode>,
);
