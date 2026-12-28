import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Reads ?debug= before the menu leaves the address.
import './debug/stuckFlag';
import { installOffline } from './offline';
import './styles.css';
import './ui/cursors/cursors.css';
import './ui/tiles/tiles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

installOffline();
