import assert from "node:assert/strict";
import { test } from "node:test";
import { createAgentInvoker, createOwnerInvoker, createLiveInvokers, toVaultError } from "../src/invokers.ts";
import { VaultError } from "../src/types.ts";

test("owner invoker sends the expected executeAndDecode request and unwraps errors", async () => {
  const calls: any[] = [];
  const owner = createOwnerInvoker({
    t3n: {
      async executeAndDecode(args) {
        calls.push(args);
        return { policy_set: true };
      },
    },
    contractId: "z:6ec29eeb…32ed:pausevault",
    contractVersion: "0.1.1",
  });
  const res = await owner.invoke("set-policy", { currency: "GBP" });
  assert.deepEqual(res, { policy_set: true });
  assert.deepEqual(calls[0], {
    contract_id: "z:6ec29eeb…32ed:pausevault",
    contract_version: "0.1.1",
    function_name: "set-policy",
    input: { currency: "GBP" },
  });

  const failing = createOwnerInvoker({
    t3n: {
      async executeAndDecode() {
        throw new Error("invalid payment: amount_cents must be between 1 and 1000000000000");
      },
    },
    contractId: "z:…:pausevault",
    contractVersion: "0.1.1",
  });
  await assert.rejects(
    () => failing.invoke("check-payment", {}),
    (e: unknown) => e instanceof VaultError && e.code === "invalid_payment",
  );
});

test("agent invoker calls stateless invoke with pii_did and only allows check-payment", async () => {
  const calls: any[] = [];
  const agent = createAgentInvoker({
    contractId: "z:6ec29eeb…32ed:pausevault",
    contractVersion: "0.1.1",
    piiDid: "did:t3n:6ec29eeb…32ed",
    apiKey: "agent-key-placeholder",
    baseUrl: "https://node.example",
    transport: async (args) => {
      calls.push(args);
      return { verdict: "ALLOW", reasons: ["auto_approve"], payment_id: "p-1", hold: null, receipt: null };
    },
  });

  const res = await agent.invoke("check-payment", { amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries" });
  assert.equal((res as any).verdict, "ALLOW");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].baseUrl, "https://node.example");
  assert.equal(calls[0].apiKey, "agent-key-placeholder");
  assert.deepEqual(calls[0].request, {
    contract_id: "z:6ec29eeb…32ed:pausevault",
    contract_version: "0.1.1",
    function_name: "check-payment",
    pii_did: "did:t3n:6ec29eeb…32ed",
    input: { amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries" },
  });

  // Owner-only functions are refused locally before any call is spent.
  await assert.rejects(
    () => agent.invoke("set-policy", {}),
    (e: unknown) => e instanceof VaultError && e.code === "function_not_delegated",
  );
  assert.equal(calls.length, 1);
});

test("403 errors map to insufficient_credit or function_not_delegated", async () => {
  const forbidden = toVaultError({ status: 403, reason: "insufficient_credit", message: "server returned HTTP 403" }, "check-payment");
  assert.equal(forbidden.code, "insufficient_credit");
  const refused = toVaultError({ status: 403, message: "server returned HTTP 403" }, "set-policy");
  assert.equal(refused.code, "function_not_delegated");
  const plain = toVaultError(new Error("socket hang up"));
  assert.equal(plain.code, "contract_error");
  const ownerOnly = toVaultError(new Error("only the vault owner can do this for themselves; an agent cannot"));
  assert.equal(ownerOnly.code, "owner_only");
});

test("createLiveInvokers refuses an incomplete configuration", async () => {
  await assert.rejects(
    () => createLiveInvokers({ contractId: "", contractVersion: "0.1.1", tenantDid: "did:t3n:x", agentApiKey: "k" }),
    (e: unknown) => e instanceof VaultError && e.code === "config_error",
  );
  await assert.rejects(
    () => createLiveInvokers({ contractId: "z:…:pausevault", contractVersion: "0.1.1", tenantDid: "did:t3n:x", agentApiKey: "" }),
    (e: unknown) => e instanceof VaultError && e.code === "config_error",
  );
});
