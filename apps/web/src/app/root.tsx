import { Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';
import { useEffect, useState, type ReactNode, Component } from 'react';
import './global.css';
import { Analytics } from "@vercel/analytics/react";

// Simple Error Boundary to replace the complex "SharedErrorBoundary"
class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen bg-gray-100">
          <div className="p-8 bg-white shadow-xl rounded-lg text-center">
            <h1 className="text-2xl font-bold text-red-600 mb-4">Something went wrong</h1>
            <p className="text-gray-600">Please refresh the page or contact support.</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/** * LAYOUT COMPONENT
 * This acts as the wrapper for your main content (Sidebars, Navs, etc.)
 * Notice we removed the extra ErrorBoundary here to avoid nesting issues.
 */
export function Layout() {
  return (
    <div className="app-layout-wrapper">
      {/* You can add a Navbar or Sidebar here if needed */}
      <main>
        <Outlet />
      </main>
    </div>
  );
}

/** * ROOT COMPONENT
 * This is the physical HTML document. 
 * Analytics and Scripts MUST live here, outside of the UI-specific Outlet.
 */
export default function Root() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="antialiased">
        <ErrorBoundary>
          {/* This is the ONLY Outlet in Root. 
            It will render either the Layout or the SignInPage 
            depending on your routes.tsx config.
          */}
          <Outlet />
        </ErrorBoundary>

        <ScrollRestoration />
        <Scripts />

        {/* Analytics is placed after Scripts to ensure the 
          hydration process doesn't block the tracking pixel.
        */}
        <Analytics />
      </body>
    </html>
  );
}

// Keep this if you want Vite HMR status indicator
export function useHmrConnection(): boolean {
  const [connected, setConnected] = useState(() => !!import.meta.hot);
  useEffect(() => {
    if (!import.meta.hot) return;
    const onDisconnect = () => setConnected(false);
    const onConnect = () => setConnected(true);
    import.meta.hot.on('vite:ws:disconnect', onDisconnect);
    import.meta.hot.on('vite:ws:connect', onConnect);
    return () => {
      import.meta.hot?.off('vite:ws:disconnect', onDisconnect);
      import.meta.hot?.off('vite:ws:connect', onConnect);
    };
  }, []);
  return connected;
}