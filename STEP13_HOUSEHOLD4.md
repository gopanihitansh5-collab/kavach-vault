# Step 13 — fourth household agent DID (Kavach Guard — Priya, student budget, 60 s hold TTL) on T3N testnet

Date: 2026-12-19 (UTC; run at 2026-12-18T23:48Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD4: ALL OK`). A fourth org-owned agent identity was created
under **Kavach Labs**, funded from the tenant balance, granted `pausevault::check-payment` v0.1.1
only, given its own **student-budget policy** (`contract/examples/policy_student.json`) with a
**60-second hold TTL**, and ran **eleven** delegated checks against contract 1315 — a fifth active
DID consuming T3N credits, and the first live proof of four reason codes that had never appeared
in the household logs: `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch` and
`hold_expired`.

## Identities

| Thing | Value |
|---|---|
| Agent 4 (household 4) | `did:t3n:71182db34847ecaf1da59a464a49d6cb508e1228` — **Kavach Guard — Priya** (keyId `913727e6deb7be2a`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Agent 4 funding | **3,500** credits from the tenant balance (ledger seq 36063) |
| Delegation | agent 4 → `pausevault::check-payment` v0.1.1 only (same owner delegation doc as agents 1–3) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Priya")` — an org-owned **agent** DID, not a
human user DID onboarded through `addOrganisationMember` (that path is still blocked at the
verified-email directory gate; see `STEP11_ONBOARDING_ATTEMPT.md`).

## Student-budget policy (`contract/examples/policy_student.json`)

```json
{
  "currency": "GBP",
  "auto_approve_cents": 1000,
  "hold_limit_cents": 4000,
  "monthly_limit_cents": 12000,
  "allowed_categories": ["groceries", "transport", "education", "bills"],
  "allowed_merchants": ["tesco", "sainsburys", "tfl", "uni-canteen", "campus-bookshop", "national-rail"],
  "blocked_merchants": ["bet365", "casino", "crypto-exchange"],
  "daily_limit": 3,
  "hold_ttl_secs": 60
}
```

Compared to household 1/2 (`policy.json`: auto £15, hold to £50, £250/month, 5/day, 24 h hold) and
household 3's teen card (`policy_teen.json`: auto £5, hold to £15, £40/month, 3/day), the student
budget sits in between — auto ≤ £10, hold to £40, **£120/month**, 3 txns/day, an **allowlist of six
campus merchants** (`merchant_not_allowed` for anything else), a third blocked merchant
(`crypto-exchange`) and the contract's **minimum hold TTL of 60 s** so expiry can be observed live
in one run.

## Run (`step13_household4.ts`, `proof/step13_household4_run.log`)

The script is idempotent: it reuses an existing `T3N_AGENT4_DID`, records funding in
`.step13_state.json`, resets the vault (`forget` + `set-policy` with `policy_student.json`), then
paces eleven delegated `check-payment` calls 4 s apart as agent 4 — with a ~68 s pause after call 3
so the pending hold genuinely expires on the cluster clock.

| Receipt seq | Payment | Verdict | Reasons |
|---|---|---|---|
| 1 | `h4-1` tfl transport 450 | **ALLOW** | `auto_approve` (executed; ledger 450) |
| 2 | `h4-2` tesco groceries 900 | **ALLOW** | `auto_approve` (txn 2 of 3 today) |
| 3 | `h4-3` campus-bookshop education 2,500 | **HOLD** | `guardian_approval_required` (pending hold created, TTL 60 s) |
| 4 | `h4-3` same id, amount 2,400 | **BLOCK** | `hold_mismatch` — a pending payment id cannot be swapped for a different amount |
| 5 | `h4-3` with `guardian_approved:true` (agent 4) | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |
| 6 | `h4-4` amazon groceries 500 | **BLOCK** | `merchant_not_allowed` (not on the allowlist) |
| 7 | `h4-5` tesco groceries 500 **EUR** | **BLOCK** | `currency_mismatch` (policy is GBP) |
| 8 | `h4-6` crypto-exchange education 500 | **BLOCK** | `merchant_blocked` |
| 9 | `h4-3` replayed after the 60 s TTL | **HOLD** | `guardian_approval_required`, `hold_expired` (hold renewed for another 60 s) |
| 10 | `h4-7` sainsburys groceries 800 | **ALLOW** | `auto_approve` (txn 3 of 3 today) |
| 11 | `h4-8` tfl transport 400 | **BLOCK** | `daily_limit_reached` |

- Reset `forget` deleted **7** rows (household 3's policy, chain, ledger, executed markers and the
  pending `h3-2` hold) → `set-policy` `{policy_set:true}`.
- After seq 11, owner `status`: `has_policy:true, spent_cents:2150, txn_count:3, day_txn_count:3,
  monthly_remaining_cents:9850, chain:{seq:11, head:1d6fba9600d7008806c6f8fb0748370c7d490369cc3aebe35b900da5c84da692}}`.
- `verifyChain(receipts)` (TS): **11 receipts verified**, head `1d6fba9600d70088…` — equals
  `status.chain.head`.
- Spend: **3,300 credits** for the recorded run (11 delegated calls × 300). The tenant balance path
  `9,975,801.95 → 9,972,301.95` (after the 3,500 funding transfer) `→ 9,971,289.99` (after owner
  `forget` / `set-policy` / `status`, delegation update: 1,011.96 credits).
- Delegation after the grant (8 rows): agents 1, 2, 3 and 4 → `pausevault::check-payment` v0.1.1;
  tenant + agent 1 → `voicepay::authorize-payment`; org → `user/contracts` profile reads.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all four live contract logs:

| Metric | Value |
|---|---|
| Unique DIDs with activity | **5** (tenant owner, agent 1, agent 2, agent 3, agent 4) — 6 provisioned incl. the org |
| Payment checks | **42** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 |
| — delegated agent checks | **38** = 13 (agent 1) + 5 (agent 2) + 9 (agent 3) + 11 (agent 4) |
| — owner approvals | **4** |
| Verdicts | **ALLOW 13 · HOLD 12 · BLOCK 17** |
| Credits consumed | **14,352.01** = 11,400 delegated (38 × 300) + 2,952.01 owner self-calls |

## Honest limits

- **Agent DID, not a human user DID.** `createAgent` mints an org-owned agent with its own key;
  a household member's personal user DID still requires a verified-email T3N account and the
  `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one live
  attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **All four households share one tenant vault.** `pausevault` keys the policy, chain and ledger by
  the calling user DID (the guardian tenant), so the "household" is a distinct payment-agent DID
  acting under that household's sealed policy; each run resets the vault to that household's policy.
- **Two pending holds remain** (`h3-2` from household 3 was cleared by this run's `forget`; `h4-3`
  remains pending, renewed for 60 s at seq 9) — the owner `approveHold` path is proven in the app
  smoke (`STEP8_APP.md`) and the household-1 scenario (`step7_invoke.ts`).
- **Recorded clean run = 11 receipts / 3,300 credits**; the owner reset/status calls (1,011.96
  credits) are observed in the balance path but, like household 2/3's owner calls, are not added to
  the 2,952.01 owner figure in `/traction` (that figure is the recorded step-7 balance path).
