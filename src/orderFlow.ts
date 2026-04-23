/**
 * Connect to the store's MCP endpoint, filter the tool list against the
 * pack's publicTools whitelist, and walk a simple order flow:
 *   menu_list -> wait_time_estimate -> order_place
 *
 * Uses the official @modelcontextprotocol/sdk over the SSE transport.
 */
import type { DiscoveryDoc } from './discovery.js';
import type { PackManifest } from './verifyManifest.js';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';

export interface OrderFlowResult {
  endpoint: string;
  exposedTools: string[];
  whitelistedTools: string[];
  menu?: unknown;
  waitTime?: unknown;
  order?: unknown;
}

export interface OrderFlowOptions {
  insecure?: boolean;
  agentName?: string;
  /**
   * Sample order to place. If omitted, only menu_list + wait_time_estimate
   * are exercised so the demo doesn't actually create orders against a
   * production endpoint.
   */
  placeOrder?: { items: string[]; customerAgentSig?: string };
  /** Print intermediate steps to stderr. Default true. */
  verbose?: boolean;
}

const callTool = async (
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
) => {
  const res = await client.callTool({ name, arguments: args });
  return res?.content ?? res;
};

export const runOrderFlow = async (
  discovery: DiscoveryDoc,
  manifest: PackManifest,
  opts: OrderFlowOptions = {},
): Promise<OrderFlowResult> => {
  const insecure = opts.insecure ?? false;
  const agentName = opts.agentName ?? 'yonsoon-customer-demo';
  const verbose = opts.verbose ?? true;

  const endpoint = manifest.publicEndpoint ?? discovery.mcpEndpoint;
  const url = new URL(endpoint);
  if (!insecure && url.protocol !== 'https:') {
    throw new Error(`refusing non-HTTPS MCP endpoint: ${endpoint}`);
  }
  const whitelist = new Set(manifest.publicTools ?? []);
  if (whitelist.size === 0) {
    throw new Error('manifest has no publicTools whitelist; refusing to call any tool');
  }

  const transport = new SSEClientTransport(url);
  const client = new Client({ name: agentName, version: '0.1.0' }, {});
  await client.connect(transport);

  let exposed: string[] = [];
  try {
    const list = await client.listTools();
    exposed = (list.tools ?? []).map((t) => t.name);
  } catch (err) {
    if (verbose) {
      console.warn(`listTools failed: ${err instanceof Error ? err.message : err}`);
    }
  }
  const allowedExposed = exposed.filter((t) => whitelist.has(t));
  if (verbose) {
    console.error(`[mcp] exposed: ${exposed.join(', ') || '<none>'}`);
    console.error(`[mcp] whitelist: ${[...whitelist].join(', ')}`);
    console.error(`[mcp] usable: ${allowedExposed.join(', ') || '<none>'}`);
  }

  const result: OrderFlowResult = {
    endpoint,
    exposedTools: exposed,
    whitelistedTools: allowedExposed,
  };

  try {
    if (whitelist.has('menu_list')) {
      result.menu = await callTool(client, 'menu_list');
      if (verbose) console.error('[tool] menu_list ✓');
    }
    if (whitelist.has('wait_time_estimate')) {
      result.waitTime = await callTool(client, 'wait_time_estimate');
      if (verbose) console.error('[tool] wait_time_estimate ✓');
    }
    if (opts.placeOrder && whitelist.has('order_place')) {
      result.order = await callTool(client, 'order_place', {
        items: opts.placeOrder.items,
        customer_agent_sig: opts.placeOrder.customerAgentSig ?? '',
      });
      if (verbose) console.error('[tool] order_place ✓');
    }
  } finally {
    await client.close().catch(() => undefined);
  }
  return result;
};
