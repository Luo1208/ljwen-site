import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './study/paper.css';
import './styles/reverie-desk.css';
import './styles/real-reader.css';
import './study/desk.js';
import { App } from './App';

async function start() {
  // Direct paper visits can render the preloaded reader on the first commit.
  // The study still loads it lazily, only when the visitor opens the reader.
  const paper = document.documentElement.dataset.bootMode === 'lofi'
    ? await import('./components/RealPaperReader')
    : undefined;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App initialReader={paper?.RealPaperReader} />
    </StrictMode>,
  );
}

void start();
