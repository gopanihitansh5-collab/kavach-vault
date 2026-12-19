# Step 17 — household 8: the renovation pot — ONE agent (Kavach Guard — Builder) with a 60 s hold TTL on T3N testnet

Date: 2026-12-19 (UTC; run at 2026-12-19T19:14:33Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD8: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 3,000 credits from the tenant balance (+4,000 top-up after the first attempt
hit an insufficient-credit 403 at the 12th delegated call), granted `pausevault::check-payment` v0.1.1
only, and made to act under a £1,000 **renovation-pot** policy (`contract/examples/policy_renovation.json`,
60 s hold TTL). Seventeen live receipts ran against contract 1315 — thirteen delegated checks by the
builder's agent and four owner self-calls — including the **first live proof that an expired hold
cannot be approved even by the owner**: the owner's approval arrives after the 60 s TTL and the
contract refuses it, renewing the hold with a fresh TTL instead.

## Identities

| Thing | Value |
|---|---|
| Agent 10 (household 8) | `did:t3n:8ab5207492f5f1427bcaf0ea578986a0c2ad0952` — **Kavach Guard — Builder** (keyId `ccc2d048645d62db`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **3,000** credits (seq 38389) + **4,000** top-up (seq 38411) from the tenant balance — 7,000 in total |
| Delegation | Builder → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Builder")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing a delegatee slot at the 10-delegatee cap

Step 16 discovered that the tenant's member-delegation document accepts at most **10 unique
delegatees**; after household 7 the document held 11 rows / 10 delegatees (agents 1–9 on
`pausevault::check-payment` v0.1.1 plus agent 1 and the tenant on `voicepay::authorize-payment`), so a
new grant would have been the 11th delegatee and refused. Household 8 was onboarded **without a second
owner identity** by retiring the tenant's own onboarding-era `voicepay::authorize-payment` self-grant
row (created by the step-5 `fanOutGrant`; already proven live in `ONBOARDING.md`, no vault flow calls
`voicepay`). Agent 1 keeps its own `voicepay` row, so the original voicepay demo stays reproducible.
The run log records `retired 1 tenant voicepay self-grant row(s) to free a delegatee slot (cap: 10)`
and the resulting 11 rows:

- agents 1–9 + Builder → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

**Consequence for scaling:** the cap is full again. A ninth household would need either a second
owner identity (a new tenant) or an existing agent's `pausevault` grant retired (e.g. agent 1) — the
tenant's own row is gone. This is still a real T3N platform limit for any single-owner app that
onboards one delegated agent per household.

## Renovation-pot policy (`contract/examples/policy_renovation.json`)

```json
{
  "currency": "GBP",
  "auto_approve_cents": 5000,
  "hold_limit_cents": 50000,
  "monthly_limit_cents": 100000,
  "allowed_categories": ["building-materials", "tools", "trades", "delivery"],
  "allowed_merchants": ["wickes", "screwfix", "toolstation", "selco", "city-plumbing", "b-and-q"],
  "blocked_merchants": ["crypto-exchange", "gift-cards"],
  "daily_limit": 4,
  "hold_ttl_secs": 60
}
```

The story: the homeowner sets a **£1,000 renovation pot** and gives the builder's payment agent a
delegated identity that can only ask the vault. Materials up to £50 auto-approve; invoices £50–£500
need the homeowner's approval; £500 is the single-payment ceiling; **4 payments a day and £1,000 a
month** are caps; `crypto-exchange` and `gift-cards` are blocked outright and the builder may only pay
the six-merchant allowlist (wickes, screwfix, toolstation, selco, city-plumbing, b-and-q); a pending
hold expires after **60 seconds** unless the homeowner approves it inside the window.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day) and `policy_care.json` (auto £10 / hold £45 / £90 mo / 6
per day, 60 s TTL), this is the **renovation pot**: larger amounts (auto band £50, hold band up to
£500, £1,000 monthly), trade-specific categories and an allowlist of builders' merchants, 4/day and a
60 s hold TTL — and the first scenario to exercise the **expired-hold approval refusal** from the
owner's side.

## Run (`step17_household8.ts`, `proof/step17_household8_run.log`)

The script is idempotent: it reuses `T3N_AGENT10_DID`, records funding and the top-up in
`.step17_state.json`, resets the vault (`forget` + `set-policy` with `policy_renovation.json`) and
paces the calls 4 s apart. After the `r-2` hold is created it waits out the real 60 s TTL (38 s of
sleep on top of six paced calls) before the owner's first approval attempt.

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Builder | `r-1` wickes building-materials 4,500 (£45) | **ALLOW** | `auto_approve` |
| 2 | Builder | `r-2` screwfix tools 18,500 (£185) | **HOLD** | `guardian_approval_required` — pending hold, 60 s TTL |
| 3 | Builder | `r-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 4 | Builder | `r-2` screwfix tools 19,000 (different amount) | **BLOCK** | `hold_mismatch` |
| 5 | Builder | `r-3` crypto-exchange building-materials 10,000 | **BLOCK** | `merchant_blocked` |
| 6 | Builder | `r-4` argos tools 8,000 | **BLOCK** | `merchant_not_allowed` |
| 7 | Builder | `r-5` wickes holiday 6,000 | **BLOCK** | `category_not_allowed` |
| 8 | Builder | `r-6` screwfix tools 65,000 | **BLOCK** | `amount_above_hold_limit` (£500 ceiling) |
| — | — | *wait for the 60 s `r-2` hold TTL (38 s sleep on top of 6 paced calls)* | — | — |
| 9 | **owner** | approve `r-2` screwfix tools 18,500 — **after the TTL expired** | **HOLD** | `guardian_approval_required`, `hold_expired` — **even the owner cannot approve an expired hold; the hold is renewed with a fresh 60 s TTL** |
| 10 | owner | approve `r-2` screwfix tools 18,500 (inside the renewed TTL) | **ALLOW** | `guardian_approved` (ledger +18,500) |
| 11 | Builder | `r-2` replay after approval | **BLOCK** | `duplicate_payment` |
| 12 | Builder | city-plumbing trades 46,800 (£468), **no `payment_id`** | **HOLD** | `guardian_approval_required` — contract **mints `hold-1`** (returned `payment_id` + receipt `payment_id` = `hold-1`) |
| 13 | owner | approve `hold-1` city-plumbing trades 46,800 | **ALLOW** | `guardian_approved` (ledger +46,800) |
| 14 | Builder | `r-8` selco delivery 22,000 | **HOLD** | `guardian_approval_required` |
| 15 | owner | approve `r-8` selco delivery 22,000 | **ALLOW** | `guardian_approved` (4th charge today — daily cap now full) |
| 16 | Builder | `r-9` wickes building-materials 5,000 | **BLOCK** | `daily_limit_reached` (cap filled: 4/4) |
| 17 | Builder | `r-10` toolstation tools 9,500 | **BLOCK** | `monthly_limit_exceeded` (91,800 + 9,500 > 100,000) |

- Reset `forget` deleted **7** rows (household 7's policy, chain, ledger and 4 executed markers) →
  `set-policy` `{policy_set:true}`.
- After seq 17, owner `status`: `has_policy:true, spent_cents:91800, txn_count:4, day_txn_count:4,
  monthly_remaining_cents:8200, chain:{seq:17, head:0c8a58c77220dbcb83d3717ba49569ce3f2257addf278dd81f18d9db9f67878c}}`.
- `verifyChain(receipts)` (TS): **17 receipts verified**, head `0c8a58c77220dbcb…` — equals
  `status.chain.head`.
- Per caller: **Builder 13 receipts** (seq 1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 14, 16, 17 → ALLOW×1,
  HOLD×4, BLOCK×8), **owner 4** (seq 9 HOLD `hold_expired`, seq 10, 13, 15 ALLOW).
- Spend: **3,900 credits** for the recorded delegated run (13 delegated calls × 300). The tenant
  balance path across both attempts: `9,949,505.97` (after a 30.54-credit read-only pre-run probe;
  step 16 ended at `9,949,536.51`) → funding `-7,000` → `9,937,460.02` at the end of the recorded
  run. Owner/admin calls total **5,045.94 credits** across the two attempts (createAgent, delegation
  update, forget, set-policy, 4 owner checks, status, plus the 30.54 probe), of which **7,000** is the
  builder funding; like households 2–7 they are not added to the recorded owner figure.
- **First attempt (not counted):** with only 3,000 credits funded the builder made 11 delegated calls
  and the 12th (`r-9`) returned HTTP 403 ≈ `insufficient_credit` (the run log of record is the
  retry). The builder was topped up +4,000 (seq 38411), the vault reset with `forget` and the full
  17-receipt scenario re-run; only the second run is recorded. **Lesson:** at the measured 300-credit
  rate one agent needs ~300 × checks + margin (13 checks → 7,000 funded).
- Delegation after the grants (11 rows, 10 delegatees): agents 1–9 + Builder → `pausevault::check-payment`
  v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0; the tenant's voicepay self-grant row retired
  to free the slot.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all eight live contract logs (household 8 via `parseHousehold8Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **11** (tenant owner, agent 1, agents 2–5, Mum, Dad, Nani, Carer, Builder) — 12 provisioned incl. the org |
