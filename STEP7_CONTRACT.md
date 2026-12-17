# Step 7 — KavachVault 0.1.1 (custom TEE contract) on T3N testnet

Date: 2026-12-17 (UTC). Testnet only. No secrets in this file.

**Status: deployed and partially proven live.** Contract `pausevault` 0.1.1 (id **1315**) is
registered, the private vault map ACL points at it, the agent grant was narrowed to
`check-payment`, and a 15-check scenario ran with every receipt hash-chain verified offline.
The run then hit **testnet credits = 0** (tenant and agent), so the last three proofs
(monthly-limit block, after-forget check, grant-boundary refusal) are pending a top-up —
see `BLOCKERS.md` and "Pending" below.

## What the contract is

A family payment guardrail that lives inside the enclave. The guardian (the member) stores a
policy: currency, auto-approve line, hold (guardian-approval) band ceiling, monthly budget,
allowed categories, allowed/blocked merchants, optional daily transaction cap, optional hold
TTL. A delegated payment agent can only call `check-payment`, which answers
`ALLOW` / `HOLD` / `BLOCK` plus reason codes — never a policy value.

| Function | Who may call | What it does |
|---|---|---|
| `set-policy` | owner only (self-call) | validate + store the policy at `p:<hex(did)>` |
| `check-payment` | owner or a delegated agent | evaluate one payment; advance the audit chain; return a receipt |
| `status` | owner only | policy + this month's ledger + chain head (the dashboard view) |
| `forget` | owner only | delete all vault rows for that DID (policy, ledger, chain, holds, markers, 0.1.0 legacy row) |

Source: `contract/` (Rust crate `kavach-vault` 0.1.1). WIT package `z:kavach-vault@0.1.1`,
world `kavach-vault`, interface `contracts`; imports only
`host:tenant/tenant-context@2.0.0`, `host:interfaces/logging@2.4.0`, `host:interfaces/kv-store@2.4.0`
— tenant-base, **no HTTP**, so nothing in the vault can leave the enclave through this contract.

### Decision rules

Hard checks, in order (each returns BLOCK with its own reason code):

1. `currency_mismatch` — payment currency ≠ policy currency
2. `merchant_blocked` — merchant in `blocked_merchants`
3. `merchant_not_allowed` — `allowed_merchants` is set and merchant is not in it
4. `category_not_allowed` — category not in `allowed_categories`
5. `duplicate_payment` — a payment with this `payment_id` already executed (idempotency marker)
6. `amount_above_hold_limit` — amount > `hold_limit_cents`
7. `monthly_limit_exceeded` — `spent_cents + amount > monthly_limit_cents`
8. `daily_limit_reached` — `daily_limit` set and today's executed count already at the cap

Bands:

- `amount <= auto_approve_cents` → **ALLOW** (`auto_approve`), ledger charged, idempotency marker set
- `auto_approve_cents < amount <= hold_limit_cents` → **HOLD** (`guardian_approval_required`):
  - first time: a pending hold is created for this exact payment (expires after `hold_ttl_secs`, default 86 400)
  - pending + live: HOLD again; if a **delegated** caller sets `guardian_approved: true` the reasons
    add `approval_requires_owner` and the verdict stays HOLD
  - pending + expired: HOLD (`guardian_approval_required`, `hold_expired`) with a refreshed window
  - the **owner** calling with `guardian_approved: true` and the exact same amount/merchant/category/currency
    → **ALLOW** (`guardian_approved`), ledger charged, hold consumed
  - details differ from the stored hold → **BLOCK** (`hold_mismatch`)

Each evaluated check (= a stored policy exists) advances the member's audit chain by one
receipt: `seq` increments, `head = SHA-256(prev_head_hex + canonical_body)`, where
`canonical_body` is the fixed-order JSON
`{"seq":N,"at":SECS,"verdict":"ALLOW|HOLD|BLOCK","amount_cents":N,"currency":"XXX","merchant":"slug","category":"slug","payment_id":"id"}`
(`payment_id` is `""` when absent). The chain head lives in the enclave at `c:<hex(did)>`;
the receipt (`seq …, prev_head, head`) is returned to the caller for offline verification.
`check-payment` also sets the 32-byte chain head as the tx claims digest on a best-effort basis.

### Vault map keys (private map `z:<tenant>:vault`, contract-only)

| Key | Value |
|---|---|
| `p:<hex(did)>` | policy JSON |
| `c:<hex(did)>` | `{seq, head, next_hold_seq}` audit-chain meta |
| `l:<hex(did)>:<YYYY-MM>` | `{spent_cents, txn_count, day, day_txn_count}` monthly ledger (UTC) |
| `h:<hex(did)>:<payment_id>` | pending hold `{amount_cents, currency, merchant, category, created_at, expires_at}` |
| `e:<hex(did)>:<payment_id>` | executed marker (`"1"`) for idempotency |

