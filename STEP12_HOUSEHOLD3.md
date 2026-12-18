# Step 12 — third household agent DID (Kavach Guard — Rohan, teen allowance) on T3N testnet

Date: 2026-12-18 (UTC). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD3: ALL OK`). A third org-owned agent identity was created
under **Kavach Labs**, funded from the tenant balance, granted `pausevault::check-payment` v0.1.1
only, given its own tighter **teen-allowance policy** (`contract/examples/policy_teen.json`), and
ran **nine** delegated checks against contract 1315 — a fourth active DID consuming T3N credits,
and the first household with a policy different from household 1/2.

## Identities

| Thing | Value |
|---|---|
| Agent 3 (household 3) | `did:t3n:ec13a5f04fb1d59a478dac8c66c6076560922e99` — **Kavach Guard — Rohan** (keyId `7840ad12bb4936f1`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Agent 3 funding | **3,500** credits from the tenant balance (ledger seq 35654) |
| Delegation | agent 3 → `pausevault::check-payment` v0.1.1 only (same owner delegation doc as agents 1/2) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Rohan")` — an org-owned **agent** DID, not a
human user DID onboarded through `addOrganisationMember` (that path is still blocked at the
verified-email directory gate; see `STEP11_ONBOARDING_ATTEMPT.md`).

## Teen-allowance policy (`contract/examples/policy_teen.json`)

```json
{
  "currency": "GBP",
  "auto_approve_cents": 500,
  "hold_limit_cents": 1500,
  "monthly_limit_cents": 4000,
  "allowed_categories": ["groceries", "transport", "education"],
  "allowed_merchants": ["tesco", "sainsburys", "tfl", "school-fees", "canteen"],
  "blocked_merchants": ["bet365", "casino", "vape-shop"],
  "daily_limit": 3,
  "hold_ttl_secs": 86400
}
```

Compared to the household 1/2 policy (`policy.json`: auto £15, hold to £50, £250/month, 5/day) the
teen card is much tighter: auto ≤ £5, guardian hold only up to £15, **£40 monthly cap**, **3
transactions/day**, an extra blocked merchant (`vape-shop`) and only three categories (no `bills`).
It exercises two reason codes that had not appeared in the household logs before:
`category_not_allowed` and `daily_limit_reached`.

## Run (`step12_household3.ts`, `proof/step12_household3_run.log`)

The script is idempotent: it reuses an existing `T3N_AGENT3_DID`, records funding in
`.step12_state.json`, resets the vault (`forget` + `set-policy` with `policy_teen.json`), then paces
nine delegated `check-payment` calls 4 s apart as agent 3.

| Receipt seq | Payment | Verdict | Reasons |
|---|---|---|---|
| 1 | `h3-1` tfl transport 350 | **ALLOW** | `auto_approve` (executed; ledger 350) |
| 2 | `h3-2` school-fees education 1,200 | **HOLD** | `guardian_approval_required` (pending hold created) |
| 3 | `h3-3` vape-shop groceries 600 | **BLOCK** | `merchant_blocked` |
| 4 | `h3-4` tesco groceries 1,600 | **BLOCK** | `amount_above_hold_limit` |
| 5 | `h3-5` tesco entertainment 300 | **BLOCK** | `category_not_allowed` |
| 6 | `h3-2` again with `guardian_approved:true` (agent 3) | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |
| 7 | `h3-7` tesco groceries 400 | **ALLOW** | `auto_approve` (txn 2 of 3 today) |
| 8 | `h3-8` sainsburys groceries 400 | **ALLOW** | `auto_approve` (txn 3 of 3 today) |
| 9 | `h3-9` tfl transport 400 | **BLOCK** | `daily_limit_reached` |

- Reset `forget` deleted **5** rows (household 2's policy, chain, ledger, executed marker and pending
  hold) → `set-policy` `{policy_set:true}`.
- After seq 9, owner `status`: `has_policy:true, spent_cents:1150, txn_count:3, day_txn_count:3,
  monthly_remaining_cents:2850, chain:{seq:9, head:8bd94d45a44c613b7a3fd238f66f758a9e7d9083527302954981b2d842d55960}}`.
- `verifyChain(receipts)` (TS): **9 receipts verified**, head `8bd94d45a44c613b…` — equals
  `status.chain.head`.
- Spend: **2,700 credits** for the recorded run (9 delegated calls × 300). The tenant balance path
  `9,980,193.70 → 9,976,693.70` (after the 3,500 funding transfer) `→ 9,975,801.95` (after owner
  `forget` / `set-policy` / `status`, delegation update and agent creation: 891.75 credits).
- Delegation after the grant (7 rows): agents 1, 2 and 3 → `pausevault::check-payment` v0.1.1;
  tenant + agent 1 → `voicepay::authorize-payment`; org → `user/contracts` profile reads.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all three live contract logs:

| Metric | Value |
|---|---|
| Unique DIDs with activity | **4** (tenant owner, agent 1, agent 2, agent 3) — 5 provisioned incl. the org |
| Payment checks | **31** = 17 household 1 + 5 household 2 + 9 household 3 |
| — delegated agent checks | **27** = 13 (agent 1) + 5 (agent 2) + 9 (agent 3) |
| — owner approvals | **4** |
| Verdicts | **ALLOW 10 · HOLD 9 · BLOCK 12** |
| Credits consumed | **11,052.01** = 8,100 delegated (27 × 300) + 2,952.01 owner self-calls |

## Honest limits

- **Agent DID, not a human user DID.** `createAgent` mints an org-owned agent with its own key;
  a household member's personal user DID still requires a verified-email T3N account and the
  `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one live
  attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One pending hold remains** (`h3-2`, expires after the 86,400 s TTL) because household 3's HOLD
  was not approved by the guardian in this run; the owner `approveHold` flow is proven in the app
  smoke (`STEP8_APP.md`).
- **Recorded clean run = 9 receipts / 2,700 credits**; the owner reset/status calls (891.75
  credits) are observed in the balance path but, like household 2's owner calls, are not added to
  the 2,952.01 owner figure in `/traction` (that figure is the recorded step-7 balance path).
