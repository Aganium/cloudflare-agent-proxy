export async function proxyRequest(
  endpoint: string,
  path: string,
  originalRequest: Request,
): Promise<Response> {
  const targetUrl = new URL(path || '/', endpoint);

  // Forward query params
  const originalUrl = new URL(originalRequest.url);
  originalUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.set(key, value);
  });

  const headers = new Headers(originalRequest.headers);
  headers.set('X-Forwarded-For', originalRequest.headers.get('cf-connecting-ip') || 'unknown');
  headers.set('X-Forwarded-Proto', 'https');
  headers.set('X-Agent-Proxy', 'cloudflare-agent-proxy/1.0');
  headers.delete('host');

  const init: RequestInit = {
    method: originalRequest.method,
    headers,
  };

  if (!['GET', 'HEAD'].includes(originalRequest.method)) {
    init.body = originalRequest.body;
  }

  const response = await fetch(targetUrl.toString(), init);

  const responseHeaders = new Headers(response.headers);
  responseHeaders.set('X-Agent-Proxy', 'cloudflare-agent-proxy/1.0');
  responseHeaders.set('X-Resolved-Endpoint', endpoint);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
}
