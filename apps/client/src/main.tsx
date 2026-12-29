import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Reads ?debug= before the menu leaves the address.
import './debug/stuckFlag';
import { resumeReturn } from './net/session';
import { installOffline } from './offline';
import './styles.css';
import './ui/cursors/cursors.css';
import './ui/tiles/tiles.css';
// Last: it overrides the desktop layout on phones and tablets.
import './ui/compact.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

// A page loaded for a rematch goes straight back to its lobby.
resumeReturn();

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

installOffline();
