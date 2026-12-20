# Step 21 — household 12: Anya's share-house pot — ONE agent (Kavach Guard — Anya), the first AUD policy, the FIRST policy with NO merchant allowlist, and the FIRST live boundary proofs at every amount line on T3N testnet

Date: 2026-12-20 (UTC; run at 2026-12-20T11:47:57Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD12: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,000 credits from the tenant balance, granted `pausevault::check-payment`
v0.1.1 only, and made to act under an **A$500/month share-house pot in AUD** (Australian-cent
amounts; `contract/examples/policy_sharehouse_aud.json`, 60 s hold TTL). Twenty-two live receipts ran
against contract 1315 — fourteen delegated checks by Anya's agent and eight owner self-calls. This
household proves four new things live:

1. **The first AUD policy** — a fifth currency after GBP, INR, EUR and USD (a GBP request against the
   AUD pot is a live `currency_mismatch` block).
2. **The first policy with NO `allowed_merchants` list** (open payee list): the optional allowlist
   branch of the contract is exercised live — a never-listed merchant (`opal-card`) is accepted while
   the blocked list (`casino`) is still enforced.
3. **The first live boundary proofs at every amount line of the contract:**
   - `amount == auto_approve_cents` (A$20.00 exactly) → **ALLOW** `auto_approve` (seq 1);
     `amount == auto_approve_cents + 1` (A$20.01) → **HOLD** (seq 2);
   - `amount == hold_limit_cents` (A$200.00 exactly) → **HOLD** (seq 8);
     `amount == hold_limit_cents + 1` (A$200.01) → **BLOCK** `amount_above_hold_limit` (seq 9);
   - `spent + amount == monthly_limit_cents` (A$480.00 + A$20.00 == A$500.00 exactly) → **ALLOW**
     (seq 21); one more attempt (A$1.00) → **BLOCK** `monthly_limit_exceeded` (seq 22).
4. **The first live proof that an owner `guardian_approved` request for an UNKNOWN payment creates a
   HOLD instead of executing** (seq 15): approval resolves an existing hold only — the owner cannot
   one-shot approve; the very next owner call approves it (seq 16).

## Identities

| Thing | Value |
|---|---|
| Agent 14 (household 12) | `did:t3n:6238c6c64729ed0277f35ef2b8de91874a6228e6` — **Kavach Guard — Anya** (keyId `ce312cfb8a16f972`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,000** credits (seq 40396) from the tenant balance (14 delegated checks × 300 = 4,200; 800 buffer left on the agent) |
| Delegation | Anya → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Anya")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing a delegatee slot at the 10-delegatee cap

The member-delegation document accepts at most **10 unique delegatees** and was full after step 20
(agents 1, 5–13; agent 1 holding two rows, `voicepay` + `pausevault`). Household 12 was onboarded
**without a second owner identity** by retiring household 5's agent — **Kavach Guard — Grandad**
(`did:t3n:8e80c680…a533`, `T3N_AGENT5_DID`): its one `pausevault::check-payment` row was removed to
free the slot. Grandad's **12 live receipts stay pinned** (`proof/step14_household5_run.log`) and
every reason code it proved (ALLOW, HOLD, `merchant_blocked` ×2, `merchant_not_allowed`,
`category_not_allowed`, `amount_above_hold_limit`, `approval_requires_owner`, `daily_limit_reached`)
is re-proved by later households. The run log records
`retired 1 household-5 (Grandad) grant row(s) to free a delegatee slot (cap: 10)` and the resulting
11 rows:

- agents 1, 6–12, 13 (Sam) + Anya → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

**Consequence for scaling:** the cap is full again. A thirteenth household needs either a second
owner identity (a new tenant — the wallet-only DID from step 11 cannot self-admit: `submitUserInput`
with `becomeDevTenant` returns `email_not_verified`, and the testnet OTP email provider answered
`Email provider temporarily unavailable` on 2026-12-19, see `BLOCKERS.md`) or another existing
agent's grant retired. This remains a real T3N platform limit for any single-owner app that onboards
one delegated agent per household.

## Share-house policy (`contract/examples/policy_sharehouse_aud.json`)

```json
{
  "currency": "AUD",
  "auto_approve_cents": 2000,
  "hold_limit_cents": 20000,
  "monthly_limit_cents": 50000,
  "allowed_categories": ["rent", "groceries", "transport", "utilities", "food"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards"],
  "daily_limit": 10,
  "hold_ttl_secs": 60
}
```

Note what is **absent**: there is no `allowed_merchants` key. The contract models the allowlist as an
optional `Option<Vec<String>>`; when it is omitted, only `blocked_merchants` is enforced — an **open
payee list**. This is the first run to exercise that branch live. All amounts are **Australian
cents** (minor units), the same integer field the GBP (pence), INR (paise), EUR (euro-cent) and USD
(US-cent) policies use. The story: Anya shares a house and sets an **A$500 monthly pot** for her
payment agent. Groceries and rent up to A$20 auto-approve; A$20–A$200 needs Anya's own approval;
A$200 is the single-payment ceiling; **10 payments a day and A$500 a month** are caps; `casino`,
`crypto-exchange` and `gift-cards` are blocked outright but any other merchant (e.g. `opal-card`)
may be paid; a pending hold expires after **60 seconds** unless Anya approves it inside the window.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day), `policy_care.json` (auto £10 / hold £45 / £90 mo / 6
per day, 60 s TTL), `policy_renovation.json` (auto £50 / hold £500 / £1,000 mo / 4 per day, 60 s
TTL), `policy_inr_pot.json` (INR auto ₹500 / hold ₹5,000 / ₹15,000 mo / 4 per day),
`policy_travel_eur.json` (EUR auto €30 / hold €300 / €1,200 mo / 5 per day, 60 s TTL) and
`policy_campus_usd.json` (USD auto $25 / hold $250 / $600 mo / 5 per day, 60 s TTL), this is the
**AUD open-payee share-house pot** whose numbers are chosen so the run touches every boundary
exactly.

## Run (`step21_household12.ts`, `proof/step21_household12_run.log`)

The script is idempotent: it reuses `T3N_AGENT14_DID`, records funding in `.step21_state.json`,
resets the vault (`forget` deleted 9 rows + `set-policy` with `policy_sharehouse_aud.json`) and paces
the calls 4 s apart. After the `a-6` hold is created it waits out the real 60 s TTL (51 s of sleep
on top of the paced calls) before the owner's first approval attempt.

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Anya | `a-1` woolworths groceries 2,000 (**== auto line A$20.00**) | **ALLOW** | `auto_approve` — boundary inclusive |
| 2 | Anya | `a-2` woolworths groceries 2,001 (**auto + 1 cent**) | **HOLD** | `guardian_approval_required` — boundary exclusive; 60 s TTL hold |
| 3 | Anya | `a-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 4 | owner | approve `a-2` woolworths groceries 2,001 | **ALLOW** | `guardian_approved` (ledger +2,001 → spent 4,001) |
| 5 | Anya | `a-3` `opal-card` transport 1,500 (**merchant never on any allowlist**) | **ALLOW** | `auto_approve` — the open-payee (no `allowed_merchants`) branch, first live proof |
| 6 | Anya | `a-4` casino groceries 3,000 | **BLOCK** | `merchant_blocked` — the blocked list still applies without an allowlist |
| 7 | Anya | `a-5` woolworths crypto 3,000 | **BLOCK** | `category_not_allowed` |
| 8 | Anya | `a-6` woolworths rent 20,000 (**== hold line A$200.00**) | **HOLD** | `guardian_approval_required` — boundary inclusive |
| 9 | Anya | `a-7` woolworths rent 20,001 (**hold line + 1 cent**) | **BLOCK** | `amount_above_hold_limit` — boundary exclusive |
| 10 | Anya | `a-8` woolworths rent 5,000 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the AUD pot) |
| 11 | owner | approve `a-6` amount 19,999 (different amount) | **BLOCK** | `hold_mismatch` |
| — | — | *wait for the 60 s `a-6` hold TTL (51 s sleep on top of the paced calls)* | — | — |
| 12 | **owner** | approve `a-6` woolworths rent 20,000 — **after the TTL expired** | **HOLD** | `guardian_approval_required`, `hold_expired` — even the owner cannot approve an expired hold; it is renewed with a fresh 60 s TTL |
| 13 | owner | approve `a-6` woolworths rent 20,000 (inside the renewed TTL) | **ALLOW** | `guardian_approved` (ledger +20,000 → spent 25,501) |
| 14 | Anya | `a-6` replay after approval | **BLOCK** | `duplicate_payment` |
| 15 | **owner** | `a-9` woolworths groceries 8,000 + `guardian_approved:true` — **unknown payment, no pending hold** | **HOLD** | `guardian_approval_required` — **first live proof: an owner pre-approve with no pending hold creates the hold instead of executing** (no `guardian_approved`, no `approval_requires_owner`) |
| 16 | owner | approve `a-9` woolworths groceries 8,000 | **ALLOW** | `guardian_approved` (ledger +8,000 → spent 33,501) |
| 17 | Anya | woolworths groceries 5,000, **no `payment_id`** | **HOLD** | `guardian_approval_required` — contract **mints `hold-1`** (returned `payment_id` + receipt `payment_id` = `hold-1`) |
| 18 | owner | approve `hold-1` woolworths groceries 5,000 | **ALLOW** | `guardian_approved` (ledger +5,000 → spent 38,501) |
| 19 | Anya | `a-12` woolworths rent 9,499 | **HOLD** | `guardian_approval_required` |
| 20 | owner | approve `a-12` woolworths rent 9,499 | **ALLOW** | `guardian_approved` (ledger +9,499 → spent 48,000) |
| 21 | Anya | `a-14` woolworths groceries 2,000 (**48,000 + 2,000 == A$500 monthly cap exactly**) | **ALLOW** | `auto_approve` — **boundary inclusive**: spent is now exactly 50,000 and `monthly_remaining_cents` is 0 |
| 22 | Anya | `a-15` woolworths groceries 100 (**one attempt over the monthly cap**) | **BLOCK** | `monthly_limit_exceeded` (50,000 + 100 > 50,000) |

- Reset `forget` deleted **9** rows (household 11's policy, chain, ledger and executed markers) →
  `set-policy` `{policy_set:true}` (AUD share-house policy, auto A$20).
- After seq 22, owner `status`: `has_policy:true, spent_cents:50000, txn_count:8,
  day_txn_count:8, day:"2026-12-20", month:"2026-12", monthly_remaining_cents:0,
  policy:{currency:"AUD", auto_approve_cents:2000, hold_limit_cents:20000,
  monthly_limit_cents:50000, daily_limit:10, hold_ttl_secs:60, allowed_categories:[…],
  blocked_merchants:[…]} — with **no `allowed_merchants` key** (it is `None`), confirming the open
  payee list was stored, and `chain:{seq:22,
  head:067ca36b7329207c6ca7dcb7e7e1c7643e925622664d1c741e5b5a3475b2356d}`.
- `verifyChain(receipts)` (TS): **22 receipts verified**, head `067ca36b7329207c…` — equals
  `status.chain.head`; verdict tally **ALLOW 8 / HOLD 7 / BLOCK 7**.
- Per caller: **Anya 14 receipts** (seq 1, 2, 3, 5, 6, 7, 8, 9, 10, 14, 17, 19, 21, 22 → ALLOW×3,
  HOLD×5, BLOCK×6), **owner 8** (seq 4, 11, 12, 13, 15, 16, 18, 20 → ALLOW×5, HOLD×2, BLOCK×1).
- Spend: **4,200 credits** for the recorded delegated run (14 delegated calls × 300). The tenant
  balance path: `9,913,159.14` (step 20 end) → funding `-5,000` → `9,908,159.14` → `9,903,884.63`
  at the end of the run, i.e. **4,274.51 credits** of owner/admin calls (createAgent, the
  delegation update that retired Grandad's row, forget, set-policy, 8 owner check-payment calls,
  status); like households 2–11 they are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 delegatees): agents 1, 6–13 + Anya →
  `pausevault::check-payment` v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0; household 5's
  Grandad row retired to free the slot.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all twelve live contract logs (household 12 via
`parseHousehold12Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **15** (the tenant owner + 14 org-owned agent DIDs: agent 1, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya — plus the historically counted Amma, Rohan, Priya and Grandad, whose receipts stay pinned though their grants were retired) — 16 provisioned incl. the org |
| Payment checks | **183** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 + 17 household 8 + 18 household 9 + 20 household 10 + 19 household 11 + 22 household 12 |
| — delegated agent checks | **152** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 (Builder) + 14 (Papa) + 15 (Léa) + 16 (Sam) + 14 (Anya) |
| — owner approvals | **31** = 4 + 1 + 2 + 4 + 4 (household 9) + 5 (household 10) + 3 (household 11) + 8 (household 12) |
| Verdicts | **ALLOW 57 · HOLD 48 · BLOCK 78** |
| Credits consumed | **48,552.01** = 45,600 delegated (152 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-12 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`). The second-tenant self-admit probe
  (2026-12-19) returned `email_not_verified` / OTP email provider unavailable (`BLOCKERS.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 12" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 delegatees; the cap is full
  again after this step (household 5's Grandad row was retired to onboard Anya). A further household
  needs a second owner identity or another existing agent's `pausevault` grant retired.
- **Grandad's grant is retired, his receipts are not.** Household 5's 12 receipts stay in the proof
  pack and in the traction totals; the agent itself can no longer call `check-payment` (his row was
  the slot freed for Anya). Every reason code he proved is re-proved by later households.
- **`daily_limit_reached` is not re-proved in this run by design.** The policy sets
  `daily_limit: 10` and the run makes 8 charges; the exact monthly-cap boundary (seq 21) ends the
  ALLOWs before the day count could reach 10. `daily_limit_reached` was proved live in households
  3–11 and is covered by the native contract tests.
- **The boundary proofs are live receipts, not unit tests only.** Each boundary is a pair: the
  inclusive side is a receipt on testnet (seq 1, 8, 21) and the exclusive side is the next receipt
  (seq 2, 9, 22), all in one chain from genesis with `status` agreeing on spent 50,000 / day count 8
  / chain seq 22.
- **Owner self-calls are not added to the traction credit figure.** Household 12's owner/admin calls
  (4,274.51 credits observed, including the 5,000 funding) are excluded from the 2,952.01 owner
  figure, the same convention as households 2–11; its 8 owner call receipts (including the refused
  expired-hold approval, the hold-mismatch block and the pre-approve-without-hold HOLD) are counted
  in the receipt totals.
- **The hold TTL is 60 s and was genuinely waited out** (51 s sleep after the paced calls ≈ 68 s
  since hold creation). The renewed hold was then owner-approved ~4 s later, inside its fresh TTL.
- **The run sits in one UTC day** (`day:"2026-12-20"`, started 11:47 UTC); the contract's daily
  count compares `ledger.day == today` on the cluster's UTC clock.
