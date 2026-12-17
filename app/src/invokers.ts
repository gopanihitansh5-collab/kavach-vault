/**
 * Live T3N invokers + error normalisation.
 *
 * Two caller identities are involved in every household:
 *   - OWNER  — the guardian's own session (T3N_API_KEY + handshake). Self-calls:
 *              set-policy, status, forget, and approving a hold via check-payment.
 *   - AGENT  — the org-owned agent ("Kavach Guard") calling statelessly with its own
 *              API key, on behalf of the member (`pii_did`). It can only ever call
 *              check-payment, because that is the only function its delegation grants.
 *
 * The T3N node refuses an un-delegated call with HTTP 403 before the contract runs;
 * the SDK deliberately drops the 403 body, so the app treats a bare 403 as
 * "forbidden or out of credit" and surfaces it as a VaultError.
 */

import { invoke, getNodeUrl } from "@terminal3/t3n-sdk";
import { VaultError, type VaultFunction, type VaultInvoker } from "./types.ts";

export interface OwnerInvokerOptions {
  /** An authenticated T3nClient (see t3.ts getClient()). */
  t3n: { executeAndDecode(args: Record<string, unknown>): Promise<unknown> };
  /** Canonical contract name, e.g. z:6ec29eeb…32ed:pausevault */
  contractId: string;
  contractVersion: string;
}

export interface AgentInvokerOptions {
  contractId: string;
  contractVersion: string;
  /** The member the agent acts for (the tenant DID in the single-household demo). */
  piiDid: string;
  /** The agent's own API key — never the tenant's T3N_API_KEY. */
  apiKey: string;
  baseUrl?: string;
  /** Injectable SDK call for tests; defaults to the real stateless invoke(). */
  transport?: (args: Record<string, unknown>) => Promise<unknown>;
}

/** Turn any SDK/contract/transport error into a VaultError with a stable code. */
export function toVaultError(err: unknown, fn?: VaultFunction): VaultError {
  if (err instanceof VaultError) return err;
  const e = err as { message?: string; status?: number; reason?: string; code?: string };
  const message = String(e?.message ?? err);
  const reason = String(e?.reason ?? "");
  const status = e?.status;

  if (/^invalid payment/i.test(message)) return new VaultError("invalid_payment", message);
  if (/^invalid policy/i.test(message)) return new VaultError("invalid_policy", message);
  if (/only the vault owner/i.test(message)) return new VaultError("owner_only", message);
  if (/no calling user/i.test(message)) return new VaultError("no_calling_user", message);
  if (status === 403 || e?.code === "function_not_delegated") {
    if (/insufficient|credit/i.test(reason) || /insufficient|credit/i.test(message)) {
      return new VaultError(
        "insufficient_credit",
        `insufficient credit: the T3N node refused ${fn ?? "the call"} (top up the caller's testnet credits)`,
      );
    }
    return new VaultError(
      "function_not_delegated",
      `forbidden: the T3N node refused ${fn ?? "the call"} before the contract ran (not delegated, or out of credit): ${message}`,
    );
  }
  return new VaultError("contract_error", message);
}

export function createOwnerInvoker(opts: OwnerInvokerOptions): VaultInvoker {
  return {
    role: "owner",
    async invoke<T = unknown>(fn: VaultFunction, input?: unknown): Promise<T> {
      try {
        const out = await opts.t3n.executeAndDecode({
          contract_id: opts.contractId,
          contract_version: opts.contractVersion,
          function_name: fn,
          input: input ?? {},
        });
        return out as T;
      } catch (err) {
        throw toVaultError(err, fn);
      }
    },
  };
}

export function createAgentInvoker(opts: AgentInvokerOptions): VaultInvoker {
  const transport = opts.transport ?? ((args: Record<string, unknown>) => invoke(args as never));
  return {
    role: "agent",
    async invoke<T = unknown>(fn: VaultFunction, input?: unknown): Promise<T> {
      if (fn !== "check-payment") {
        // Safety net: the agent's delegation only grants check-payment, and the node
        // would refuse anything else with 403. Refuse locally before spending a call.
        throw new VaultError("function_not_delegated", "function_not_delegated: agent may only call check-payment");
      }
      try {
        const out = await transport({
          baseUrl: opts.baseUrl ?? getNodeUrl(),
          apiKey: opts.apiKey,
          request: {
            contract_id: opts.contractId,
            contract_version: opts.contractVersion,
            function_name: fn,
            pii_did: opts.piiDid,
            input: input ?? {},
          },
        });
        return out as T;
      } catch (err) {
        throw toVaultError(err, fn);
      }
    },
  };
}

export interface LiveInvokerConfig {
  contractId: string;
  contractVersion: string;
  tenantDid: string;
  agentApiKey: string;
}

/**
 * Build the live owner + agent invokers for contract `pausevault` 0.1.1.
 * Calls getClient() lazily so importing this module costs nothing.
 */
export async function createLiveInvokers(cfg: LiveInvokerConfig): Promise<{ owner: VaultInvoker; agent: VaultInvoker }> {
  if (!cfg.contractId || !cfg.contractVersion || !cfg.tenantDid || !cfg.agentApiKey) {
    throw new VaultError("config_error", "missing live invoker config (contract id/version, tenant DID, agent API key)");
  }
  const { getClient } = await import("../../t3.ts");
  const { t3n } = await getClient();
  return {
    owner: createOwnerInvoker({ t3n: t3n as never, contractId: cfg.contractId, contractVersion: cfg.contractVersion }),
    agent: createAgentInvoker({
      contractId: cfg.contractId,
      contractVersion: cfg.contractVersion,
      piiDid: cfg.tenantDid,
      apiKey: cfg.agentApiKey,
    }),
  };
}
