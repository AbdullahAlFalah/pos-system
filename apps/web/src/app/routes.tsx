import { Layout } from './root';
import Page from './page';
import InventoryPage from './inventory/page';
import SalesPage from './sales/page';
import BillingPage from './billing/page';
import SignInPage from './account/signin/page';
import SignUpPage from './account/signup/page';
import NotFound from './not-found/page';

export default [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Page /> },
      { path: 'inventory', element: <InventoryPage /> },
      { path: 'billing', element: <BillingPage /> },
      { path: 'sales', element: <SalesPage /> },
      { path: 'account/signin', element: <SignInPage /> },
      { path: 'account/signup', element: <SignUpPage /> },

      // Catch-all route here
      { path: '*', element: <NotFound /> },
    ],
  },
];
