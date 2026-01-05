import { useState, useEffect, useCallback } from 'react';

export function useSession() {
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState('loading');

  const fetchSession = useCallback(async () => {
    setStatus('loading');
    
    // Get token from localStorage (set during signin)
    const token = localStorage.getItem('auth_token');
    
    if (!token) {
      setSession(null);
      setStatus('unauthenticated');
      return;
    }

    try {
      // Call BACKEND to validate token and get session data
      const apiUrl = import.meta.env.EXPRESS_PUBLIC_API_URL;
      const res = await fetch(`${apiUrl}/api/auth/token`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        // Token invalid, clear it
        localStorage.removeItem('auth_token');
        setSession(null);
        setStatus('unauthenticated');
        return;
      }

      const data = await res.json();
      setSession({ user: data.user });
      setStatus('authenticated');
    } catch (err) {
      console.error('Failed to fetch session:', err);
      localStorage.removeItem('auth_token');
      setSession(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  return {
    data: session,
    status,
    loading: status === 'loading',
    refetch: fetchSession,
  };
}

export default useSession;
