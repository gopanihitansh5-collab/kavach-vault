# Step 15 — sixth household: a shared family vault with TWO agents (Kavach Guard — Mum + Kavach Guard — Dad) on T3N testnet

Date: 2026-12-19 (UTC; run at 2026-12-19T06:54:47Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD6: ALL OK`). Two new org-owned agent identities were created
under **Kavach Labs**, each funded 3,000 credits from the tenant balance, each granted
`pausevault::check-payment` v0.1.1 only, and both made to act under **one shared family policy**
(`contract/examples/policy_family.json`) and **one shared ledger**. Fifteen delegated/evaluated
checks ran against contract 1315 — alternating the two agents — proving the daily count and the
monthly budget are enforced **across both agents**, not per agent.

## Identities

| Thing | Value |
|---|---|
| Agent 6 (household 6) | `did:t3n:ee73dce031cb8009095b8cf0fcef6264fcdb5265` — **Kavach Guard — Mum** (keyId `db95e428c08fd44f`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Agent 7 (household 6) | `did:t3n:3f204786506cf693febbd95a93ac68881173c73b` — **Kavach Guard — Dad** (keyId `1525e3b87cd8f549`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **3,000** credits to each agent from the tenant balance (ledger seq 36992 Mum, 36993 Dad) |
| Delegation | Mum and Dad → `pausevault::check-payment` v0.1.1 only (11 grant rows after this step: agents 1–7, tenant, org profile reads) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Mum")` and
`t3n.createAgent(orgDid, "Kavach Guard — Dad")` — org-owned **agent** DIDs, not human user DIDs
onboarded through `addOrganisationMember` (that path is still blocked at the verified-email
directory gate; see `STEP11_ONBOARDING_ATTEMPT.md`).

## Shared family policy (`contract/examples/policy_family.json`)

```json
{
  "currency": "GBP",
  "auto_approve_cents": 1200,
  "hold_limit_cents": 5000,
  "monthly_limit_cents": 12000,
  "allowed_categories": ["groceries", "transport", "household", "kids", "utilities"],
  "allowed_merchants": ["tesco", "sainsburys", "tfl", "amazon", "boots", "octopus-energy"],
  "blocked_merchants": ["bet365", "casino", "crypto-exchange"],
  "daily_limit": 8,
  "hold_ttl_secs": 3600
}
```

The story: two parents' voice/AI agents draw on the same household pot. Everyday essentials up to
£12 auto-approve; £12–£50 needs the guardian; £120 is the monthly budget; **8 payments a day is a
household cap shared by both agents**; `bet365` / `casino` / `crypto-exchange` are blocked outright
and both agents are restricted to the six-merchant allowlist. A sibling agent cannot approve its
own hold (`approval_requires_owner`), only the guardian owner can.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day) and
`policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), this is the first **multi-agent
household**: one policy, one receipt chain, one ledger, two delegated DIDs.

## Run (`step15_household6.ts`, `proof/step15_household6_run.log`)

The script is idempotent: it reuses existing `T3N_AGENT6_DID` / `T3N_AGENT7_DID`, records funding in
`.step15_state.json`, resets the vault (`forget` + `set-policy` with `policy_family.json`), then
paces fifteen calls 4 s apart, alternating Mum and Dad across one shared chain.

| Receipt seq | Agent | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Mum | `f-1` tesco groceries 900 | **ALLOW** | `auto_approve` |
| 2 | Dad | `f-2` sainsburys groceries 1,150 | **ALLOW** | `auto_approve` |
| 3 | Mum | `f-3` amazon household 3,000 | **HOLD** | `guardian_approval_required` (pending hold, TTL 1 h) |
| 4 | Dad | `f-3` with `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a sibling agent cannot approve) |
| 5 | owner | approve `f-3` amazon household 3,000 | **ALLOW** | `guardian_approved` (owner self-call; ledger +3,000) |
| 6 | Mum | `f-3` replay after approval | **BLOCK** | `duplicate_payment` |
| 7 | Dad | `f-4` bet365 bills 1,000 | **BLOCK** | `merchant_blocked` |
| 8 | Mum | `f-5` amazon household 5,500 | **BLOCK** | `amount_above_hold_limit` (hold limit £50) |
| 9 | Mum | `f-6` octopus-energy utilities 1,000 | **ALLOW** | `auto_approve` |
| 10 | Dad | `f-7` tfl transport 850 | **ALLOW** | `auto_approve` |
| 11 | Mum | `f-8` boots kids 1,100 | **ALLOW** | `auto_approve` |
| 12 | Dad | `f-9` tesco groceries 1,100 | **ALLOW** | `auto_approve` |
| 13 | Mum | `f-10` tesco groceries 1,100 (8th charge today) | **ALLOW** | `auto_approve` — fills the shared daily cap |
| 14 | Dad | `f-11` sainsburys groceries 900 | **BLOCK** | `daily_limit_reached` (cap filled by both agents) |
| 15 | Mum | `f-12` amazon household 2,000 | **BLOCK** | `monthly_limit_exceeded` (shared £120 budget) |

