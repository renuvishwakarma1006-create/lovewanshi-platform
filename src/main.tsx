import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import App from './App';
import { AppStoreProvider } from './store/AppStore';
import { I18nProvider } from './i18n/I18nProvider';
import { isLive } from './lib/mode';
import { enableRealClock } from './lib/date';

// Live mode runs on the real clock; demo mode keeps its fixed demo date.
if (isLive) enableRealClock();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <AppStoreProvider>
        <App />
      </AppStoreProvider>
    </I18nProvider>
  </React.StrictMode>,
);
