# Step 6 — Pause Vault contract on T3N testnet (agent-vault-starter WASM)

Date: 2026-12-17 (UTC). Testnet only. No secrets in this file.

## Contract
| Field | Value |
|---|---|
| Contract tail | `pausevault` |
| Canonical contract name | `z:6ec29eeb5cb122d05e006391d2c954b2390032ed:pausevault` |
| Version | `0.1.0` |
| Numeric `contract_id` | `1314` |
| Lifecycle status | `active` |
| WASM | `agent-vault-starter/target/wasm32-wasip2/release/agent_vault_starter.wasm` (228,458 bytes) |
| WASM SHA-256 (host-reported) | `ecb4dc055afa2737482d6789f2ab94ae98c50211d08d61458671ab9272a5eb12` |
| Functions | `store`, `check`, `forget` (from the starter WIT) |

Registration used the exact documented shape — no SDK deviations:

```ts
await tenant.contracts.register({ tail: "pausevault", version: "0.1.0", wasm })
// -> {"name":"z:6ec29eeb5cb122d05e006391d2c954b2390032ed:pausevault","contract_id":1314}
```

## Private map + ACL
The starter reads/writes map tail `vault` (`VAULT_MAP_TAIL = "vault"` in `src/logic.rs`), so the
canonical map name is `z:6ec29eeb5cb122d05e006391d2c954b2390032ed:vault` — the map tail is `vault`,
**not** `pausevault`.

| Field | Value |
|---|---|
| Map canonical name | `z:6ec29eeb5cb122d05e006391d2c954b2390032ed:vault` |
| Map tail | `vault` |
| Visibility | `private` |
| Writers | `{ "only": [1314] }` (contract 1314 only) |
| Readers | `{ "only": [1314] }` (contract 1314 only; explicitly set because the KV governor defaults to deny) |
| Status after creation | `active` |

`tenant.maps.create({ tail: "vault", visibility: "private", writers: { only: [1314] }, readers: { only: [1314] } })`
→ `{"map_name":"z:6ec29eeb5cb122d05e006391d2c954b2390032ed:vault"}`.

## Steps run
Scripts: `step6_register.ts` (register + map), `step6_invoke.ts` (store/check/grant/invoke/log/balance).

Commands (secrets loaded from `~/.hermes/secrets`, never printed):
```bash
export PATH=/home/ubuntu/swarm/node/bin:$PATH
set -a; . /home/ubuntu/.hermes/secrets/master.env; set +a
set -a; . /home/ubuntu/.hermes/secrets/t3n_runtime.env; set +a
npx tsx step6_register.ts
npx tsx step6_invoke.ts
npx tsx step6_status.ts
```

### 1. `store` as tenant (data owner, self-call, no grant)
Input: `agent-vault-starter/examples/customer.json` (fictional customer Alex Example).
Result:
```json
{"stored":true}
```
Activity log: seq `460448`, human tenant, `pausevault store success`, custom `{"vault_op":"store"}`.

### 2. `check` as tenant (self-call)
Input: `agent-vault-starter/examples/rules.json` (`min_age:18`, `residency_in:["GB","IE"]`,
`kyc_verified:true`, `id_not_expired:true`, `min_monthly_income_cents:300000`,
`account_open_min_months:12`).
Result:
```json
{"answers":{"account_open_min_months":true,"id_not_expired":true,"kyc_verified":true,"min_age":true,"min_monthly_income_cents":true,"residency_in":true}}
```
Activity log: seq `460450`, human tenant, `pausevault check success`,
custom `{"all_passed":"true","rules_asked":"6","vault_op":"check"}`.

### 3. Grant org agent `check` ONLY
Agent: `did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566` ("Kavach Guard").
```ts
await t3n.updateMemberDelegation(
  fanOutGrant<BoundGrant>(
    {
      grantee: "did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566",
      contract_id: "z:6ec29eeb5cb122d05e006391d2c954b2390032ed:pausevault",
      scopes: [],
      allowed_hosts: [],
      version_req: "0.1.0",
    },
    ["check"],
  ),
);
```
Result: accepted; `preservedRows` retained the 4 pre-existing delegation rows
(tenant → voicepay authorize-payment, agent → voicepay authorize-payment,
org → tee:user/contracts get-profile, org → tee:user/contracts get-profile-fields-name-only).
No grant for `store`, `forget`, other functions, other contracts, or any egress host.
Activity log: seq `460455`, `member-delegation-update success`.

