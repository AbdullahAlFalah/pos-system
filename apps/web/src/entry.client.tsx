import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { HydratedRouter } from 'react-router/dom';
import routes from './app/routes';

const router = createBrowserRouter(routes);

hydrateRoot(document.getElementById('root')!, 
  <StrictMode>
    <HydratedRouter router={router} />
  </StrictMode>
);
