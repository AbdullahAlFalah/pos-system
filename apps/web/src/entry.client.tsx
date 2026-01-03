import { hydrateRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import routes from './app/routes';

const router = createBrowserRouter(routes);

hydrateRoot(document.getElementById('root')!, <RouterProvider router={router} />);