`forget` also deletes the bare `hex(did)` key the 0.1.0 starter stored its record under.

## Build + tests

```bash
export PATH=/home/ubuntu/.cargo/bin:$PATH
cd contract && cargo test                                   # 25 passed
cargo build --target wasm32-wasip2 --release                # 3m54s
```

| Field | Value |
|---|---|
| WASM | `contract/target/wasm32-wasip2/release/kavach_vault.wasm` |
| WASM size | 233,156 bytes |
| WASM SHA-256 | `bc45907ed9002244e5cdbc52e1816c949544eb95c2b794d395908c8c2c1bb711` |
| Host-reported `wasm_sha256` | identical (`tenant.contracts.versions("pausevault")`) |
| Native tests | 25 passed (`cargo test`): policy/payment validation, every reason code, band boundaries, hold lifecycle (create/pending/expire/owner-approve/mismatch/budget), daily+monthly limits, UTC day/month boundaries, SHA-256 FIPS vectors, receipt chain linkage/tamper, caller rules, key scoping |

## Deployment

Scripts: `step7_deploy.ts` (register + move map ACL), `step7_invoke.ts` (scenario),
`receipts.ts` (offline chain verifier), `fund_agent.ts` (agent top-up), state in `.step7_state.json`.

```
tenant.contracts.register({ tail: "pausevault", version: "0.1.1", wasm })
→ {"name":"z:6ec29eeb…32ed:pausevault","contract_id":1315}

tenant.maps.update("vault", { writers: { only: [1315] }, readers: { only: [1315] } })
→ {} ; map status before/after: active   (was { only: [1314] })
```

`tenant.contracts.versions("pausevault")`: 0.1.1 active (wasm_sha256 `bc45907e…`) above 0.1.0
active (`ecb4dc05…`). The 0.1.0 contract (1314) is still registered but lost access to the map.

### Delegation (full-document rewrite)

`getMemberDelegation()` → filter out `(agent, pausevault)` → append
`{grantee: agent, contract_id: z:…:pausevault, function: "check-payment", scopes: [], allowed_hosts: [], version_req: "0.1.1"}`
→ `memberDelegationUpdate(doc)`.

| Row | Before | After |
|---|---|---|
| tenant → voicepay `authorize-payment` | kept | kept |
| agent → voicepay `authorize-payment` (v0.2.0) | kept | kept |
| agent → pausevault `check` (v0.1.0) | **present** | **removed** |
| agent → pausevault `check-payment` (v0.1.1) | — | **added** |
| org → user/contracts `get-profile`, `get-profile-fields-name-only` | kept | kept |

Dead end of the run: after seq 15 the agent's balance reached 0, so the next five agent calls
(p-11, p-12, the invalid input, `set-policy`, `forget`) returned HTTP 403 `reason=insufficient_credit`
— they are credit denials, not contract outcomes. They must be re-run after a top-up.

## Live scenario (policy = `contract/examples/policy.json`)

`GBP · auto 1,500 · hold 5,000 · monthly 25,000 · categories groceries/transport/education/bills ·
allowed merchants tesco, sainsburys, tfl, school-fees, thames-water · blocked bet365, casino · daily_limit 5 · hold_ttl 86 400`

