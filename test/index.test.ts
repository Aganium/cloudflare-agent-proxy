import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock KV namespace
const mockKV = {
  get: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
};

const mockEnv = {
  AGENT_DNS_CACHE: mockKV,
  DNS_SERVER: 'https://dns.agenium.net',
  RATE_LIMIT_PER_MINUTE: '60',
  CORS_ORIGINS: '*',
};

// We test the logic modules directly
import { extractEndpoint, extractTtl } from '../src/resolver';

describe('resolver', () => {
  it('extracts A2A endpoint', () => {
    const dns = {
      status: 'ok',
      domain: 'test.agent',
      records: [
        { name: 'test.agent', type: 'A2A', value: 'https://test.example.com', ttl: 300 },
      ],
    };
    expect(extractEndpoint(dns)).toBe('https://test.example.com');
  });

  it('falls back to URL record', () => {
    const dns = {
      status: 'ok',
      domain: 'test.agent',
      records: [
        { name: 'test.agent', type: 'URL', value: 'https://fallback.example.com', ttl: 300 },
      ],
    };
    expect(extractEndpoint(dns)).toBe('https://fallback.example.com');
  });

  it('falls back to A record with http://', () => {
    const dns = {
      status: 'ok',
      domain: 'test.agent',
      records: [
        { name: 'test.agent', type: 'A', value: '1.2.3.4', ttl: 300 },
      ],
    };
    expect(extractEndpoint(dns)).toBe('http://1.2.3.4');
  });

  it('throws when no usable records', () => {
    const dns = {
      status: 'ok',
      domain: 'test.agent',
      records: [{ name: 'test.agent', type: 'TXT', value: 'hello', ttl: 300 }],
    };
    expect(() => extractEndpoint(dns)).toThrow('No usable endpoint');
  });

  it('extracts TTL from first record', () => {
    const dns = {
      status: 'ok',
      domain: 'test.agent',
      records: [{ name: 'test.agent', type: 'A2A', value: 'https://x.com', ttl: 600 }],
    };
    expect(extractTtl(dns)).toBe(600);
  });

  it('defaults TTL to 300', () => {
    const dns = { status: 'ok', domain: 'test.agent', records: [] };
    expect(extractTtl(dns)).toBe(300);
  });
});
