import { DnsResponse, Env } from './types';

const DEFAULT_DNS_SERVER = 'https://dns.agenium.net';

export async function resolveAgent(domain: string, env: Env): Promise<DnsResponse> {
  const dnsServer = env.DNS_SERVER || DEFAULT_DNS_SERVER;
  const url = `${dnsServer}/resolve?name=${encodeURIComponent(domain)}&type=A2A`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'cloudflare-agent-proxy/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`DNS resolution failed for ${domain}: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as DnsResponse;

  if (!data.records || data.records.length === 0) {
    throw new Error(`No records found for ${domain}`);
  }

  return data;
}

export function extractEndpoint(dns: DnsResponse): string {
  // Prefer A2A record, fall back to URL, then A
  const a2a = dns.records.find(r => r.type === 'A2A');
  if (a2a) return a2a.value;

  const url = dns.records.find(r => r.type === 'URL');
  if (url) return url.value;

  const a = dns.records.find(r => r.type === 'A');
  if (a) return `http://${a.value}`;

  throw new Error(`No usable endpoint in DNS records for ${dns.domain}`);
}

export function extractTtl(dns: DnsResponse): number {
  const record = dns.records[0];
  return record?.ttl ?? 300;
}
