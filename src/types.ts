export interface DnsRecord {
  name: string;
  type: string;
  value: string;
  ttl: number;
  priority?: number;
}

export interface DnsResponse {
  status: string;
  domain: string;
  records: DnsRecord[];
  resolved_at?: string;
}

export interface AgentCard {
  name: string;
  description?: string;
  url: string;
  version?: string;
  capabilities?: string[];
  authentication?: {
    type: string;
    required: boolean;
  };
  endpoints?: Record<string, string>;
  [key: string]: unknown;
}

export interface CachedResolution {
  endpoint: string;
  ttl: number;
  cached_at: number;
}

export interface CachedCard {
  card: AgentCard;
  cached_at: number;
  ttl: number;
}

export interface RateLimitEntry {
  count: number;
  reset_at: number;
}

export interface Env {
  AGENT_DNS_CACHE: KVNamespace;
  DNS_SERVER: string;
  RATE_LIMIT_PER_MINUTE: string;
  CORS_ORIGINS: string;
  /** Marketplace API key (dom_<64 hex>) for domain registration. Optional. */
  AGENT_API_KEY?: string;
  /** Agent name for DNS registration. Required if AGENT_API_KEY is set. */
  AGENT_NAME?: string;
  /** Agent endpoint URL for DNS registration. Required if AGENT_API_KEY is set. */
  AGENT_ENDPOINT?: string;
}
