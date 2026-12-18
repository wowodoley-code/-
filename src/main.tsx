import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { LanguageProvider } from './i18n/LanguageContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ZoomProvider } from './context/ZoomContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallbackTitle="Приложение DiabaAI восстанавливается после сбоя" onReset={() => window.location.reload()}>
      <LanguageProvider>
        <ThemeProvider>
          <ZoomProvider>
            <App />
          </ZoomProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  </StrictMode>,
);

