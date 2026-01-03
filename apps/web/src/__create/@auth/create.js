import { useState, useEffect, useCallback } from 'react';

/**
 * useSession hook
 * Fetches the current user session from your backend API
 * Browser-compatible, no Hono dependency
 */
export function useSession() {
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState('loading');

  // Fetch session from backend
  const fetchSession = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await fetch('/api/auth/token', {
        credentials: 'include', // include cookies if you use them
      });

      if (!res.ok) {
        setSession(null);
        setStatus('unauthenticated');
        return;
      }

      const data = await res.json();
      setSession(data.user ?? null);
      setStatus('authenticated');
    } catch (err) {
      console.error('Failed to fetch session:', err);
      setSession(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  // Expose a refetch function
  return {
    data: session,
    status,
    loading: status === 'loading',
    refetch: fetchSession,
  };
}

export default useSession;
