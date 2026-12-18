# Step 7 — KavachVault 0.1.1 (custom TEE contract) on T3N testnet

Date: 2026-12-17 (UTC). Testnet only. No secrets in this file.

**Status: fully proven live (2026-12-18 run).** Contract `pausevault` 0.1.1 (id **1315**) is
registered, the private vault map ACL points at it, the agent grant was narrowed to
`check-payment`, and the full scenario ran against a funded agent: **17 receipts**, chain
verified from genesis, `monthly_limit_exceeded` BLOCK, invalid-input refusal, funded-agent
grant-boundary refusals (403), after-forget `no_policy` + re-provision. The earlier 2026-12-17
run had exhausted testnet credits at seq 15; on 2026-12-18 the tenant balance was reset/top-upped
to ~10M credits, the agent was funded 7,000 from it, and the whole scenario passed
(`EXPECTATIONS: ALL OK`).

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

On 2026-12-17 the run stopped at seq 15 when the agent's balance reached 0 (the next five agent
calls returned HTTP 403 `reason=insufficient_credit`). On 2026-12-18 the tenant balance was back
at ~10M credits; the agent was funded 7,000 (`fund_agent.ts 7000`, ledger seq 34779) and the same
runner re-ran the complete scenario from an empty vault — see below.

## Live scenario (policy = `contract/examples/policy.json`)

`GBP · auto 1,500 · hold 5,000 · monthly 25,000 · categories groceries/transport/education/bills ·
allowed merchants tesco, sainsburys, tfl, school-fees, thames-water · blocked bet365, casino · daily_limit 5 · hold_ttl 86 400`

Run log: `proof/step7_contract_run.log` (2026-12-18). 17 receipts, chain verified from genesis
(`EXPECTATIONS: ALL OK`):

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | agent | p-1 tesco groceries 1,250 | ALLOW | `auto_approve` |
| 2 | agent | p-2 school-fees education 4,200 | HOLD | `guardian_approval_required` (hold created) |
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
| 15 | agent | p-11 school-fees education 5,000 (daily_limit raised to 50) | HOLD | `guardian_approval_required` |
| 16 | owner | approve p-11 | ALLOW | `guardian_approved` |
| 17 | agent | p-12 school-fees education 5,000 (would exceed 25,000/month) | BLOCK | `monthly_limit_exceeded` |

Additional live proofs in the same run (no receipt lines):

- **Invalid input** — agent sends `{amount_cents: 0, …}` → **HTTP 400** refusal
  (`invoke request failed: server returned HTTP 400`); the native tests assert the contract
  message `invalid payment: amount_cents must be between 1 and 1000000000000`. No receipt, no state change.
- **Grant boundary with a funded agent** — agent `set-policy` and agent `forget` both → **HTTP 403**
  (refused at the node before the contract runs; the agent's grant is `check-payment` only).
- **After forget** — `status` → `has_policy:false, spent_cents:0, chain.seq:0`; agent
  `check-payment` p-99 → BLOCK `no_policy` (no receipt — the vault is empty).
- **Re-provision** — owner `set-policy` → `{policy_set:true}`; final `status`:
  `has_policy:true, spent_cents:0, chain.seq:0, monthly_remaining_cents:25000` (policy = daily_limit 5,
  the app-step baseline).

After seq 17:

- `status` (owner): `spent_cents: 20100, txn_count: 6, day: 2026-12-18, day_txn_count: 6,
  monthly_remaining_cents: 4900, chain: {seq: 17, head: bc0a854f0b0d132e3150746ebcf32a41054ca9d4bdf2aca0e035e7709aa6490b}`
- `verifyChain(receipts)` (TS, recomputes SHA-256 from `prev_head + canonical_body`):
  **17 receipts verified**, head `bc0a854f0b0d132e…` — matches the on-chain `chain.head`.
- Activity log, `custom: {vault_op: "check-payment"}`: 38 entries on the tenant (cumulative with
  the 2026-12-17 run), each labelled `{"vault_op":"check-payment","verdict":"…","reason":"…"}`;
  caller types `agent` (actor `…b566`) and `human` (owner) as expected.
- `forget` (owner): `{"deleted": 9, "complete": true}` — 9 rows removed (policy 1, chain 1,
  monthly ledger 1, executed markers 6). The reset `forget` at the start of the run deleted 0
  (the vault was already empty from the previous run's erasure).
- Then re-provisioned as above. Tenant balance: **9,992,699.485988 → 9,989,747.478551**
  (owner self-calls, 13 billable operations) after funding the agent 7,000.

### What the live run therefore proves

- 0.1.1 is registered at `contract_id` 1315 with the host-reported digest matching the built WASM.
- The private map ACL was moved to 1315 and the contract reads/writes it (all checks ran).
- The agent grant is narrowed to `check-payment` v0.1.1 only; the 0.1.0 `check` row is gone.
- ALLOW / HOLD / BLOCK all occur on-chain with the expected reason codes and labels.
- The delegated caller cannot approve its own hold (`approval_requires_owner`) and only the
  owner's self-call turns a pending hold into an ALLOW that charges the monthly ledger.
- The ledger accumulates (20,100 spent / 6 txns / day count 6) and enforces the daily cap
  (`daily_limit_reached`) and the monthly cap (`monthly_limit_exceeded`).
- A funded agent is still refused owner-only functions at the node (403).
- An invalid payment is refused (HTTP 400) and leaves the vault untouched.
- The 17-receipt hash chain recomputes byte-for-byte from the returned fields.
- `forget` erases the vault, `status` sees an empty vault, and an agent check returns
  BLOCK `no_policy` afterwards.

## Credit costs observed (testnet)

| Action | Cost |
|---|---|
| delegated agent `check-payment` (stateless invoke) | **300 credits each** (2026-12-17: agent 3,300 → 11 calls → 0; **300 credits each** measured) |
| owner self-call (e.g. `status`) | ≈ 90 credits (measured 90.13); owner `check-payment` approval costs more |
| owner self-calls, 2026-12-18 run | 13 operations (set-policy ×3, approvals ×4, status ×4, forget ×2) = **2,952.01** (tenant balance 9,992,699.485988 → 9,989,747.478551) |
| `fundAgent` | moves credit, no fee (7,000 to the agent on 2026-12-18, ledger seq 34779) |
| 0.1.1 WASM registration (233 KB) + map update | same band as Step 6 registration (~2,000) |

Recorded scenario spend: **6,852.01 credits** = 13 delegated receipts × 300 (**3,900**) +
**2,952.01** owner self-calls. (2026-12-17 phase, 15 receipts: 3,300 agent + 2,621.93 owner =
5,921.93 credits, which ended at balance 0 before the top-up.)

## Next steps

1. Live app smoke through `createLiveInvokers` + `KavachVaultApp` (STEP8_APP.md § Live run plan) —
   the vault is re-provisioned with the baseline policy for it.
2. Household user-DID onboarding live: org balance is still 0, so use `--source tenant` once a
   household DID exists (tenant is funded).
3. Submission-day items: repo public, video upload, `[SUBMIT: …]` placeholders, visibility posts
   (need Raj's OK).
