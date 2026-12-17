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

# 5. Test your TEE contract

**Unit tests (Rust):**

All of the vault's rules live in `src/logic.rs`, which never calls the host, so `cargo test` runs them natively — no node, no WASM. The host calls in `lib.rs` only run on `wasm32`; the end-to-end check is the store → grant → check flow on the [previous page](https://docs.terminal3.io/developers/adk/get-started/walkthrough/invoke-contract.md).

From the `agent-vault-starter` folder:

```bash theme={null}
cargo test
```

A few of the tests in `tests/logic.rs`:

```rust theme={null}
use agent_vault_starter::logic::*;

const CUSTOMER: &[u8] = include_bytes!("../examples/customer.json");
const RULES: &[u8] = include_bytes!("../examples/rules.json");

#[test]
fn answers_never_contain_a_value() {
    let answers = evaluate(&customer(), &parse_rules(RULES).unwrap(), at(2026, 11, 17)).unwrap();
    let out = serde_json::to_string(&answers).unwrap();
    for value in ["Alex", "1990", "GB82", "452300", "385000", "London", "alex@example.com", "Example Ltd"] {
        assert!(!out.contains(value), "{value} leaked into {out}");
    }
}

#[test]
fn age_turns_on_the_birthday() {
    let rules = ask(r#"{"min_age":36}"#);
    assert!(!evaluate(&customer(), &rules, at(2026, 4, 11)).unwrap()["min_age"]);
    assert!(evaluate(&customer(), &rules, at(2026, 4, 12)).unwrap()["min_age"]);
}

#[test]
fn agent_cannot_store_or_forget() {
    let user = [0x11; 20];
    assert_eq!(self_only_key(Some(&user), true), Err(VaultError::DelegatedCallerNotAllowed));
    assert_eq!(self_only_key(None, false), Err(VaultError::NoCallingUser));
}
```

`at(y, m, d)` turns a date into cluster seconds, so time-dependent rules are tested on exact boundaries instead of whatever today is.

**Test checklist:**

* Happy path: `store` the example customer, then `check` with `examples/rules.json` returns `true` for every rule.
* No values out: `check` answers, error messages and log lines never contain a field value — including validation errors on `store`, which name the field only.
* Boundaries: age turns on the birthday, an ID is valid on its expiry date and not the day after, account tenure counts whole months.
* Caller rules: `store` and `forget` refuse a delegated call; `check` reads only the calling customer's record, never a DID from the input.
* Input hygiene: unknown fields in the record or the rules are rejected, an empty `rules` object is rejected, and the flag rules accept only `true`.
* Grant boundary (on testnet): an agent granted only `check` is refused on `store`.


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.