| Payment checks | **104** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 + 17 household 8 |
| — delegated agent checks | **93** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 (Builder) |
| — owner approvals | **11** = 4 (household 1) + 1 (household 6) + 2 (household 7) + 4 (household 8) |
| Verdicts | **ALLOW 35 · HOLD 25 · BLOCK 44** |
| Credits consumed | **30,852.01** = 27,900 delegated (93 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-8 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 8" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 delegatees; the cap is full
  again after this step (the tenant's voicepay self-grant row was retired to onboard the Builder).
  The live refusal from step 16 is quoted in `STEP16_HOUSEHOLD7.md`. A further household needs a
  second owner identity or retiring an existing agent's `pausevault` grant.
- **Owner self-calls are not added to the traction credit figure.** Household 8's owner/admin calls
  (5,045.94 credits observed across both attempts, including the 7,000 builder funding) are excluded
  from the 2,952.01 owner figure, the same convention as households 2–7; its 4 owner call receipts
  (including the refused expired-hold approval) are counted in the receipt totals.
- **The hold TTL is 60 s and was genuinely waited out** (38 s sleep after 6 paced calls ≈ 64 s since
  hold creation). The renewed hold was then owner-approved ~4 s later, inside its fresh TTL.
- **First attempt needed a top-up.** 3,000 credits covered 11 of 13 delegated calls; a +4,000 top-up
  (seq 38411) preceded the recorded run. Only the recorded run's receipts and credits are counted.