### 4. `check` as the agent (stateless invoke with agent API key)
`invoke({ baseUrl: getNodeUrl(), apiKey: <T3N_AGENT_API_KEY>, request: { contract_id: "z:6ec29eeb…32ed:pausevault", contract_version: "0.1.0", function_name: "check", pii_did: "did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed", input: <rules> } })`
Result:
```json
{"answers":{"account_open_min_months":true,"id_not_expired":true,"kyc_verified":true,"min_age":true,"min_monthly_income_cents":true,"residency_in":true}}
```
One-line: agent `check` → **ALL TRUE** (6/6 rules), yes/no answers only, no record values returned.

Activity log (filtered `custom: { vault_op: "check" }` → 2 entries):
- seq `460458` — `caller_type=agent`, actor `did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566`, on_behalf_of `did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed`, `check`, `success`, custom `{"all_passed":"true","rules_asked":"6","vault_op":"check"}`. Billed to the agent.
- seq `460450` — `caller_type=human`, tenant self-check, `success`, same custom labels.

### 5. Agent tries `store` — refused before the contract runs
`invoke(... function_name: "store", pii_did: tenantDid, input: {})` →
`invoke request failed: server returned HTTP 403` (`InvokeError.status = 403`; SDK intentionally drops the body).
Activity log: seq `460459`, `caller_type=agent`, actor agent, on_behalf_of tenant,
`z:…:pausevault store denied`.

### 6. Contract inventory
`tenant.contracts.list()` →
`flight-walkthrough`, `flight`, `pausevault`, `voicepay` (all under `z:6ec29eeb…32ed:`).

## Balances (testnet credits)
- Tenant available: **9,195.053343** credits (reserved 0, `credit_exhausted=false`) after this step.
  Before Step 6 (end of onboarding): 11,216.689637. Drop of 2,021.636294 covers WASM registration,
  map creation, self `store`/`check`, grant, and session calls.
- Agent: funded 500 credits in onboarding; the agent `check` call (seq 460458) was billed to the
  agent. The stateless agent API key cannot read a balance row (only the tenant session's
  `getBalance()` is exposed), so the exact agent remainder is not queried here.

## Runtime env updates
Appended to `~/.hermes/secrets/t3n_runtime.env` (chmod 600):
- `T3N_CONTRACT_PAUSEVAULT=z:6ec29eeb5cb122d05e006391d2c954b2390032ed:pausevault`
- `T3N_CONTRACT_PAUSEVAULT_VERSION=0.1.0`
- `T3N_CONTRACT_PAUSEVAULT_ID=1314` (recorded because `contract_id` is only returned at registration)

## Notes / limits
- `z:…:vault` map is contract-only readable/writable (`{ only: [1314] }`); the tenant's
  control-plane `maps.entryGet` is also subject to the ACL (only contract 1314 is listed as reader),
  so verification of stored data was done through the contract's `check` answer, not by reading the map.
- `store`/`forget` reject any delegated caller inside the contract as well as at the node
  (node returns 403 `function_not_delegated` before execution).
- This is the untouched upstream `agent-vault-starter` (Apache-2.0), serving as the contract proof
  before replacing it with the custom Kavach Family Vault contract.

## Next steps
1. Build the custom KavachVault contract (`set-policy`, `check-payment`, `forget`) over the same
   private-map pattern; register as version `0.1.1` at tail `pausevault` (new `contract_id`; point
   map ACL readers/writers at the new id via `tenant.maps.update("vault", …)`).
2. Re-issue the agent grant with `version_req` `0.1.1` and only `check-payment`.
3. Wire Kavach Voice: payment check → TEE verdict → guardian alert → hash-chained audit.
4. Add tests/CI + proof pack, then make the repo public at submission.
