import {
  generateKeyPairSync,
  KeyObject,
  sign as cryptoSign,
} from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  canonicalizeManifestForSigning,
  verifyManifest,
  type PackManifest,
} from './verifyManifest.js';
import { TRUSTED_PUBLISHERS } from './trustedPublishers.js';

const exportRawBase64 = (key: KeyObject) => {
  const der = key.export({ format: 'der', type: 'spki' });
  return der.subarray(-32).toString('base64');
};

const signManifest = (manifest: PackManifest, privateKey: KeyObject) => {
  const payload = Buffer.from(canonicalizeManifestForSigning(manifest), 'utf8');
  return cryptoSign(null, payload, privateKey).toString('base64');
};

describe('verifyManifest', () => {
  it('returns Unverified when the publisher is in placeholder phase', () => {
    const entry = TRUSTED_PUBLISHERS.find((p) => p.id === 'yonsoon-official')!;
    const original = entry.publicKey;
    entry.publicKey = '';
    try {
      const manifest: PackManifest = {
        slug: 's',
        signature: { algorithm: 'ed25519', publicKeyId: 'yonsoon-official', value: 'AAA' },
      };
      const r = verifyManifest(manifest);
      expect(r.verified).toBe(false);
      expect(r.reason).toMatch(/no public key configured/);
      expect(r.publisherId).toBe('yonsoon-official');
    } finally {
      entry.publicKey = original;
    }
  });

  it('verifies a signed manifest when the publisher key is populated', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const rawPub = exportRawBase64(publicKey);
    const original = TRUSTED_PUBLISHERS.find((p) => p.id === 'yonsoon-ci')!.publicKey;
    TRUSTED_PUBLISHERS.find((p) => p.id === 'yonsoon-ci')!.publicKey = rawPub;
    try {
      const manifest: PackManifest = {
        schemaVersion: '1.0',
        slug: 'demo',
        title: 'Demo',
        version: '0.1.0',
      };
      const sigB64 = signManifest(manifest, privateKey);
      manifest.signature = {
        algorithm: 'ed25519',
        publicKeyId: 'yonsoon-ci',
        value: sigB64,
      };
      const r = verifyManifest(manifest);
      expect(r.verified).toBe(true);
      expect(r.publisherName).toBe('Yonsoon CI');
    } finally {
      TRUSTED_PUBLISHERS.find((p) => p.id === 'yonsoon-ci')!.publicKey = original;
    }
  });

  it('rejects unknown publisher ids', () => {
    const r = verifyManifest({
      slug: 'x',
      signature: { algorithm: 'ed25519', publicKeyId: 'wat', value: 'AAA' },
    });
    expect(r.verified).toBe(false);
    expect(r.reason).toMatch(/not in the bundled trust list/);
  });
});
