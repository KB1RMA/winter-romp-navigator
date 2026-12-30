// First, so that a component's own styles come later and win a tie.
import './styles.css';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadMapFiles } from './mapFiles';
import { router } from './router';
import { loadLayers } from './storedLayers';

// Fetched alongside the map's code rather than after it. The map view reports any failure.
loadMapFiles(loadLayers()).catch(() => undefined);

const root = document.getElementById('root');

if (root)
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
