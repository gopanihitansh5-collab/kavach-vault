---
agent:
  instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
  endpoint: https://docs.terminal3.io/.well-known/search?q={query}
  method: GET
  documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
---

> ## Documentation Index
> Fetch the complete documentation index at: https://docs.terminal3.io/llms.txt
> Use this file to discover all available pages before exploring further.

# 3. Register your TEE contract

Registration uploads the WASM component you built in [Step 2](https://docs.terminal3.io/developers/adk/get-started/walkthrough/build-contract.md) and gives it a tenant-local name. After this step, T3N knows about your contract and gives you a numeric `contract_id`, which you then use to create the `vault` map the contract reads and writes.

This code goes back in `quickstart.ts` — the Node/TypeScript project from Quickstart — not in the `agent-vault-starter` Rust repo. Append it to the bottom using the `cat >> quickstart.ts << 'EOF'` pattern from [Running the code samples in this guide](https://docs.terminal3.io/developers/adk/tips/running-code-samples.md).

Before you run this code, make sure you have:

* An authenticated `TenantClient` named `tenant`. If you have not created one yet, complete [Quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart.md) and [Set Up Dev Env](https://docs.terminal3.io/developers/adk/get-started/prerequisites/set-up-dev-env.md) first.
* A compiled WASM file at `target/wasm32-wasip2/release/agent_vault_starter.wasm`, **inside the separate `agent-vault-starter` folder you cloned** in [Write your TEE contract](https://docs.terminal3.io/developers/adk/get-started/walkthrough/write-contract.md) — not inside your Node project.
* Your `tenantDid`, for example `did:t3n:abcdef0123456789abcdef0123456789abcdef01`.

## Choose a contract tail

The `tail` is the local name of your contract inside your tenant namespace. Pass only the part after `z:<tid>:`. This walkthrough uses the tail `vault`, which becomes:

```text theme={null}
z:<tid>:vault
```

Do not include `z:<tid>:` in the `tail`; the SDK and host derive that from the authenticated tenant.

A tail may contain letters, digits, `_`, `-`, and `.` — but **not** `/`. The SDK rejects slashes (`tail must match /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}$/`).

Pick a stable tail for each contract you plan to maintain. When you register a new build at the same tail, increase the `version` value; changing the tail creates a separate contract entry.

> [!NOTE]
>
> Keep tails short and simple (a few words, hyphen-separated) rather than long or descriptive. The full canonical name (`z:<tid>:<tail>`) gets reused downstream in places like delegation grants, and a handful of teams have hit unexpectedly-strict length limits further down the pipeline when using long tails. The 128-character limit above is enforced at registration; treat it as a ceiling, not a target.

> [!NOTE]
>
> A contract and a map are named separately, so the contract `z:<tid>:vault` and the map `z:<tid>:vault` it stores records in don't collide.

## Register the WASM

```bash theme={null}
cat >> quickstart.ts << 'EOF'

import { readFile } from "fs/promises";

// Path to the .wasm file INSIDE your cloned agent-vault-starter folder,
// relative to quickstart.ts. Adjust this if you cloned it somewhere else.
const WASM_PATH = "../agent-vault-starter/target/wasm32-wasip2/release/agent_vault_starter.wasm";
const CONTRACT_TAIL = "vault";
const CONTRACT_VERSION = "0.1.0";

const tenantId = tenantDid.slice("did:t3n:".length);
const contractName = `z:${tenantId}:${CONTRACT_TAIL}`;

if (process.argv.includes("--register")) {
  let contractId: number | undefined;
  try {
    const result = await tenant.contracts.register({
      tail: CONTRACT_TAIL,
      version: CONTRACT_VERSION,
      wasm: await readFile(WASM_PATH),
    });
    contractId = result.contract_id; // numeric — needed for the map ACL below, and shown only here
    console.log(`registered ${contractName} as contract id ${contractId} — save it: CONTRACT_ID=${contractId}`);
  } catch (err) {
    // Safe to re-run: this version is already registered, so there's nothing to do.
    if (!/not higher than current version/i.test(String((err as Error).message))) throw err;
    console.log(`${contractName} ${CONTRACT_VERSION} is already registered. To register a new build, raise CONTRACT_VERSION.`);
  }

  if (contractId !== undefined) {
    // Private map, readable and writable only by this contract id.
    const acl = { writers: { only: [contractId] }, readers: { only: [contractId] } }; // readers is REQUIRED — the KV governor defaults to deny
    try {
      await tenant.maps.create({ tail: "vault", visibility: "private", ...acl });
      console.log(`created map z:${tenantId}:vault for contract id ${contractId}`);
    } catch (err) {
      // The map is left over from an earlier registration: point it at the new contract id.
      if (!/already.?exists/i.test(String((err as Error).message))) throw err;
      await tenant.maps.update("vault", acl);
      console.log(`map z:${tenantId}:vault already existed — now granted to contract id ${contractId}`);
    }
  }
}
EOF
npx tsx quickstart.ts --register
```

`WASM_PATH` above assumes you cloned `agent-vault-starter` as a sibling folder next to your Node project (i.e. `../agent-vault-starter/...` from `quickstart.ts`) — if you put it somewhere else, update the path accordingly. The `--register` flag keeps later runs of `quickstart.ts` from registering again, and running `--register` a second time is harmless: an already-registered version is skipped.

Keep the `contract_id` it prints. T3N returns it only from `register`, and there's no call to look it up later.

> [!NOTE]
>
> Registration does not run your code, create maps, or grant anyone access. It only stores the component and records the versioned contract entry for your tenant — which is why the map is created as a separate call straight after.

## Create the vault map

The contract reads and writes `z:<tid>:vault`, and that map must exist before the first `store`. The call above creates it **private**, readable and writable only by your contract's `contractId`:

* `readers` **must** be set explicitly — leave it off and the contract's own reads fail with `AccessDenied`.
* If the map already exists (you registered before, then raised `CONTRACT_VERSION`), the code updates its `readers` and `writers` to the new `contractId` instead of failing on `map already exists`.
* There are no secrets to seed: this contract makes no outbound calls.

See [Create Tenant KV maps](https://docs.terminal3.io/developers/adk/tips/create-kv-maps.md) for visibility options and the owner's control-plane access.

## What T3N stores

The register payload is just `{ tail, version, wasm }`; there is no manifest.

Host-side, T3N:

1. Stores the WASM blob in content-addressed storage.
2. Allocates a numeric `ContractId`.
3. Records the contract under your tenant registry.

Your contract's capabilities come from the host interfaces it imports in `world.wit`, not from this registration request. See [Capabilities come from your WIT imports](https://docs.terminal3.io/developers/adk/tips/capabilities-from-wit-import.md).

> [!WARNING]
>
> **Re-registering a tail allocates a new `contract_id`.** Unpinned calls resolve to the *latest* registered version (that's what `getContractVersion()` returns); if you need a specific version, pass it explicitly to `contracts.execute()` and it will be honored. The real gotcha is the id: there is currently no API to fetch a tail's current `contract_id` after re-registering, so the `vault` map's ACL keeps pointing at the old `contract_id` unless you move it. The `--register` code above does that for you when you raise `CONTRACT_VERSION`; if you register some other way, update the map's `readers` and `writers` with `tenant.maps.update`. Either way, keep a record of each `contract_id` your tenant registers.

## First-run troubleshooting

| Error or symptom | What it usually means | What to do |
| - | - | - |
| `ENOENT: no such file or directory` | The WASM path is wrong, or the contract was not built yet — a common cause is `WASM_PATH` pointing into your Node project instead of across to the separate `agent-vault-starter` folder. | Re-run Step 2 and confirm the path with `ls -lh <path-to-agent-vault-starter>/target/wasm32-wasip2/release/*.wasm`, then check `WASM_PATH` is relative to where `quickstart.ts` actually runs from. |
| `tenant not found` | The session DID does not match an admitted tenant — you constructed or derived `tenantDid` instead of reading it from the session. | Read `tenantDid` from `did.value` after authenticating (see [Quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart.md)), then rebuild `TenantClient` with it. Confirm with `tenant.tenant.me()`. |
| `version <x> is not higher than current version <y>` (or `… is already registered` from the code above) | You already registered this tail with the same or a higher version — for example on an earlier run, or from an earlier project on the same account. | If it's the build you want, carry on: the contract is there. To register a new build, set `CONTRACT_VERSION` above `<y>`, for example `0.1.1`, and run `--register` again; the code moves the `vault` map to the new contract id. |
| `store` or `check` fails with `AccessDenied` on `z:<tid>:vault` | The map does not exist yet, or its ACL does not include this `contractId` (for example after a re-registration). | Create the map with the returned `contractId`, or add the new id to `readers` and `writers` with `tenant.maps.update`. |
| A previously-working pinned-version call starts failing or behaving unexpectedly | An explicit pinned version is honored by `contracts.execute()`, so a pinned call failing usually means that version was never successfully registered/executable — not that it was shadowed. | Verify the pinned version is actually registered and executable; for the default (unpinned) path, `getContractVersion()` returns the latest registered version. |

The contract is registered and its map exists. Next, [store a record, grant your agent and let it check](https://docs.terminal3.io/developers/adk/get-started/walkthrough/invoke-contract.md).


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.