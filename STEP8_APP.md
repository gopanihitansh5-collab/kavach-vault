# Step 8 — Kavach Voice app integration (offline + LIVE smoke on 2026-12-18)

Date: 2026-12-17 (UTC); live smoke added 2026-12-18. No secrets in this file.

**Status: built and tested offline; live app smoke PASSED on testnet (`LIVE SMOKE: ALL OK`).**
The app layer wraps `check-payment` end-to-end: verdict →
guardian alert on HOLD → owner approval (owner self-call with `guardian_approved: true`) → receipt
book with SHA-256 chain verification → guardian dashboard. 48 TypeScript tests pass (31 at Step 8 + 17 added in Step 9), `tsc` is
clean, the Rust crate's 25 tests still pass, and the TypeScript mock of the contract matches the
Rust logic byte-for-byte on a 40-step parity scenario. On 2026-12-18 `app/src/live_smoke.ts` ran
the same workflow through `createLiveInvokers` against contract 1315 — 6 real receipts, chain
verified, `forget` deleted 5, re-provisioned (see "Live app smoke" below).

## What was built (`app/`)

| Piece | File | What it does |
|---|---|---|
| App workflow | `src/vaultClient.ts` | `KavachVaultApp`: `checkPayment`, `approveHold`, `declineHold`, `setPolicy`, `status`, `forget`, alerts, receipt book, `verify()`, export/import |
| Types | `src/types.ts` | Policy, payment, receipt, alert, status, invoker interface, `VaultError` |
| Mock contract | `src/mockVault.ts` | In-memory TS port of `contract/src/{lib,logic}.rs`; role-scoped invokers (agent = `check-payment` only) |
| Live invokers | `src/invokers.ts` | Owner via `t3n.executeAndDecode`; agent via stateless `invoke()` with `pii_did` + agent key; error normalisation (`insufficient_credit`, `function_not_delegated`, `invalid_payment`…) |
| Live smoke | `src/live_smoke.ts` | Real testnet run of `KavachVaultApp` via `createLiveInvokers`: set-policy → ALLOW → HOLD alert → self-approve refused → BLOCK → approveHold → replay BLOCK → status → forget → re-provision; writes `proof/step8_live_smoke.*` |
| Guardian alerts | `src/notifiers.ts`, `vaultClient.ts` | `GuardianAlert` lifecycle (`pending → approved / declined / blocked / expired`), one notification per hold window, self-approval attempts recorded |
| Dashboard | `src/dashboard.ts` | Model + self-contained HTML: pending holds with Approve/Decline, sealed-policy card, monthly ledger, chain card, verdict/receipt feed, quick-check presets |
| Demo server | `src/demoServer.ts` | `node:http` server (offline mock) with `/`, `/api/state`, `/api/check`, `/api/approve`, `/api/dismiss`, `/api/reset`, `/api/set-policy` |
| Offline demo | `src/demo.ts` | Runs the 17-receipt household story + erasure proofs, writes `proof/step8_*` |
| Rust simulator | `contract/examples/simulate.rs` | Reuses the contract's `logic` module to replay a JSON scenario and emit contract-shaped replies |

### Workflow mapping to contract 0.1.1 (`contract_id` 1315)

1. **Agent check** — `app.checkPayment(payment)` → `agent.invoke("check-payment", …)`.
   - `ALLOW` → receipt appended, chain re-verified; no alert.
   - `BLOCK` → receipt appended, reason code stored; no alert.
   - `HOLD` → alert created for `payment_id` with the hold's `expires_at`, guardian notified once.
     If the contract reports `hold_expired` and a refreshed window, the alert is updated and the
     guardian is notified again; a new pending hold is notified once.
   - `approval_requires_owner` (the agent passed `guardian_approved: true`) increments
     `self_approval_attempts` on the alert and shows a warning chip in the dashboard.
2. **Guardian approve** — `app.approveHold(paymentId)` → `owner.invoke("check-payment", {…,
   guardian_approved: true})`. `ALLOW` resolves the alert (`approved`, receipt seq); `HOLD` (e.g.
   the hold had expired) leaves it `pending` with the new expiry; `BLOCK` marks it `blocked`.
3. **Guardian decline** — `app.declineHold(paymentId)` is local-only (see honest limits).
4. **Receipt chain** — every non-null receipt is stored with reasons + caller (`agent`/`owner`) and
   verified from genesis with `receipts.ts verifyChain()` after every check
   (`head = SHA-256(prev_head + canonical_body)`). Tampering any field fails verification
   (tested).
5. **Forget** — `app.forget()` calls the owner `forget`, then clears alerts and the local receipt
   book (the enclave chain resets to genesis, so a continued book would not verify).

Live wiring: `createLiveInvokers({ contractId, contractVersion, tenantDid, agentApiKey })` reads
the same values as `step7_invoke.ts` (`T3N_CONTRACT_PAUSEVAULT`, `T3N_CONTRACT_PAUSEVAULT_VERSION`,
`T3N_TENANT_DID`, `T3N_AGENT_API_KEY`; owner session from `t3.ts getClient()`).

## Verification (real output)

