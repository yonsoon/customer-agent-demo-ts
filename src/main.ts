#!/usr/bin/env tsx
/**
 * yonsoon-customer-demo <store-domain> [--insecure] [--place-order item,...]
 *
 * Walks the YWKSD v1 flow end-to-end:
 *   1. discover  /.well-known/yonsoon-skill.json
 *   2. fetch     manifest URL
 *   3. verify    Ed25519 signature
 *   4. connect   MCP endpoint
 *   5. call      menu_list / wait_time_estimate / (optional) order_place
 */
import kleur from 'kleur';

import { discoverStore } from './discovery.js';
import { fetchManifest, verifyManifest } from './verifyManifest.js';
import { runOrderFlow } from './orderFlow.js';

interface CliArgs {
  store: string;
  insecure: boolean;
  placeOrder: string[] | null;
}

const parseArgs = (argv: string[]): CliArgs => {
  let store: string | null = null;
  let insecure = false;
  let placeOrder: string[] | null = null;
  let i = 0;
  while (i < argv.length) {
    const a = argv[i];
    if (a === '--insecure') {
      insecure = true;
    } else if (a === '--place-order') {
      placeOrder = (argv[++i] ?? '').split(',').filter(Boolean);
    } else if (!store) {
      store = a;
    } else {
      throw new Error(`unexpected argument: ${a}`);
    }
    i += 1;
  }
  if (!store) {
    throw new Error(
      'usage: yonsoon-customer-demo <store-domain> [--insecure] [--place-order a,b,...]',
    );
  }
  return { store, insecure, placeOrder };
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const { store, insecure, placeOrder } = args;

  console.log(kleur.bold(`\n[1/4] Discover ${store}`));
  const discovery = await discoverStore(store, { insecure });
  console.log(`  storeName    : ${discovery.storeName}`);
  console.log(`  packManifest : ${discovery.packManifest}`);
  console.log(`  mcpEndpoint  : ${discovery.mcpEndpoint}`);

  console.log(kleur.bold(`\n[2/4] Fetch manifest`));
  const manifest = await fetchManifest(discovery.packManifest, insecure);
  console.log(`  slug         : ${manifest.slug}`);
  console.log(`  version      : ${manifest.version ?? '<unset>'}`);
  console.log(`  publicTools  : ${(manifest.publicTools ?? []).join(', ') || '<none>'}`);

  console.log(kleur.bold(`\n[3/4] Verify signature`));
  const verify = verifyManifest(manifest);
  if (verify.verified) {
    console.log(
      kleur.green(
        `  ✓ verified by ${verify.publisherName ?? verify.publisherId} (${verify.publisherId})`,
      ),
    );
  } else {
    console.log(kleur.yellow(`  ! Unverified: ${verify.reason}`));
    console.log(
      kleur.yellow(
        '  Demo continues for inspection purposes; PRODUCTION clients MUST abort here.',
      ),
    );
  }

  console.log(kleur.bold(`\n[4/4] Order flow over MCP`));
  const result = await runOrderFlow(discovery, manifest, {
    insecure,
    placeOrder: placeOrder
      ? { items: placeOrder, customerAgentSig: 'demo-sig-placeholder' }
      : undefined,
  });
  console.log('\nResult:');
  console.log(JSON.stringify(result, null, 2));
};

main().catch((err) => {
  console.error(kleur.red(`\nfailed: ${err instanceof Error ? err.message : err}`));
  process.exit(1);
});
