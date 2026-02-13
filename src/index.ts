import { Env } from './types';
import { resolveAgent, extractEndpoint, extractTtl } from './resolver';
import { getCachedResolution, setCachedResolution, checkRateLimit } from './cache';
import { proxyRequest } from './proxy';
import { discoverAgentCard } from './card';

function corsHeaders(env: Env): Record<string, string> {
  const origins = env.CORS_ORIGINS || '*';
  return {
    'Access-Control-Allow-Origin': origins,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Agent-Sender',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(data: unknown, status = 200, env?: Env): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(env ? corsHeaders(env) : {}),
  };
  return new Response(JSON.stringify(data), { status, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Rate limiting
    const clientIp = request.headers.get('cf-connecting-ip') || 'unknown';
    const allowed = await checkRateLimit(clientIp, env);
    if (!allowed) {
      return jsonResponse({ error: 'Rate limit exceeded' }, 429, env);
    }

    try {
      // Health check
      if (path === '/' || path === '/health') {
        return jsonResponse({ status: 'ok', service: 'cloudflare-agent-proxy', version: '1.0.0' }, 200, env);
      }

      // Agent card discovery: /discover/name.tld
      if (path.startsWith('/discover/')) {
        const domain = path.slice('/discover/'.length).replace(/\/$/, '');
        if (!domain) return jsonResponse({ error: 'Domain required' }, 400, env);
        const card = await discoverAgentCard(domain, env);
        return jsonResponse(card, 200, env);
      }

      // Agent proxy: /agent://name.tld/path or /resolve/name.tld
      let agentDomain: string | null = null;
      let agentPath = '/';

      if (path.startsWith('/agent://')) {
        // /agent://name.tld/optional/path
        const rest = path.slice('/agent://'.length);
        const slashIdx = rest.indexOf('/');
        agentDomain = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
        agentPath = slashIdx === -1 ? '/' : rest.slice(slashIdx);
      } else if (path.startsWith('/resolve/')) {
        // Just resolve, return endpoint info
        const domain = path.slice('/resolve/'.length).replace(/\/$/, '');
        if (!domain) return jsonResponse({ error: 'Domain required' }, 400, env);
        const dns = await resolveAgent(domain, env);
        const endpoint = extractEndpoint(dns);
        return jsonResponse({ domain, endpoint, records: dns.records }, 200, env);
      }

      if (!agentDomain) {
        return jsonResponse({
          error: 'Not found',
          usage: {
            proxy: '/agent://name.tld/path',
            resolve: '/resolve/name.tld',
            discover: '/discover/name.tld',
          },
        }, 404, env);
      }

      // Resolve with caching
      let endpoint: string;
      const cached = await getCachedResolution(agentDomain, env);
      if (cached) {
        endpoint = cached.endpoint;
      } else {
        const dns = await resolveAgent(agentDomain, env);
        endpoint = extractEndpoint(dns);
        const ttl = extractTtl(dns);
        await setCachedResolution(agentDomain, endpoint, ttl, env);
      }

      // Proxy the request
      const response = await proxyRequest(endpoint, agentPath, request);

      // Add CORS headers
      const finalHeaders = new Headers(response.headers);
      for (const [k, v] of Object.entries(corsHeaders(env))) {
        finalHeaders.set(k, v);
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: finalHeaders,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Internal error';
      const status = message.includes('not found') || message.includes('No records') ? 404 : 502;
      return jsonResponse({ error: message }, status, env);
    }
  },
};
