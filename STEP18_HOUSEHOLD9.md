# Step 18 — household 9: Papa's pension pot — ONE agent (Kavach Guard — Papa), the first INR policy, 60 s hold TTL on T3N testnet

Date: 2026-12-20 (UTC; run at 2026-12-20T00:01:29Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD9: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 4,500 credits from the tenant balance, granted `pausevault::check-payment`
v0.1.1 only, and made to act under a **₹15,000/month household pension pot in INR** (paise amounts;
`contract/examples/policy_inr_pot.json`, 60 s hold TTL). Eighteen live receipts ran against contract
1315 — fourteen delegated checks by Papa's agent and four owner self-calls — the **first INR
household** and the first live `currency_mismatch` on a GBP request against an INR policy.

## Identities

| Thing | Value |
|---|---|
| Agent 11 (household 9) | `did:t3n:1ee5f349ed3312681cc4ed644300c1b4163f1ccd` — **Kavach Guard — Papa** (keyId `95f4e93dc56b57df`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **4,500** credits (seq 39014) from the tenant balance (one call — 14 delegated checks × 300 = 4,200) |
| Delegation | Papa → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Papa")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing a delegatee slot at the 10-delegatee cap

The member-delegation document accepts at most **10 unique delegatees** and was full after step 17
(agents 1–10; agent 1 holding two rows, `voicepay` + `pausevault`). Household 9 was onboarded
**without a second owner identity** by retiring household 2's agent — **Kavach Guard — Amma**
(`did:t3n:7782ef2d…fc07`, `T3N_AGENT2_DID`): its one `pausevault::check-payment` row was removed to
free the slot. Amma's **5 live receipts stay pinned** (`proof/step10_household2_run.log`) and every
reason code it proved (ALLOW, HOLD, `merchant_blocked`, `amount_above_hold_limit`,
`approval_requires_owner`) is re-proved by later households. The run log records
`retired 1 household-2 (Amma) grant row(s) to free a delegatee slot (cap: 10)` and the resulting 11
rows:

- agents 1, 3–10 + Papa → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

**Consequence for scaling:** the cap is full again. A tenth household needs either a second owner
identity (a new tenant — the wallet-only DID from step 11 cannot self-admit: `submitUserInput` with
`becomeDevTenant` returns `email_not_verified`, and the testnet OTP email provider answered
`Email provider temporarily unavailable` on 2026-12-19, see `BLOCKERS.md`) or another existing
agent's grant retired. This remains a real T3N platform limit for any single-owner app that onboards
one delegated agent per household.

## Pension-pot policy (`contract/examples/policy_inr_pot.json`)

```json
{
  "currency": "INR",
  "auto_approve_cents": 50000,
  "hold_limit_cents": 500000,
  "monthly_limit_cents": 1500000,
  "allowed_categories": ["groceries", "bills", "education", "transport", "food"],
  "allowed_merchants": ["bigbasket", "jio", "lic", "school-fees", "irctc", "swiggy"],
  "blocked_merchants": ["zerodha", "dream11", "crypto-exchange", "gift-cards"],
  "daily_limit": 4,
  "hold_ttl_secs": 60
}
```

All amounts are **paise** (minor units), the same integer field the GBP policies use as pence. The
story: Papa sets a **₹15,000 monthly pension pot** and gives his payment agent a delegated identity
that can only ask the vault. Groceries, mobile bills, the LIC premium, school fees, train tickets
and food delivery up to ₹500 auto-approve; ₹500–₹5,000 needs Papa's own approval; ₹5,000 is the
single-payment ceiling; **4 payments a day and ₹15,000 a month** are caps; trading apps (`zerodha`),
betting (`dream11`), `crypto-exchange` and `gift-cards` are blocked outright and the agent may only
pay the six-merchant allowlist; a pending hold expires after **60 seconds** unless Papa approves it
inside the window.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day), `policy_care.json` (auto £10 / hold £45 / £90 mo / 6
per day, 60 s TTL) and `policy_renovation.json` (auto £50 / hold £500 / £1,000 mo / 4 per day, 60 s
TTL), this is the **INR pension pot**: the first policy in rupees — **the contract checks
`currency` against the policy, so amounts are currency-agnostic and a GBP request is blocked live**
(`currency_mismatch`, a reason first proved in step 13 and now shown as the currency guard on an
INR pot).

## Run (`step18_household9.ts`, `proof/step18_household9_run.log`)

The script is idempotent: it reuses `T3N_AGENT11_DID`, records funding in `.step18_state.json`,
resets the vault (`forget` + `set-policy` with `policy_inr_pot.json`) and paces the calls 4 s apart.
After the `p-2` hold is created it waits out the real 60 s TTL (34 s of sleep on top of nine paced
calls) before the owner's first approval attempt. Run after 00:00 UTC so the whole scenario sits in
one UTC day (the contract's cartesian `day` string is UTC).

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Papa | `p-1` bigbasket groceries 45,000 (₹450) | **ALLOW** | `auto_approve` |
| 2 | Papa | `p-2` lic bills 185,000 (₹1,850) | **HOLD** | `guardian_approval_required` — pending hold, 60 s TTL |
| 3 | Papa | `p-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 4 | Papa | `p-2` lic bills 190,000 (different amount) | **BLOCK** | `hold_mismatch` |
| 5 | Papa | `p-3` dream11 food 200,000 (₹2,000) | **BLOCK** | `merchant_blocked` (betting app) |
| 6 | Papa | `p-4` ola transport 30,000 (₹300) | **BLOCK** | `merchant_not_allowed` |
| 7 | Papa | `p-5` jio travel 60,000 (₹600) | **BLOCK** | `category_not_allowed` |
| 8 | Papa | `p-6` lic bills 600,000 (₹6,000) | **BLOCK** | `amount_above_hold_limit` (₹5,000 ceiling) |
| 9 | Papa | `p-7` irctc transport 1,200 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the INR pot) |
| — | — | *wait for the 60 s `p-2` hold TTL (34 s sleep on top of 9 paced calls)* | — | — |
| 10 | **owner** | approve `p-2` lic bills 185,000 — **after the TTL expired** | **HOLD** | `guardian_approval_required`, `hold_expired` — even the owner cannot approve an expired hold; it is renewed with a fresh 60 s TTL |
| 11 | owner | approve `p-2` lic bills 185,000 (inside the renewed TTL) | **ALLOW** | `guardian_approved` (ledger +185,000) |
| 12 | Papa | `p-2` replay after approval | **BLOCK** | `duplicate_payment` |
| 13 | Papa | school-fees education 450,000 (₹4,500), **no `payment_id`** | **HOLD** | `guardian_approval_required` — contract **mints `hold-1`** (returned `payment_id` + receipt `payment_id` = `hold-1`) |
| 14 | owner | approve `hold-1` school-fees education 450,000 | **ALLOW** | `guardian_approved` (ledger +450,000) |
| 15 | Papa | `p-8` swiggy food 480,000 (₹4,800) | **HOLD** | `guardian_approval_required` |
| 16 | owner | approve `p-8` swiggy food 480,000 | **ALLOW** | `guardian_approved` (4th charge today — daily cap now full) |
| 17 | Papa | `p-9` bigbasket groceries 40,000 (₹400) | **BLOCK** | `daily_limit_reached` (cap filled: 4/4) |
| 18 | Papa | `p-10` irctc transport 400,000 (₹4,000) | **BLOCK** | `monthly_limit_exceeded` (1,160,000 + 400,000 > 1,500,000) |

- Reset `forget` deleted **7** rows (household 8's policy, chain, ledger and 4 executed markers) →
  `set-policy` `{policy_set:true}`.
- After seq 18, owner `status`: `has_policy:true, spent_cents:1160000, txn_count:4,
  day_txn_count:4, day:"2026-12-20", monthly_remaining_cents:340000,
  chain:{seq:18, head:aa874db00694622bdf7ddc7435502b71b99fad318944b9d45ef33c70586739d7}}`.
- `verifyChain(receipts)` (TS): **18 receipts verified**, head `aa874db00694622b…` — equals
  `status.chain.head`.
- Per caller: **Papa 14 receipts** (seq 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 15, 17, 18 → ALLOW×1,
  HOLD×4, BLOCK×9), **owner 4** (seq 10 HOLD `hold_expired`, seq 11, 14, 16 ALLOW).
- Spend: **4,200 credits** for the recorded delegated run (14 delegated calls × 300). The tenant
  balance path: `9,937,460.02` (step 17 end) → funding `-4,500` → `9,932,960.02` → `9,930,126.47` at
  the end of the run, i.e. **2,833.56 credits** of owner/admin calls (createAgent, the delegation
  update that retired Amma's row, forget, set-policy, 4 owner checks, status); like households 2–8
  they are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 delegatees): agents 1, 3–10 + Papa →
  `pausevault::check-payment` v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0; household 2's
  Amma row retired to free the slot.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all nine live contract logs (household 9 via `parseHousehold9Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **12** (the tenant owner + 11 org-owned agent DIDs: agent 1, agents 3–5, Mum, Dad, Nani, Carer, Builder, Papa — plus Amma, whose 5 receipts stay counted historically though her grant was retired) — 13 provisioned incl. the org |
| Payment checks | **122** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 + 17 household 8 + 18 household 9 |
| — delegated agent checks | **107** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 (Builder) + 14 (Papa) |
| — owner approvals | **15** = 4 + 1 + 2 + 4 + 4 (household 9) |
| Verdicts | **ALLOW 39 · HOLD 30 · BLOCK 53** |
| Credits consumed | **35,052.01** = 32,100 delegated (107 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-9 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`). The second-tenant self-admit probe
  (2026-12-19) returned `email_not_verified` / OTP email provider unavailable (`BLOCKERS.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 9" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 delegatees; the cap is full
  again after this step (household 2's Amma row was retired to onboard Papa). A further household
  needs a second owner identity or another existing agent's `pausevault` grant retired.
- **Amma's grant is retired, its receipts are not.** Household 2's 5 receipts stay in the proof pack
  and in the traction totals; the agent itself can no longer call `check-payment` (its row was the
  slot freed for Papa). Every reason code it proved is re-proved by later households.
- **Owner self-calls are not added to the traction credit figure.** Household 9's owner/admin calls
  (2,833.56 credits observed, including the 4,500 funding) are excluded from the 2,952.01 owner
  figure, the same convention as households 2–8; its 4 owner call receipts (including the refused
  expired-hold approval) are counted in the receipt totals.
- **The hold TTL is 60 s and was genuinely waited out** (34 s sleep after 9 paced calls ≈ 64 s since
  hold creation). The renewed hold was then owner-approved ~4 s later, inside its fresh TTL.
- **The run waited for 00:00 UTC** so the whole scenario sits in one UTC day (`day:"2026-12-20"`);
  the contract's daily count compares `ledger.day == today` on the cluster's UTC clock.
