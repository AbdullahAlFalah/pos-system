import { getToken } from '@auth/core/jwt';

export async function getUserFromRequest(request) {
  try {
    const token = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET,
      secureCookie: process.env.AUTH_URL.startsWith('https'),
    });

    if (token && token.sub) {
      return {
        id: token.sub,
        email: token.email,
        name: token.name,
      };
    }
  } catch (error) {
    console.error('Error getting user from request:', error);
  }
  return null;
}

export async function requireAuth(request) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return user;
}