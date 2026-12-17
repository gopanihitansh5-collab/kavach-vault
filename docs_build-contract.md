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

# 2. Build your TEE contract

This step turns the Rust contract from [Step 1](https://docs.terminal3.io/developers/adk/get-started/walkthrough/write-contract.md) into a WASM component. Run these commands below from the contract repository root, where `Cargo.toml` and `wit/world.wit` live.

> [!NOTE]
>
> You do not need `cargo-component`. With `crate-type = ["cdylib", "lib"]` in `Cargo.toml`, the `wasm32-wasip2` target emits a WASM component that T3N can inspect and register.

## Build the release artifact

Install the WASI Preview 2 target once per machine, then build the release artifact:

```bash theme={null}
rustup target add wasm32-wasip2
cargo build --target wasm32-wasip2 --release
```

Cargo writes the component to `target/wasm32-wasip2/release/`. If your package name contains hyphens, Cargo converts them to underscores in the file name. The `agent-vault-starter` package therefore builds to:

```bash theme={null}
target/wasm32-wasip2/release/agent_vault_starter.wasm
```

Confirm the file exists before moving on:

```bash theme={null}
ls -lh target/wasm32-wasip2/release/*.wasm
```

The `.wasm` file is the artifact you pass to `tenant.contracts.register` in [Step 3](https://docs.terminal3.io/developers/adk/get-started/walkthrough/register-contract.md).

## Verify the component interface

Use `wasm-tools` to print the component's WIT interface:

```bash theme={null}
wasm-tools component wit target/wasm32-wasip2/release/agent_vault_starter.wasm
```

The output should include the host interfaces you imported in `wit/world.wit`, and your exported interface:

```wit theme={null}
import host:tenant/tenant-context@2.0.0;
import host:interfaces/logging@2.4.0;
import host:interfaces/kv-store@2.4.0;
...
export z:agent-vault/contracts@0.1.0;
```

You'll also see a list of `wasi:*` imports (`wasi:io`, `wasi:cli`, …). Rust's standard library adds those, and the host provides them; they aren't capabilities you need to declare.

If `wasm-tools` is not installed yet:

```bash theme={null}
cargo install wasm-tools
```


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.