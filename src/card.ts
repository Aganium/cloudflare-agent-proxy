import { AgentCard, Env } from './types';
import { resolveAgent, extractEndpoint } from './resolver';
import { getCachedCard, setCachedCard } from './cache';

const CARD_TTL = 600; // 10 minutes

export async function discoverAgentCard(domain: string, env: Env): Promise<AgentCard> {
  // Check cache first
  const cached = await getCachedCard(domain, env);
  if (cached) return cached.card;

  // Resolve the agent endpoint
  const dns = await resolveAgent(domain, env);
  const endpoint = extractEndpoint(dns);

  // Fetch the agent card
  const cardUrl = new URL('/.well-known/agent.json', endpoint);
  const response = await fetch(cardUrl.toString(), {
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'cloudflare-agent-proxy/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Agent card not found at ${cardUrl}: ${response.status}`);
  }

  const card = await response.json() as AgentCard;

  // Cache it
  await setCachedCard(domain, card, CARD_TTL, env);

  return card;
}
