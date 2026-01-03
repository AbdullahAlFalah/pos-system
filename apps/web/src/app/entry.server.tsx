import { renderToString } from 'react-dom/server';
import { createStaticRouter, StaticRouterProvider } from 'react-router/server';
import routes from './routes';

export async function handleRequest(request: Request) {
  const url = new URL(request.url);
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
  <script type="module" src="/src/entry.client.tsx"></script>
</body>
</html>`, {
    headers: { 'Content-Type': 'text/html' },
  });
}