| Check | Command | Result |
|---|---|---|
| TS tests | `node --import tsx --test app/tests/*.test.ts` | **27 passed, 0 failed** (mock 10, workflow 8, dashboard server 2, invokers 4, Rust parity 3) |
| Typecheck | `tsc -p tsconfig.json` | clean |
| Rust tests | `cd contract && cargo test` | **25 passed** (unchanged) |
| Offline demo | `npx tsx app/src/demo.ts` | **DEMO: ALL OK** — 17 receipts, chain verified, `forget` deleted 9 |
| Rust parity | `cargo run --example simulate` vs TS mock | **40/40 steps deep-equal** |

### Cross-language parity fixture

`app/tests/fixtures/parity_scenario.json` (40 steps) is replayed by the Rust simulator (using the
contract's own `logic.rs`) into `parity_expected.json`; `tests/rust_parity.test.ts` runs the same
steps through `MockVaultWorld` and asserts deep equality on every reply (including the full
receipt JSON, hold JSON, status JSON and errors).

Coverage in the fixture:

- all **15 reason codes**: `auto_approve`, `guardian_approval_required`, `guardian_approved`,
  `approval_requires_owner`, `currency_mismatch`, `merchant_blocked`, `merchant_not_allowed`,
  `category_not_allowed`, `duplicate_payment`, `hold_mismatch`, `amount_above_hold_limit`,
  `monthly_limit_exceeded`, `daily_limit_reached`, `hold_expired`, `no_policy`;
- all 3 verdicts (ALLOW / BLOCK / HOLD), minted `hold-1` when `payment_id` is absent,
  hold expiry + refresh + owner approval, UTC day/month rollover (spent 20,650 → 24,850 across
  2026-12-18 → 2026-12-21);
- errors: `invalid_policy` (auto > hold limit; lowercase currency), `invalid_payment`
  (`amount_cents: 0`), `function_not_delegated` (agent calling `set-policy` / `status`);
- `forget` deleted **9** rows (policy + chain + ledger + 6 executed markers), then `status` empty,
  `no_policy` check with no receipt, validation still firing before the policy lookup, re-seal.

Chain evidence: 25 receipts in the fixture verify from genesis through `receipts.ts`
(head `f75ea9d0322cb34e…`), matching the `status` reply before `forget`; after `forget` the chain
reports seq 0 / genesis head. The exact same steps produced head `e126c6d77716d0aa…` at seq 21.

### Offline app demo (`proof/step8_app_demo.log`)

Deterministic clock starting 2026-12-17 12:00 UTC, demo family policy
(`contract/examples/policy.json`), mock invoker through the real `KavachVaultApp`:

| # | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | agent | p-1 tesco groceries 1,250 | ALLOW | `auto_approve` |
| 2 | agent | p-2 school-fees education 4,200 | HOLD | `guardian_approval_required` → **alert created + notified** |
| 3 | agent | p-3 tesco groceries 12,000 | BLOCK | `amount_above_hold_limit` |
| 4 | agent | p-4 bet365 groceries 900 | BLOCK | `merchant_blocked` |
| 5 | agent | p-5 tesco gambling 900 | BLOCK | `category_not_allowed` |
| 6 | agent | p-2 + `guardian_approved: true` | HOLD | `guardian_approval_required`, `approval_requires_owner` |
| 7 | owner | app approves p-2 | ALLOW | `guardian_approved` |
| 8 | agent | p-2 replay | BLOCK | `duplicate_payment` |
| 9 | agent | p-7 tesco groceries 1,250 | ALLOW | `auto_approve` |
| 10–13 | agent/owner | p-8, p-9 hold + approve | HOLD / ALLOW | alerts resolved |
| 14 | agent | p-10 tesco groceries 900 (6th charge) | BLOCK | `daily_limit_reached` |
| 15–16 | agent/owner | p-11 school-fees 5,000 hold + approve | HOLD / ALLOW | `guardian_approved` |
| 17 | agent | p-12 school-fees 5,000 | BLOCK | `monthly_limit_exceeded` |

After seq 17: `spent=20100 txn_count=6 day=2026-12-17 day_txn_count=6 remaining=4900 chain.seq=17`,
dashboard totals 17 receipts (6 ALLOW / 5 HOLD / 6 BLOCK), 4 resolved alerts, chain VERIFIED,
head `d48eecd1772ec327320a6fb7e181d3be5983a128d03ae7c5f30788b55dfd2003`.
Then `forget` → `{deleted: 9, complete: true}` (policy + chain + ledger + 6 executed markers),
`status` empty, local books cleared, `p-99` → `no_policy` with no receipt, policy re-sealed.

Artifacts:

- `proof/step8_app_demo.log` — full transcript
- `proof/step8_dashboard.html` — dashboard rendered while p-2 was pending (open in any browser)
- `proof/step8_dashboard_hold_state.json` — the dashboard model at that moment
- `proof/step8_app_state.json` — full app state + dashboard model after 17 receipts (before forget)

### Guardian dashboard

`npx tsx app/src/demoServer.ts` → `http://127.0.0.1:8787` (offline mock, seeded with the demo
policy). The page has: pending alerts with **Approve payment** / **Decline**, a banner marking
offline mock vs live mode, sealed-policy card, monthly ledger with progress bar, receipt-chain
card (seq, head, verification), verdict/receipt feed, an agent-check form + one-click presets
(ALLOW / HOLD / BLOCK above limit / BLOCK merchant), and a reset button. The same renderer takes a
live-backed `KavachVaultApp` once credits return (`mode: "live"`).

## Live app smoke (run 2026-12-18, `proof/step8_live_smoke.log`)

`PATH=… npx tsx app/src/live_smoke.ts` (tenant session + agent API key from the vault; contract
`z:…32ed:pausevault` v0.1.1). Result **`LIVE SMOKE: ALL OK`**:

| # | Step | Result |
|---|---|---|
| 1 | status before | `has_policy=true spent_cents=0 chain.seq=0` (policy re-provisioned by step 7) |
| 2 | owner `setPolicy(policy)` | `{policy_set:true}` |
| 3 | agent check `smoke-1` tesco groceries 1,250 | **ALLOW** `auto_approve` — receipt seq 1 |
| 4 | agent check `smoke-2` school-fees education 4,200 | **HOLD** `guardian_approval_required` — seq 2, alert pending, guardian notified 1× |
| 5 | agent repeats `smoke-2` with `guardian_approved:true` | **HOLD** + `approval_requires_owner` — seq 3, alert `self_approve=1` |
| 6 | agent check `smoke-3` tesco groceries 12,000 | **BLOCK** `amount_above_hold_limit` — seq 4 |
| 7 | guardian `approveHold("smoke-2")` (owner `check-payment`) | **ALLOW** `guardian_approved` — seq 5, alert approved |
| 8 | agent replays `smoke-2` | **BLOCK** `duplicate_payment` — seq 6 |
| 9 | owner `status` | `spent_cents=5450 txn_count=2 day_txn_count=2 monthly_remaining_cents=19550 chain.seq=6` head `55ec8546a002fbfd…` |
| 10 | app `verify()` | **VERIFIED** — 6 receipts, head `55ec8546a002fbfd6bf65273b06fa881ec865ecf66151c36cfc681b7f8325105` (also saved in `proof/step8_live_smoke_state.json`) |
| 11 | owner `forget()` | `{complete:true, deleted:5}`; local receipt book cleared |
| 12 | owner `status` | `has_policy=false spent_cents=0 chain.seq=0` |
| 13 | owner `setPolicy(policy)` | `{policy_set:true}`; status `has_policy=true, monthly_remaining_cents=25000, chain.seq=0` |

Cost: **2,760.86 credits** — 5 delegated checks × 300 = 1,500 + owner self-calls 1,260.86
(tenant balance 9,987,747.48 → 9,986,486.61). The earlier estimate in the plan below was ~1,650.

## Original live run plan (now executed)

1. Top up tenant + agent (see `BLOCKERS.md`). ✅ (tenant reset/top-up 2026-12-18; agent funded 7,000 + 2,000)
2. Finish the pending 0.1.1 contract proofs in `STEP7_CONTRACT.md` (17-receipt scenario,
   funded-agent grant-boundary refusal, after-forget check). ✅ (all live, `EXPECTATIONS: ALL OK`)
3. Run the app smoke **live** through `createLiveInvokers` (no mock):
   `set-policy` (owner 90 cr) → 3 agent checks (ALLOW, HOLD, BLOCK; 3 × 300 = 900 cr) →
   `approveHold` (owner 90 cr) → replay check (agent 300 cr) → `status` (owner 90 cr) →
   `forget` (owner 90 cr) ≈ **1,650 credits**. The full 17-receipt scenario via the app is
   ≈ 13 agent calls (3,900) + ≈ 10 owner calls (900) ≈ **4,800 credits**. ✅ (actual: 2,760.86 cr)
4. Point the dashboard at the live app and record one real HOLD → approve → ALLOW sequence with
   the explorer/activity-log lines for the proof pack. ⬜ (optional: the smoke log already records
   the real HOLD → approve → ALLOW; the dashboard demo server runs the offline mock)

## Honest limits

- **Decline is local-only**: contract 0.1.1 has no on-chain decline. A declined hold still expires
  at its TTL; an agent check of the same payment returns HOLD until then (tested/documented).
- **`forget` clears local receipts**: the enclave chain resets to genesis, so the app restarts the
  book. Export a snapshot before erasing if the history is needed.
- **Mock vs live**: the offline dashboard computes verdicts in TypeScript. Only the live invoker
  path reaches the enclave (contract 1315); the mock is verified against the Rust logic by the
  parity fixture but is not a security boundary.
- **Holds without `payment_id`** get minted `hold-N`; ALLOW/BLOCK without `payment_id` cannot be
  replay-blocked (contract behaviour, mirrored).
- **Not wired yet**: Telegram/push notifications (Console/Memory only), multi-household routing
  (one member per app instance in the demo), and live user onboarding via org-funded DIDs (org
  balance 0; the module/CLI is dry-run tested only).
