import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { realtime } from './lib/realtime';
import './index.css';

// Boot the event bus once for every route, including the transparent /output
// surface. It connects Socket.IO and, when configured, Supabase Realtime.
void realtime.start();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