- Reset `forget` deleted **8** rows (household 5's policy, chain, ledger, executed markers and the
  pending `h5-2` hold) → `set-policy` `{policy_set:true}`.
- After seq 15, owner `status`: `has_policy:true, spent_cents:10200, txn_count:8, day_txn_count:8,
  monthly_remaining_cents:1800, chain:{seq:15, head:8022bf13c363133ab073018ff3c65a55adb61cba5fd80372c1c0919fa1b7b9af}}`.
- `verifyChain(receipts)` (TS): **15 receipts verified**, head `8022bf13c363…` — equals
  `status.chain.head`.
- Per agent: **Mum 8 receipts** (seq 1, 3, 6, 8, 9, 11, 13, 15 → ALLOW×4, HOLD×1, BLOCK×3),
  **Dad 6 receipts** (seq 2, 4, 7, 10, 12, 14 → ALLOW×3, HOLD×1, BLOCK×2), owner 1 (seq 5).
- Spend: **4,200 credits** for the recorded delegated run (14 delegated calls × 300). The tenant
  balance path: `9,966,717.83 → 9,960,717.83` (after the 6,000 funding transfer) `→ 9,958,533.45`
  (after two grant updates, `forget`, `set-policy`, the owner approval and `status`: 2,184.39
  credits of owner self-calls).
- Delegation after the grants (11 rows): agents 1–7 → `pausevault::check-payment` v0.1.1; tenant +
  agent 1 → `voicepay::authorize-payment`; org → `user/contracts` + `user/profile-fields` reads.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all six live contract logs:

| Metric | Value |
|---|---|
| Unique DIDs with activity | **8** (tenant owner, agent 1, agents 2–5, Mum, Dad) — 9 provisioned incl. the org |
| Payment checks | **69** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 (8 Mum + 6 Dad + 1 owner) |
| — delegated agent checks | **64** = 13 (agent 1) + 5 + 9 + 11 + 12 + 14 (household 6, two agents) |
| — owner approvals | **5** = 4 (household 1) + 1 (household 6 shared-vault approval) |
| Verdicts | **ALLOW 25 · HOLD 16 · BLOCK 28** |
| Credits consumed | **22,152.01** = 19,200 delegated (64 × 300) + 2,952.01 owner self-calls |

## Honest limits

- **Agent DIDs, not human user DIDs.** Both household-6 identities are org-owned agents minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 6" is two distinct payment-agent DIDs
  sharing that one sealed vault — the shared cap is real because the state is shared. Each run
  resets the vault to that household's policy.
- **Owner self-calls are not added to the traction credit figure.** Household 6's owner calls
  (2,184.39 credits observed in the tenant balance path) are excluded from the 2,952.01 owner
  figure, the same convention as households 2–5; the 1 owner approval receipt is counted in the
  receipt totals.
- **The hold TTL is 1 h** and was not waited out in this run; `hold_expired` was proven live in
  household 4 (`STEP13_HOUSEHOLD4.md`).
