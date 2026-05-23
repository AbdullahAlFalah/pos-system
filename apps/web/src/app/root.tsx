import { Outlet } from 'react-router';
import { Component, type ReactNode } from 'react';
import './global.css';

// Simple Error Boundary to catch rendering errors in the UI and display a fallback message.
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
 */
export function Layout() {
  return (
    <ErrorBoundary>
      <div className="app-layout-wrapper">
        {/* You can add a Navbar or Sidebar here if needed */}
        <main>
          <Outlet />
        </main>
      </div>
    </ErrorBoundary>
  );
}
