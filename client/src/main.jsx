
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App.jsx';

import './style.css';
import './redo.css';
import './redesign.css';
import './responsive.css';
import 'leaflet/dist/leaflet.css';

// Register Service Worker in production
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log(
          'PWA Service Worker registered:',
          registration.scope
        );
      })
      .catch((error) => {
        console.error(
          'Service Worker registration failed:',
          error
        );
      });
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);