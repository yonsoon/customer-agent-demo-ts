/**
 * Pack manifest verification — must produce the same canonical bytes as
 * yonsoon-desktop/apps/ui-tars/src/main/services/packSignature.ts so any
 * desktop-signed pack verifies here byte-for-byte.
 */
import { createPublicKey, verify as cryptoVerify } from 'node:crypto';

import { findTrustedPublisher } from './trustedPublishers.js';

export interface PackManifest {
  schemaVersion?: string;
  slug: string;
  title?: string;
  version?: string;
  publicEndpoint?: string;
  publicTools?: string[];
  signature?: {
    algorithm: 'ed25519';
    publicKeyId: string;
    value: string;
    signedAt?: string;
  };
  [key: string]: unknown;
}

export interface VerifyResult {
  verified: boolean;
  reason?: string;
  publisherId?: string;
  publisherName?: string;
  signedAt?: string;
}

const canonicalize = (input: unknown): string => {
  if (input === null || typeof input !== 'object') {
    return JSON.stringify(input);
  }
  if (Array.isArray(input)) {
    return `[${input.map((item) => canonicalize(item)).join(',')}]`;
  }
  const obj = input as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const parts = keys.map(
    (key) => `${JSON.stringify(key)}:${canonicalize(obj[key])}`,
  );
  return `{${parts.join(',')}}`;
};

const canonicalizeManifestForSigning = (manifest: PackManifest): string => {
  const { signature, ...rest } = manifest;
  void signature;
  return canonicalize(rest);
};

const importEd25519PublicKey = (raw: string) => {
  const trimmed = raw.trim();
  if (trimmed.includes('BEGIN PUBLIC KEY')) {
    return createPublicKey({ key: trimmed, format: 'pem' });
  }
  const body = trimmed.replace(/\s+/g, '');
  const bytes = Buffer.from(body, 'base64');
  if (bytes.length === 32) {
    const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    return createPublicKey({
      key: Buffer.concat([spkiPrefix, bytes]),
      format: 'der',
      type: 'spki',
    });
  }
  return createPublicKey({ key: bytes, format: 'der', type: 'spki' });
};

export const fetchManifest = async (
  url: string,
  insecure = false,
): Promise<PackManifest> => {
  const u = new URL(url);
  if (!insecure && u.protocol !== 'https:') {
    throw new Error(`refusing to fetch non-HTTPS manifest URL: ${url}`);
  }
  const res = await fetch(u, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`manifest fetch failed: HTTP ${res.status} (${url})`);
  }
  return (await res.json()) as PackManifest;
};

export const verifyManifest = (manifest: PackManifest): VerifyResult => {
  const sig = manifest.signature;
  if (!sig) {
    return { verified: false, reason: 'manifest has no signature block' };
  }
  if (sig.algorithm !== 'ed25519') {
    return {
      verified: false,
      reason: `unsupported signature algorithm: ${sig.algorithm}`,
      publisherId: sig.publicKeyId,
    };
  }
  const trusted = findTrustedPublisher(sig.publicKeyId);
  if (!trusted) {
    return {
      verified: false,
      reason: `publisher ${sig.publicKeyId} is not in the bundled trust list`,
      publisherId: sig.publicKeyId,
    };
  }
  if (!trusted.publicKey) {
    return {
      verified: false,
      reason: `publisher ${sig.publicKeyId} has no public key configured (placeholder phase)`,
      publisherId: sig.publicKeyId,
      publisherName: trusted.name,
    };
  }
  let key;
  try {
    key = importEd25519PublicKey(trusted.publicKey);
  } catch (err) {
    return {
      verified: false,
      reason: `could not load publisher key: ${
        err instanceof Error ? err.message : String(err)
      }`,
      publisherId: sig.publicKeyId,
      publisherName: trusted.name,
    };
  }
  const sigBytes = Buffer.from(sig.value, 'base64');
  if (sigBytes.length !== 64) {
    return {
      verified: false,
      reason: 'signature.value did not decode to 64 Ed25519 bytes',
      publisherId: sig.publicKeyId,
      publisherName: trusted.name,
    };
  }
  const payload = Buffer.from(canonicalizeManifestForSigning(manifest), 'utf8');
  let ok = false;
  try {
    ok = cryptoVerify(null, payload, key, sigBytes);
  } catch (err) {
    return {
      verified: false,
      reason: `verify threw: ${err instanceof Error ? err.message : String(err)}`,
      publisherId: sig.publicKeyId,
      publisherName: trusted.name,
    };
  }
  if (!ok) {
    return {
      verified: false,
      reason: 'signature does not match canonical manifest bytes',
      publisherId: sig.publicKeyId,
      publisherName: trusted.name,
    };
  }
  return {
    verified: true,
    publisherId: sig.publicKeyId,
    publisherName: trusted.name,
    signedAt: sig.signedAt,
  };
};

export { canonicalizeManifestForSigning };
