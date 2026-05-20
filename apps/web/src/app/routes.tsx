import { Layout } from './root';
import Page from './page';
import InventoryPage from './inventory/page';
import SalesPage from './sales/page';
import BillingPage from './billing/page';
import SignInPage from './account/signin/page';
import SignUpPage from './account/signup/page';
import NotFound from './not-found/page';

export default [

  // 1. Protected/Main Application Routes (Wrapped in Layout)
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Page /> },
      { path: 'inventory', element: <InventoryPage /> },
      { path: 'billing', element: <BillingPage /> },
      { path: 'sales', element: <SalesPage /> },
    ],
  },

  // 2. Auth Routes (Standalone — completely bypasses the dashboard Layout)
  {
    path: 'account/signin',
    element: <SignInPage />,
  },
  {
    path: 'account/signup',
    element: <SignUpPage />,
  },

  // 3. Global Catch-all route here for "Not Found" page
  {
    path: '*',
    element: <NotFound />,
  },
];
