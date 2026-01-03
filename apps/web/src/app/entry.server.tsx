import { renderToString } from 'react-dom/server';
import { createStaticRouter, StaticRouterProvider } from 'react-router/server';
import routes from './routes';

export async function handleRequest(request: Request) {
  const url = new URL(request.url);
  const { dataRoutes } = createStaticRouter(routes, url.pathname + url.search);
  const router = createStaticRouter(routes, url.pathname + url.search);

  const html = renderToString(
    <StaticRouterProvider router={router} />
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
  <script>window.__staticRouterHydrationData = ${JSON.stringify(dataRoutes)};</script>
  <script type="module" src="/src/entry.client.tsx"></script>
</body>
</html>`, {
    headers: { 'Content-Type': 'text/html' },
  });
}