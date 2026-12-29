import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App';
import { cleanReactionSessions } from './components/recipient/reactionSessions';
import './styles/globals.css';

cleanReactionSessions();

// React Router's navigation blocker requires a data router.
const router = createBrowserRouter([{ path: '*', element: <App /> }]);

ReactDOM.createRoot(document.querySelector('.app-container') as HTMLElement).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
