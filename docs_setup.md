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

# Set Up Development Environment

> Two more steps before you create your organisation and write your first TEE contract.

> [!NOTE]
>
> This page picks up where [Quickstart](https://docs.terminal3.io/developers/adk/get-started/quickstart.md) leaves off. Complete that first — you should already have an authenticated `T3nClient` and your `tenantDid` before starting here.

**1. Get your API key and DID**

If you haven't already, get your DID, download your API key, and claim test credits  from the [claim page](https://docs.terminal3.io/developers/adk/get-started/prerequisites/request-test-tokens.md) — it's self-serve, no approval needed.

**2. Install Rust + WASM toolchain**

[TEE contracts](https://docs.terminal3.io/t3n/how-t3n-works/tees.md#tee-contract) are compiled to WebAssembly (WASM) binaries, built with the Rust toolchain.

If you don't already have `rustup`/`cargo` installed:

```bash theme={null}
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh   # choose the default option when prompted
source "$HOME/.cargo/env"
```

Then add the WASM target:

```bash theme={null}
rustup target add wasm32-wasip2          # WASI Preview 2 build target — a few seconds
cargo install wasm-tools                 # optional — inspect/verify the component
```

> [!NOTE]
>
> `cargo install wasm-tools` compiles roughly 100 crates from source and takes about 2 minutes with no progress output in between — that's normal, not a hang.

**3. Build a TenantClient from your session**

Contracts are registered and managed through a `TenantClient`, built around the `tenantDid` you already obtained in Quickstart — never construct or derive this value yourself.

Append this to the bottom of the same `quickstart.ts` you created in Quickstart — it needs `t3n` and `tenantDid` from that file's scope. See [Running the code samples in this guide](https://docs.terminal3.io/developers/adk/tips/running-code-samples.md) for the `cat >> quickstart.ts << 'EOF'` pattern:

```bash theme={null}
cat >> quickstart.ts << 'EOF'

import { TenantClient, getNodeUrl } from "@terminal3/t3n-sdk";

const tenant = new TenantClient({
  t3n,                    // the T3nClient you already authenticated in Quickstart
  baseUrl: getNodeUrl(),  // the active node from setEnvironment()
  tenantDid,               // did.value from Quickstart — never hardcode
});

await tenant.tenant.me(); // throws if something's wrong; confirms the client actually works
console.log("TenantClient ready.");
EOF
```

> [!NOTE]
>
> **`me()` lives on `tenant.tenant`, not `tenant` directly.** `TenantClient` exposes `tenant`/`maps`/`contracts`/`token` as sub-namespaces — `me()` and `claim()` are on the `tenant` sub-namespace (`TenantNamespace`), so the call is `tenant.tenant.me()`.

Run it the same way as before — `npx tsx quickstart.ts` — and confirm you see `TenantClient ready.` printed after your `tenantDid` line.

> [!WARNING]
>
> **This authenticates you to manage your own deployment** — a different job from agent authentication. The DID must equal the one admitted as a tenant in `idx:_tenants`: exactly the `tenantDid` you already have from Quickstart.

## What's next

Continue to [Create Your Organisation](https://docs.terminal3.io/developers/adk/get-started/create-organisation.md), then [Write your first TEE contract](https://docs.terminal3.io/developers/adk/get-started/walkthrough/write-contract.md).


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.