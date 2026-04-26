/**
 * Mirror of yonsoon-desktop/apps/ui-tars/resources/trusted-publishers.json.
 * Keep these two files in sync — the demo agent's verifyManifest module
 * imports `TRUSTED_PUBLISHERS` and falls back to "Unverified" when the
 * matching entry has an empty publicKey (placeholder phase).
 */
export interface TrustedPublisher {
  id: string;
  name: string;
  url?: string;
  role?: 'official' | 'community' | 'unverified';
  publicKey: string;
}

export const TRUSTED_PUBLISHERS: TrustedPublisher[] = [
  {
    id: 'yonsoon-official',
    name: 'Yonsoon',
    url: 'https://yonsoon.ai',
    role: 'official',
    publicKey: 'oAFhwd+cuzEJUkR+xhFNyaDgwVJVzTUfzgsTSuSuYJE=',
  },
  {
    id: 'yonsoon-ci',
    name: 'Yonsoon CI',
    url: 'https://yonsoon.ai',
    role: 'official',
    publicKey: 'e8JI5d9Ydfe3zUhAiFZ0PxoxwjE0gOQOSKBoT63RG7Q=',
  },
];

export const findTrustedPublisher = (id: string): TrustedPublisher | undefined =>
  TRUSTED_PUBLISHERS.find((p) => p.id === id);
