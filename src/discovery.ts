/**
 * YWKSD v1 discovery: GET https://<store-domain>/.well-known/yonsoon-skill.json
 * Validates the response against the v1 schema and returns the parsed object.
 */

export interface DiscoveryDoc {
  schemaVersion: '1.0';
  storeSlug: string;
  storeName: string;
  operator?: string;
  address?: string;
  packManifest: string;
  mcpEndpoint: string;
  trustedAgents?: string[];
  rateLimit?: { perMinute?: number; perDay?: number };
  contact?: { phone?: string; email?: string; address?: string };
}

export interface DiscoverOptions {
  /** Allow http:// (no TLS). Default false; YWKSD requires HTTPS in production. */
  insecure?: boolean;
  /** Timeout in ms. Default 5000. */
  timeoutMs?: number;
}

const buildDiscoveryUrl = (storeArg: string, insecure: boolean): URL => {
  const trimmed = storeArg.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const u = new URL(trimmed);
    u.pathname = '/.well-known/yonsoon-skill.json';
    u.search = '';
    return u;
  }
  const protocol = insecure ? 'http' : 'https';
  return new URL(`${protocol}://${trimmed}/.well-known/yonsoon-skill.json`);
};

const validate = (raw: unknown): DiscoveryDoc => {
  if (raw === null || typeof raw !== 'object') {
    throw new Error('discovery doc is not a JSON object');
  }
  const doc = raw as Record<string, unknown>;
  if (doc.schemaVersion !== '1.0') {
    throw new Error(
      `unsupported YWKSD schemaVersion: ${String(doc.schemaVersion)} (expected "1.0")`,
    );
  }
  const required = ['storeSlug', 'storeName', 'packManifest', 'mcpEndpoint'] as const;
  for (const key of required) {
    if (typeof doc[key] !== 'string' || (doc[key] as string).length === 0) {
      throw new Error(`discovery doc is missing required string field: ${key}`);
    }
  }
  return doc as unknown as DiscoveryDoc;
};

export const discoverStore = async (
  storeArg: string,
  opts: DiscoverOptions = {},
): Promise<DiscoveryDoc> => {
  const insecure = opts.insecure ?? false;
  const timeoutMs = opts.timeoutMs ?? 5000;
  const url = buildDiscoveryUrl(storeArg, insecure);
  if (!insecure && url.protocol !== 'https:') {
    throw new Error(
      `refusing to fetch non-HTTPS discovery doc (${url}); pass --insecure for local dev`,
    );
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: ac.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(`discovery fetch failed: HTTP ${res.status} ${res.statusText} (${url})`);
  }
  const json: unknown = await res.json();
  return validate(json);
};
