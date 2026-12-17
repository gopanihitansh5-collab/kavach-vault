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

# 1. Write your TEE contract

> A private customer vault: the customer stores their details, and your agent can only ask yes/no questions about them.

Your first contract is one almost every T3N app needs: a **private vault**. A customer stores the kind of record a bank holds about them — name, date of birth, address, ID document, KYC status, account and income. Your agent can then ask yes/no questions ("over 18?", "KYC verified?", "income at least £3,000 a month?") and gets booleans back. It never sees a value.

Clone the reference implementation rather than typing the Rust by hand. It's a **separate project** from the Node/TypeScript app you built in Quickstart, so put it in its own folder alongside it, not inside it:

```bash theme={null}
cd ..                                                              # out of my-t3n-app, back to a shared parent folder
git clone https://github.com/Terminal-3/agent-vault-starter.git
cd agent-vault-starter
```

A TEE contract is a Rust crate compiled to a WASM **component**. It exports its functions through a `contracts` WIT interface and imports only the host capabilities it needs.

> [!NOTE]
>
> Key concepts and tips before starting:
>
> * [Storage namespace](https://docs.terminal3.io/t3n/how-t3n-works/z-namespace.md)
> * [Host API](https://docs.terminal3.io/t3n/how-t3n-works/host-api.md)
> * [Create Tenant KV maps](https://docs.terminal3.io/developers/adk/tips/create-kv-maps.md)
> * [Capabilities come from your WIT imports](https://docs.terminal3.io/developers/adk/tips/capabilities-from-wit-import.md)

## Repository structure

```
agent-vault-starter/
├── src/
│   ├── lib.rs          ← wit-bindgen entry point + Guest impl: store, check, forget
│   └── logic.rs        ← record validation, caller rules and the yes/no checks (no host calls)
├── tests/logic.rs      ← unit tests, run natively with cargo test
├── examples/
│   ├── customer.json   ← a fictional customer record
│   └── rules.json      ← a check input
├── wit/
│   ├── world.wit       ← the world your contract exports + the host interfaces it imports
│   └── deps/           ← vendored host interface packages (host-interfaces, host-tenant)
└── Cargo.toml
```

The packages under `wit/deps/` define the host ABI your contract links against. They're vendored from the Trinity release the public testnet runs (`testnet-v1.0.12`): `host:interfaces@2.4.0` and `host:tenant@2.0.0`.

## The three functions

| Function | Who may call it | What it does |
| - | - | - |
| `store` | The customer, for themselves | Validates the record and saves it to `z:<tid>:vault` under the customer's DID |
| `check` | The customer, or an agent they granted | Answers the rules asked with `true` / `false` |
| `forget` | The customer, for themselves | Deletes the customer's record |

## Files

### world.wit — declare your interface + host imports

```wit theme={null}
package z:agent-vault@0.1.0;

// tenant-base only: no HTTP, so a stored record can never leave the enclave
// through this contract.
world agent-vault {
  import host:tenant/tenant-context@2.0.0;
  import host:interfaces/logging@2.4.0;
  import host:interfaces/kv-store@2.4.0;

  export contracts;
}

interface contracts {
  // Uniform 3-field envelope used by every node-callable contract.
  //   input        — JSON arguments for this function, as bytes
  //   user-profile — None for tenant contracts (profile is resolved host-side)
  //   context      — node-minted DynamicContext (trusted), as bytes
  record generic-input {
    input:        option<list<u8>>,
    user-profile: option<list<u8>>,
    context:      option<list<u8>>,
  }

  store:  func(req: generic-input) -> result<list<u8>, string>;
  check:  func(req: generic-input) -> result<list<u8>, string>;
  forget: func(req: generic-input) -> result<list<u8>, string>;
}
```

[The interfaces you import here are your contract's entire capability set](https://docs.terminal3.io/developers/adk/tips/capabilities-from-wit-import.md) — there is no separate manifest. These three are the `tenant-base` world: who is calling, logging, and your own maps. With no `http` import, nothing this contract holds can be sent anywhere — the host refuses to load a contract that imports an interface its world doesn't provide.

### Cargo.toml — compile to a WASM component

```toml theme={null}
[package]
name = "agent-vault-starter"
version = "0.1.0"
edition = "2021"

# crate-type cdylib is what makes the wasm32-wasip2 target emit a WASM
# *component* (not a bare module). Keep "lib" too so the logic stays
# unit-testable natively.
[lib]
crate-type = ["cdylib", "lib"]

[dependencies]
wit-bindgen = { version = "0.49", default-features = false, features = ["macros", "realloc"] }
serde = { version = "1.0", default-features = false, features = ["derive", "alloc"] }
serde_json = { version = "1.0", default-features = false, features = ["alloc"] }
hex = { version = "0.4", default-features = false, features = ["alloc"] }

# Small, self-contained artifact — keeps registration under the size cap.
[profile.release]
opt-level = "s"
lto = true
codegen-units = 1
strip = true
panic = "abort"
```

### The customer record

`examples/customer.json` is what `store` accepts — a fictional customer with the fields a bank keeps for KYC and lending decisions:

```json theme={null}
{
  "full_name": "Alex Example",
  "date_of_birth": "1990-04-12",
  "nationality": "GB",
  "residential_address": { "line1": "1 Sample Street", "city": "London", "postcode": "EC1A 1AA", "country": "GB" },
  "email": "alex@example.com",
  "phone": "+44 7700 900123",
  "national_id": { "type": "passport", "number": "000000000", "issuing_country": "GB", "expires_on": "2031-04-11" },
  "kyc": { "status": "verified", "verified_on": "2025-01-20" },
  "account": {
    "iban": "GB82WEST12345698765432", "sort_code": "12-34-56", "account_number": "98765432",
    "type": "current", "currency": "GBP", "opened_on": "2019-06-03", "balance_cents": 452300
  },
  "employment": { "status": "employed", "employer": "Example Ltd", "monthly_net_income_cents": 385000 },
  "tax_residency": "GB"
}
```

`logic.rs` deserialises this into a `CustomerRecord` with `deny_unknown_fields`, then checks dates, country codes and currency. Validation errors name the field, never the value.

### lib.rs — dispatch each function

```rust theme={null}
wit_bindgen::generate!({
    world: "agent-vault",
    path: "wit",
    generate_all,
});

use exports::z::agent_vault::contracts::{GenericInput, Guest};
use host::interfaces::{kv_store, logging};
use host::tenant::tenant_context;

// kv-store calls take the FULL map name: z:<hex tenant DID>:vault.
fn vault_map() -> String {
    format!("z:{}:vault", hex::encode(tenant_context::tenant_did()))
}

struct Component;

impl Guest for Component {
    fn store(req: GenericInput) -> Result<Vec<u8>, String> {
        // Refused on a delegated call: only the customer writes their own row.
        let key = logic::self_only_key(tenant_context::calling_user_did().as_deref(), tenant_context::is_delegated())
            .map_err(|e| e.to_string())?;
        let record = logic::parse_record(input(&req)?).map_err(|e| e.to_string())?;
        let bytes = serde_json::to_vec(&record).map_err(|e| e.to_string())?;
        kv_store::put(&vault_map(), &key, &bytes)?;
        logging::info("store: customer record saved")?; // never log a value
        reply(json!({ "stored": true, "custom": { "vault_op": "store" } }))
    }

    fn check(req: GenericInput) -> Result<Vec<u8>, String> {
        // The record of whoever is being acted for — on an agent's call, the
        // customer who granted it. The agent cannot name anyone else.
        let key = logic::subject_key(tenant_context::calling_user_did().as_deref()).map_err(|e| e.to_string())?;
        let rules = logic::parse_rules(input(&req)?).map_err(|e| e.to_string())?;
        let bytes = kv_store::get(&vault_map(), &key)?.ok_or_else(|| VaultError::NoRecord.to_string())?;
        let record: logic::CustomerRecord =
            serde_json::from_slice(&bytes).map_err(|_| VaultError::CorruptRecord.to_string())?;
        let answers = logic::evaluate(&record, &rules, tenant_context::cluster_timestamp_secs())
            .map_err(|e| e.to_string())?;
        let all_passed = answers.values().all(|ok| *ok);
        reply(json!({
            "answers": answers,
            // Lifted off the response by the node and stored as labels on
            // this call's activity-log entry.
            "custom": { "vault_op": "check", "rules_asked": answers.len().to_string(), "all_passed": all_passed.to_string() },
        }))
    }

    fn forget(_req: GenericInput) -> Result<Vec<u8>, String> {
        let key = logic::self_only_key(tenant_context::calling_user_did().as_deref(), tenant_context::is_delegated())
            .map_err(|e| e.to_string())?;
        let deleted = kv_store::delete(&vault_map(), &key)?;
        logging::info("forget: customer record deleted")?;
        reply(json!({ "deleted": deleted, "custom": { "vault_op": "forget" } }))
    }
}

export!(Component);
```

The host bindings live under `crate::host::*` and the exported interface under `crate::exports::*` — both generated by the macro from `wit/`. In the repository this sits inside a `#[cfg(target_arch = "wasm32")]` module, so `cargo test` can run the logic natively.

### Who is calling: `tenant-context`

Three accessors decide everything about access:

| Accessor | On a call you make yourself | On your agent's call for a customer |
| - | - | - |
| `calling_user_did()` | You | The customer (the `pii_did` the agent named, accepted only if that customer granted it) |
| `authenticated_did()` | You | The agent |
| `is_delegated()` | `false` | `true` |

So the vault keys every record by `hex(calling_user_did)`. `store` and `forget` refuse when `is_delegated()` is true, and `check` reads only the record of `calling_user_did`. Which functions an agent may call at all is decided by the customer's grant before your code runs — the contract's own checks are a second line.

### logic.rs — the yes/no rules

`check` takes `{ "rules": { … } }` and answers only the rules present:

| Rule | Example | True when |
| - | - | - |
| `min_age` | `18` | The customer is at least this old today |
| `residency_in` | `["GB", "IE"]` | The residential address country is in the list |
| `nationality_in` | `["GB"]` | The nationality is in the list |
| `kyc_verified` | `true` | KYC status is `verified` |
| `id_not_expired` | `true` | The ID document expires today or later |
| `min_balance_cents` | `100000` | The account balance is at least this, in minor units |
| `min_monthly_income_cents` | `300000` | Monthly net income is at least this, in minor units |
| `account_open_min_months` | `12` | The account has been open at least this many whole months |
| `employed` | `true` | Employment status is `employed` or `self_employed` |

"Today" is `cluster_timestamp_secs()`, the cluster's agreed time, so every node gives the same answer. The response is one boolean per rule asked:

```json theme={null}
{ "answers": { "id_not_expired": true, "kyc_verified": true, "min_age": true, "min_monthly_income_cents": true } }
```

## Key design rules

* Export functions on the `contracts` interface. Each takes `generic-input` and returns `result<list<u8>, string>` — JSON bytes on success, an error string on failure. There is **no** `dispatch` function and **no** `ContractError` enum.
* `kv-store` calls take the **full** `z:<tid>:<map>` name. Build it at runtime by hex-encoding `tenant_context::tenant_did()`, which returns raw bytes. The map must exist before the contract reads or writes it — you create it in [Step 3](https://docs.terminal3.io/developers/adk/get-started/walkthrough/register-contract.md).
* Key a customer's data by `calling_user_did()`, never by a DID taken from the input, so an agent can only ever reach the customer who granted it.
* Return answers, not values, and never put a value in a log line, an error or a `custom` label.
* Import only the host interfaces you use — they are your contract's entire capability set.

## Going further

When your contract needs to reach the outside world, it moves to a world with HTTP:

* [Outbound HTTP is authorized by the user, not the contract](https://docs.terminal3.io/developers/adk/tips/outbound-http-auth-by-user.md)
* [Seed an API key into the secrets map](https://docs.terminal3.io/developers/adk/tips/seed-api-key.md)
* [Placeholders in outbound calls](https://docs.terminal3.io/developers/adk/tips/placeholders-outbound-calls.md) — send a customer's details to an API without your contract ever holding them
* [Flight Booking](https://docs.terminal3.io/developers/adk/use-cases/flight-booking.md) — a complete contract that does all three, on top of this setup


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.