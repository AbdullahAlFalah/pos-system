import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { Route, Routes } from 'react-router';
import { Layout } from './app/root';
import Page from './app/page';
import InventoryPage from './app/inventory/page';
import SalesPage from './app/sales/page';
import SignInPage from './app/account/signin/page';
import SignUpPage from './app/account/signup/page';

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Page /> },
      { path: 'inventory', element: <InventoryPage /> },
      { path: 'sales', element: <SalesPage /> },
      { path: 'account/signin', element: <SignInPage /> },
      { path: 'account/signup', element: <SignUpPage /> },
    ],
  },
]);

const root = createRoot(document.getElementById('root')!);
root.render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);