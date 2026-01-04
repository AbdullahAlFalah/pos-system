import { renderToString } from 'react-dom/server';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import routes from './routes';

export async function handleRequest(request: Request) {
  const url = new URL(request.url);

  // Create static handler
  const { query, dataRoutes } = createStaticHandler(routes);

  // Get context from query
  const context = await query(request);
  
  // Handle redirects
  if (context instanceof Response) {
    return context;
  }

  // Create static router
  const router = createStaticRouter(dataRoutes, context);

  const html = renderToString(
    <StaticRouterProvider router={router} context={context} />
  );

  return new Response(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>POS System</title>
</head>
<body>
  <div id="root">${html}</div>
  <script type="module" src="/src/entry.client.tsx"></script>
</body>
</html>`, {
    headers: { 'Content-Type': 'text/html' },
  });
}
