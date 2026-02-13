/**
 * Agent domain registration for Cloudflare Workers.
 *
 * Uses the Agenium DNS system to register/update agent endpoints
 * via marketplace API key (dom_<64 hex>) with HMAC-SHA256 authentication.
 */

import { Env } from './types';

const API_KEY_PATTERN = /^dom_[0-9a-fA-F]{64}$/;

async function computeSignature(apiKey: string, method: string, path: string, timestamp: string, body: string = ''): Promise<string> {
  const message = `${method}${path}${timestamp}${body}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(apiKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Register this worker's agent on the Agenium DNS system.
 * Called on worker start if AGENT_API_KEY is configured.
 */
export async function registerAgent(env: Env): Promise<{ success: boolean; error?: string }> {
  const apiKey = env.AGENT_API_KEY;
  const agentName = env.AGENT_NAME;
  const agentEndpoint = env.AGENT_ENDPOINT;

  if (!apiKey || !agentName || !agentEndpoint) {
    return { success: false, error: 'AGENT_API_KEY, AGENT_NAME, and AGENT_ENDPOINT are all required' };
  }

  if (!API_KEY_PATTERN.test(apiKey)) {
    return { success: false, error: 'Invalid API key format. Expected: dom_<64 hex chars>' };
  }

  const dnsServer = env.DNS_SERVER || 'http://185.204.169.26:3000';
  const path = '/agents/register';
  const payload = JSON.stringify({
    domain: agentName,
    endpoint: agentEndpoint,
    ttl: 300,
    manifest: {
      description: `Cloudflare Worker agent: ${agentName}`,
      capabilities: ['messaging', 'proxy'],
      protocolVersions: ['1.0'],
    },
  });

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await computeSignature(apiKey, 'POST', path, timestamp, payload);

  try {
    const resp = await fetch(`${dnsServer}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AGENT-ID': apiKey.substring(0, 20),
        'X-AGENT-TIMESTAMP': timestamp,
        'X-AGENT-SIGNATURE': signature,
        'User-Agent': 'agenium-cloudflare-worker/1.0.0',
      },
      body: payload,
    });

    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      return { success: false, error: (data as any).error || `HTTP ${resp.status}` };
    }

    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}
