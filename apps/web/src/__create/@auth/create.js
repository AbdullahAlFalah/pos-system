import { useState, useEffect } from 'react';
import { getToken } from '@auth/core/jwt';
import { getContext } from 'hono/context-storage';

export function useSession() {
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    async function fetchSession() {
      const c = getContext();
      const token = await getToken({
        req: c.req.raw,
        secret: process.env.AUTH_SECRET,
        secureCookie: process.env.AUTH_URL.startsWith('https'),
      });
      if (token) {
        setSession({
          user: {
            id: token.sub,
            email: token.email,
            name: token.name,
            image: token.picture,
          },
          expires: token.exp.toString(),
        });
      } else {
        setSession(null);
      }
      setStatus('authenticated');
    }
    fetchSession();
  }, []);

  return { data: session, status };
}
