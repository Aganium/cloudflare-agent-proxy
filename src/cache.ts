import { CachedResolution, CachedCard, Env } from './types';

const RESOLUTION_PREFIX = 'res:';
const CARD_PREFIX = 'card:';
const RATE_PREFIX = 'rate:';

export async function getCachedResolution(domain: string, env: Env): Promise<CachedResolution | null> {
  const raw = await env.AGENT_DNS_CACHE.get(`${RESOLUTION_PREFIX}${domain}`);
  if (!raw) return null;

  const cached = JSON.parse(raw) as CachedResolution;
  if (Date.now() > cached.cached_at + cached.ttl * 1000) {
    await env.AGENT_DNS_CACHE.delete(`${RESOLUTION_PREFIX}${domain}`);
    return null;
  }
  return cached;
}

export async function setCachedResolution(domain: string, endpoint: string, ttl: number, env: Env): Promise<void> {
  const entry: CachedResolution = { endpoint, ttl, cached_at: Date.now() };
  await env.AGENT_DNS_CACHE.put(`${RESOLUTION_PREFIX}${domain}`, JSON.stringify(entry), {
    expirationTtl: Math.max(ttl, 60),
  });
}

export async function getCachedCard(domain: string, env: Env): Promise<CachedCard | null> {
  const raw = await env.AGENT_DNS_CACHE.get(`${CARD_PREFIX}${domain}`);
  if (!raw) return null;

  const cached = JSON.parse(raw) as CachedCard;
  if (Date.now() > cached.cached_at + cached.ttl * 1000) {
    await env.AGENT_DNS_CACHE.delete(`${CARD_PREFIX}${domain}`);
    return null;
  }
  return cached;
}

export async function setCachedCard(domain: string, card: unknown, ttl: number, env: Env): Promise<void> {
  const entry: CachedCard = { card: card as CachedCard['card'], ttl, cached_at: Date.now() };
  await env.AGENT_DNS_CACHE.put(`${CARD_PREFIX}${domain}`, JSON.stringify(entry), {
    expirationTtl: Math.max(ttl, 60),
  });
}

export async function checkRateLimit(clientIp: string, env: Env): Promise<boolean> {
  const limit = parseInt(env.RATE_LIMIT_PER_MINUTE || '60', 10);
  const key = `${RATE_PREFIX}${clientIp}`;
  const raw = await env.AGENT_DNS_CACHE.get(key);

  const now = Date.now();
  let entry = raw ? JSON.parse(raw) : { count: 0, reset_at: now + 60000 };

  if (now > entry.reset_at) {
    entry = { count: 0, reset_at: now + 60000 };
  }

  entry.count++;
  await env.AGENT_DNS_CACHE.put(key, JSON.stringify(entry), { expirationTtl: 60 });

  return entry.count <= limit;
}