Run log: `proof/step7_contract_run.log`. 15 receipts, chain verified from genesis:

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | agent | p-1 tesco groceries 1,250 | ALLOW | `auto_approve` |
| 2 | agent | p-2 school-fees education 4,200 | HOLD | `guardian_approval_required` (hold created, expires 1797608935) |
| 3 | agent | p-3 tesco groceries 12,000 | BLOCK | `amount_above_hold_limit` |
| 4 | agent | p-4 bet365 groceries 900 | BLOCK | `merchant_blocked` |
| 5 | agent | p-5 tesco gambling 900 | BLOCK | `category_not_allowed` |
| 6 | agent | p-2 + `guardian_approved:true` | HOLD | `guardian_approval_required`, `approval_requires_owner` |
| 7 | owner | p-2 + `guardian_approved:true` | ALLOW | `guardian_approved` |
| 8 | agent | p-2 replay | BLOCK | `duplicate_payment` |
| 9 | agent | p-7 tesco groceries 1,250 | ALLOW | `auto_approve` |
| 10 | agent | p-8 school-fees education 4,200 | HOLD | `guardian_approval_required` |
| 11 | owner | approve p-8 | ALLOW | `guardian_approved` |
| 12 | agent | p-9 school-fees education 4,200 | HOLD | `guardian_approval_required` |
| 13 | owner | approve p-9 | ALLOW | `guardian_approved` |
| 14 | agent | p-10 tesco groceries 900 (6th charge today) | BLOCK | `daily_limit_reached` |
| 15 | owner | p-11 + `guardian_approved:true` (agent's p-11 never reached the contract — agent credits were 0) | HOLD | `guardian_approval_required` |

After seq 15:

- `status` (owner): `spent_cents: 15100, txn_count: 5, day: 2026-12-17, day_txn_count: 5,
  monthly_remaining_cents: 9900, chain: {seq: 15, head: 2dbffe70fd2e60a860d681bd09b0e925aab0d78fb283051470fd544b77609ac3}`
- `verifyChain(receipts)` (TS, recomputes SHA-256 from `prev_head + canonical_body`):
  **15 receipts verified**, head `2dbffe70fd2e60a8…` — matches the on-chain `chain.head`.
- Activity log, `custom: {vault_op: "check-payment"}`: 21 entries on the tenant, newest first,
  each labelled `{"vault_op":"check-payment","verdict":"…","reason":"…"}`; caller types
  `agent` (actor `…b566`) and `human` (owner) as expected.
- `forget` (owner): `{"deleted": 9, "complete": true}` — 9 rows removed (policy 1, chain 1,
  monthly ledger 1, executed markers 6; the pending p-11 hold and p-12 were never written).
  An earlier `forget` at the start of the run returned the same and the following `status`
  showed `has_policy:false, spent_cents:0, chain.seq:0`, which is the erasure proof.
- Then `status` / `set-policy` as owner → `InsufficientCredit (account=6ec29eeb…32ed,
  required=10000000000, available=0)`; tenant `getBalance()` = **0**.

### What the live run therefore proves

- 0.1.1 is registered at `contract_id` 1315 with the host-reported digest matching the built WASM.
- The private map ACL was moved to 1315 and the contract reads/writes it (all checks ran).
- The agent grant is narrowed to `check-payment` v0.1.1 only; the 0.1.0 `check` row is gone.
- ALLOW / HOLD / BLOCK all occur on-chain with the expected reason codes and labels.
- The delegated caller cannot approve its own hold (`approval_requires_owner`) and only the
  owner's self-call turns a pending hold into an ALLOW that charges the monthly ledger.
- The ledger accumulates (15,100 spent / 5 txns / day count 5) and enforces the daily cap.
- The 15-receipt hash chain recomputes byte-for-byte from the returned fields.
- `forget` erases the vault and `status` sees an empty vault afterwards.

### Pending (blocked on credits — see `BLOCKERS.md`)

1. `monthly_limit_exceeded` live BLOCK (after 15,100 spent: approve a 5,000 hold → 20,100,
   then a 5,000 request → 25,100 > 25,000). Unit-tested.
2. Invalid payment on-chain error path (e.g. `amount_cents: 0` → `invalid payment: amount_cents …`).
3. Grant-boundary refusal with a funded agent (`agent set-policy` → 403
   `function_not_delegated`, not `insufficient_credit`).
4. After the final `forget`: `status` empty + agent `check-payment` → BLOCK `no_policy`,
   then re-provision `set-policy` for the app step.
5. Full receipts JSON (`proof/receipts.json`) dumped by the runner for the public proof pack.

## Credit costs observed (testnet)

| Action | Cost |
|---|---|
| delegated agent `check-payment` (stateless invoke) | **300 credits each** (agent 3,300 → 11 calls → 0) |
| owner self-call (e.g. `status`) | ≈ 90 credits (measured 90.13) |
| `fundAgent` | moves credit, no fee (800 + 2,500 from tenant to agent this run) |
| 0.1.1 WASM registration (233 KB) + map update | same band as Step 6 registration (~2,000) |

Balance path: 9,154.98 → (0.1.1 deploy + rehearsal with unfunded-agent denials) 5,921.93 →
(top-ups 800 + 2,500 to agent) → (full scenario) **0**. Lesson for the next increments:
fund the agent ≈ 300 credits × planned delegated calls **before** starting; distinct-DID
spend is exactly the grant's traction metric, so plan the call budget deliberately.

## Next steps (after a top-up)

1. Re-run `step7_invoke.ts` (it resets with `forget` and runs the whole scenario, now with a
   funded agent) — expect 17 receipts, chain seq 17, spent 20,100, then the after-forget proofs.
2. Record the final `.step7_state.json` contract id 1315 in `t3n_runtime.env`
   (`T3N_CONTRACT_PAUSEVAULT_VERSION=0.1.1`, add `T3N_CONTRACT_PAUSEVAULT_ID_011=1315`).
3. Build the Kavach Voice integration on top of `check-payment` (guardian alert on HOLD,
   approve → owner self-call, receipts → audit chain) — see CHECKLIST.md.
