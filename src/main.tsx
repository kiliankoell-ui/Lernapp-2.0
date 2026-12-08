import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { db } from './db/db';
import { fordereDauerhaftBeimErstenStart } from './domain/speicher';
import './ui/stil.css';

registerSW({ immediate: true });
void fordereDauerhaftBeimErstenStart(db);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
