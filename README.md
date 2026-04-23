# Yonsoon Customer Agent Demo (TypeScript)

A minimal reference implementation of a **customer-side agent** that:

1. **Discovers** a Yonsoon-published store using the
   [YWKSD v1 protocol](https://github.com/yonsoon/yonsoon-desktop/blob/main/docs/specs/ywksd-v1.md)
   (`/.well-known/yonsoon-skill.json`)
2. **Verifies** the linked Pack manifest's Ed25519 signature against a
   bundled trust list
3. **Connects** to the store's MCP endpoint
4. **Calls** only the publicly whitelisted tools (`menu_list`,
   `wait_time_estimate`, `order_place`, ...)
5. **Places an order** and prints the confirmation

The whole script is &lt;500 lines and is meant as a copy-paste starter
for any team that wants their AI agent to transact with Yonsoon-style
storefronts.

## Run it

```bash
pnpm install        # or npm install
pnpm start fenghua-niu.yonsoon.ai
# or hit a local dev server:
pnpm start localhost:8787 --insecure
```

## Trust anchors

`src/trustedPublishers.ts` ships with the same array as
[`yonsoon-desktop/apps/ui-tars/resources/trusted-publishers.json`](https://github.com/yonsoon/yonsoon-desktop/blob/main/apps/ui-tars/resources/trusted-publishers.json)
so this demo will accept exactly the publishers Yonsoon Desktop itself
accepts. Until the Yonsoon team runs `setup-signing-keys.mjs` the public
keys are placeholders and the demo prints an "Unverified" warning instead
of failing closed.

## Layout

```
src/
├── main.ts                  ← CLI entry, orchestrates the 4 steps
├── discovery.ts             ← GET /.well-known/yonsoon-skill.json + schema check
├── verifyManifest.ts        ← Ed25519 signature verify (matches packSignature.ts)
├── orderFlow.ts             ← MCP connect + tool whitelist + sample order
└── trustedPublishers.ts     ← bundled trust list (mirrors trusted-publishers.json)

examples/
└── localhost.json           ← sample discovery doc for offline testing
```

## License

Apache-2.0.
