# Step 10 — second household agent DID (Kavach Guard — Amma) on T3N testnet

Date: 2026-12-18 (UTC). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD2: ALL OK`). A second org-owned agent identity was created
under **Kavach Labs**, funded from the tenant balance, granted `pausevault::check-payment` v0.1.1
only, and ran five delegated checks against contract 1315 — a third DID consuming T3N credits.

## Identities

| Thing | Value |
|---|---|
| Agent 2 (household 2) | `did:t3n:7782ef2dba37ae207788ec3543c7f797831dfc07` — **Kavach Guard — Amma** (keyId `5650213cc91addfb`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Agent 2 funding | **3,000** credits from the tenant balance (ledger seq 34868) + **2,000** top-up (seq 34878) |
| Delegation | agent 2 → `pausevault::check-payment` v0.1.1 only (same owner delegation doc as agent 1) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Amma")` — the same primitive that created
Kavach Guard (agent 1) — so this is an org-owned **agent** DID, not a human user DID onboarded
through `addOrganisationMember`. Household user-DID onboarding via `onboard_user.ts` remains
pending (org balance 0; no second human DID on this box).

## Run (`step10_household2.ts`, `proof/step10_household2_run.log`)

The script is idempotent: it reuses an existing `T3N_AGENT2_DID`, records funding in
`.step10_state.json`, resets the vault (`forget` + `set-policy` with `contract/examples/policy.json`),
then paces five delegated `check-payment` calls 4 s apart as agent 2.

| Receipt seq | Payment | Verdict | Reasons |
|---|---|---|---|
| 1 | `h2-1` tesco groceries 1,250 | **ALLOW** | `auto_approve` (executed; ledger 1,250) |
| 2 | `h2-2` school-fees education 4,200 | **HOLD** | `guardian_approval_required` (pending hold created) |
| 3 | `h2-3` bet365 groceries 900 | **BLOCK** | `merchant_blocked` |
| 4 | `h2-4` tesco groceries 12,000 | **BLOCK** | `amount_above_hold_limit` |
| 5 | `h2-2` again with `guardian_approved:true` (agent 2) | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |

- Reset `forget` deleted **6** rows (the previous smoke run's policy, chain, ledger, executed marker
  and 2 pending holds) → `set-policy` `{policy_set:true}`.
- After seq 5, owner `status`: `has_policy:true, spent_cents:1250, txn_count:1, day_txn_count:1,
  monthly_remaining_cents:23750, chain:{seq:5, head:f28e00b6f95b7cf294a86efbf8b99432a020875abcbce149f9aae13480d888fb}}`.
- `verifyChain(receipts)` (TS): **5 receipts verified**, head `f28e00b6f95b7cf2…` — equals
  `status.chain.head`.
- Spend: **1,500 credits** for the recorded run (5 delegated calls × 300); the tenant balance path
  `9,986,426.46 → 9,984,214.07` also includes the 3,000 funding transfer, the 2,000 top-up, and
  owner `forget` / `set-policy` / `status` calls. (A first attempt hit a script assertion bug after
  5 real calls — those 1,500 credits were also consumed and then reset; the recorded clean run is
  the 5 receipts above.)
- Delegation after the grant (6 rows): agent 1 and agent 2 → `pausevault::check-payment` v0.1.1;
  tenant + agent 1 → `voicepay::authorize-payment`; org → `user/contracts` profile reads.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads both live contract logs:

| Metric | Value |
|---|---|
| Unique DIDs with activity | **3** (tenant owner, agent 1, agent 2) — 4 provisioned incl. the org |
| Payment checks | **22** = 17 household 1 + 5 household 2 |
| — delegated agent checks | **18** = 13 (agent 1) + 5 (agent 2) |
| — owner approvals | **4** |
| Verdicts | **ALLOW 7 · HOLD 7 · BLOCK 8** |
| Credits consumed | **8,352.01** = 5,400 delegated (18 × 300) + 2,952.01 owner self-calls |

## Honest limits

- **Agent DID, not a human user DID.** `createAgent` mints an org-owned agent with its own key;
  a household member's personal user DID still requires a T3N user account and the
  `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), which has not run
  live (org balance 0; no second human DID here).
- **One pending hold remains** (`h2-2`, expires after the 86,400 s TTL) because household 2's HOLD
  was not approved by the guardian in this run; the owner `approveHold` flow is proven in the app
  smoke (`STEP8_APP.md`).
- **Recorded clean run = 5 receipts / 1,500 credits**; the earlier failed attempt's 5 calls are real
  spend but were reset with `forget` and are not counted in `/traction`.
