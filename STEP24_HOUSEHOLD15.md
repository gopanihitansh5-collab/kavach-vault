# Step 24 — household 15: Wei's Singapore allowance — ONE agent (Kavach Guard — Wei), the first SGD policy, the first live APPROVAL-ONLY policy (`auto_approve_cents: 0`), and the first live proof the guardian's own payment is held too, on T3N testnet

Date: 2026-12-22 (UTC; clean run at 2026-12-22T17:51:06Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD15: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 6,000 credits from the tenant balance (seq 49514), topped up 6,000 (seq
49603) for the clean re-run, granted `pausevault::check-payment` v0.1.1 only, and made to act
under an **S$300/month Singapore allowance in SGD** whose defining edge is
**`auto_approve_cents: 0`** — the auto-approval band is **empty**. Twenty-three live receipts ran
against contract 1315 — fifteen delegated checks by Wei's agent and eight owner self-calls; **no
agent receipt is an ALLOW**. This household proves four new things live:

1. **The first SGD policy** — an eighth currency after GBP, INR, EUR, USD, AUD, CAD and JPY. The
   pot is S$300/month (30,000 cents), hold ≤ S$200, 8 payments/day, 60 s hold TTL; a GBP request
   against the SGD pot is a live `currency_mismatch` (seq 12).
2. **The first live APPROVAL-ONLY policy — `auto_approve_cents: 0`:** `evaluate()` allows a payment
   in the auto band only when `amount_cents <= auto_approve_cents`, and every valid payment is
   ≥ 1 cent, so **no payment can ever auto-approve**. A S$1.00 charge (`w-1`, seq 1) opens a HOLD
   instead of ALLOWing; the smallest valid payment S$0.01 (`w-2`, seq 5) is held too. Wei's 15
   receipts are **HOLD ×7 + BLOCK ×8 and 0 ALLOW** — every ALLOW in the run is an explicit owner
   approval. The policy JSON returned by `status` preserves `auto_approve_cents: 0`.
3. **The first live proof the guardian's own payment is held when the auto band is empty:** the
   owner's own S$10.00 payment `o-1` sent **without** `guardian_approved` returns **HOLD**
   `guardian_approval_required` (seq 18) instead of executing; only a second, explicit owner call
   with `guardian_approved: true` approves it (seq 19). (In earlier households the guardian's own
   auto-band payments executed in one call.)
4. **The exact S$300.00 monthly-cap boundary pair:** after 26,101 spent (w-1 100 + w-2 1 + w-3
   20,000 + hold-1 5,000 + o-1 1,000), `status` reports `monthly_remaining_cents: 3899`: the next
   check +1 cent over the remaining (`w-9` 3,900, seq 20) → **BLOCK `monthly_limit_exceeded`**; the
   exact remaining (`w-10` 3,899, seq 21) → HOLD and owner-approved → **spent == S$300.00 exactly**
   (seq 22); the next check of **1 cent** (`w-11`, seq 23) → **BLOCK `monthly_limit_exceeded`**.

## Identities

| Thing | Value |
|---|---|
| Agent 17 (household 15) | `did:t3n:7421e456dfd96604080a063f01ba0aa1d2932a97` — **Kavach Guard — Wei** (keyId `022da227cc8da3e4`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **6,000** credits (seq 49514) + **6,000** top-up (seq 49603) — 15 delegated checks × 300 = 4,500 per run; the top-up funds the clean second run |
| Delegation | Wei → `pausevault::check-payment` v0.1.1 only; **10 rows / 10 unique delegatees** (cap full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Wei")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing the 10-unique-delegatee slot

The member-delegation document accepts at most **10 unique delegatees** and was full after step 23.
The script retired **ALL grant rows of household 8's agent Kavach Guard — Builder**
(`did:t3n:8ab52074…0952`, `T3N_AGENT10_DID`) — 1 row — to free a slot for Wei, then pushed the new
grant. Successful delegation document (10 rows / 10 unique delegatees):
**agents 1, 7, 8, 11–17 → `pausevault::check-payment` v0.1.1**. The tenant's onboarding-era
`voicepay` self-grant row was already absent from the document when step 24 read it (the read at
the start of this step returned 10 rows, all `pausevault`), so the document now holds exactly 10
rows / 10 delegatees. Builder's 17 receipts stay pinned (`proof/step17_household8_run.log`) and
every reason code it proved is re-proved by later households. **The cap is full again:** a
sixteenth household needs either a second owner identity (a verified-email T3N user DID — the
wallet-only DID from step 11 cannot self-admit) or another existing agent's grant rows retired.

## Singapore approval-only policy (`contract/examples/policy_singapore_sgd.json`)

```json
{
  "currency": "SGD",
  "auto_approve_cents": 0,
  "hold_limit_cents": 20000,
  "monthly_limit_cents": 30000,
  "allowed_categories": ["groceries", "food", "transport", "utilities", "school"],
  "allowed_merchants": ["fairprice", "sheng-siong", "grab", "kopitiam", "simplygo"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "bet365"],
  "daily_limit": 8,
  "hold_ttl_secs": 60
}
```

The deliberate edge is **`auto_approve_cents: 0`**: `validate_policy` accepts it (it only requires
`auto_approve_cents <= hold_limit_cents`), and `evaluate()` then never reaches the auto-approve
branch because every valid payment is ≥ 1 cent. The story: Wei is a student in Singapore with an
**S$300 monthly allowance**; **every** purchase up to S$200 must be confirmed by the guardian inside
60 s — nothing auto-approves, so an agent that goes rogue can spend nothing without a human tap.
`casino`, `crypto-exchange`, `gift-cards` and `bet365` are blocked outright; the S$200 single-payment
ceiling is the top of the hold band; 8 payments/day and S$300/month are the count caps.

Compared to `policy_tokyo_jpy.json` (JPY, auto ≤ ¥1,000, hold ≤ ¥10,000, ¥30,000/month, **no**
`daily_limit`, 60 s TTL), this is the **approval-only** variant: same 60 s TTL, but the auto band is
gone and the daily cap is back at 8.

## Run (`step24_household15.ts`, `proof/step24_household15_run.log`)

The script is idempotent: it reuses `T3N_AGENT17_DID`, records funding in `.step24_state.json`,
retires Builder's grant row to free a slot, resets the vault (`forget` deleted 9), installs the SGD
policy, then the 23 receipt scenario paced 4 s apart.

**Two attempts, both real.** The first attempt (17:45 UTC) ran all 23 receipts correctly but was
aborted by a **script-side assertion** that was off by S$10: it expected `spent_cents` 25,101 after
five approvals where the true sum is 26,101 (100 + 1 + 20,000 + 5,000 + 1,000). The contract was
right (`status` returned 26,101 / remaining 3,899, exactly as it should). The assertion was fixed,
the agent was topped up 6,000 (it had spent 4,500 on the aborted run), and the whole scenario was
re-run; **the log and state pinned here are the clean second run**. The aborted run's 23 receipts
were erased by the second run's `forget`.

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Wei | `w-1` fairprice groceries **100** (S$1.00 — **approval-only: auto line is 0**) | **HOLD** | `guardian_approval_required` — first live proof the auto band can be empty |
| 2 | Wei | `w-1` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 3 | owner | approve `w-1` fairprice groceries 100 | **ALLOW** | `guardian_approved` (ledger +100; txn 1) |
| 4 | Wei | `w-1` replay after approval | **BLOCK** | `duplicate_payment` |
| 5 | Wei | `w-2` kopitiam food **1** (S$0.01 — the smallest valid payment) | **HOLD** | `guardian_approval_required` — even 1 cent is held |
| 6 | owner | approve `w-2` kopitiam food 1 | **ALLOW** | `guardian_approved` (ledger +1 → spent 101; txn 2) |
| 7 | Wei | `w-3` grab transport **20,000** (**== the S$200 hold line**) | **HOLD** | `guardian_approval_required` — boundary inclusive |
| 8 | owner | approve `w-3` amount 19,999 (different amount) | **BLOCK** | `hold_mismatch` (the hold survives) |
| 9 | owner | approve `w-3` grab transport 20,000 | **ALLOW** | `guardian_approved` (ledger +20,000 → spent 20,101; txn 3) |
| 10 | Wei | `w-4` casino groceries 500 | **BLOCK** | `merchant_blocked` |
| 11 | Wei | `w-5` fairprice **crypto** 500 | **BLOCK** | `category_not_allowed` |
| 12 | Wei | `w-6` grab transport 500 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the SGD pot) |
| 13 | Wei | `w-7` giant groceries 500 (not on the allowlist) | **BLOCK** | `merchant_not_allowed` |
| 14 | Wei | `w-8` fairprice groceries **20,001** (**hold line + 1 cent**) | **BLOCK** | `amount_above_hold_limit` — boundary exclusive |
| 15 | Wei | *(no `payment_id`)* sheng-siong groceries 5,000 | **HOLD** | `guardian_approval_required` — **mints `hold-1`** |
| 16 | Wei | `hold-1` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |
| 17 | owner | approve `hold-1` sheng-siong groceries 5,000 | **ALLOW** | `guardian_approved` (ledger +5,000 → spent 25,101; txn 4) |
| 18 | **owner** | `o-1` fairprice groceries **1,000** (guardian's own payment, **no** `guardian_approved`) | **HOLD** | `guardian_approval_required` — **first live proof the guardian's own payment is held when the auto band is empty** |
| 19 | **owner** | `o-1` fairprice groceries 1,000 + `guardian_approved:true` | **ALLOW** | `guardian_approved` (ledger +1,000 → spent 26,101; txn 5) |
| — | — | *owner `status` mid-run* | — | `spent_cents:26101, txn_count:5, day_txn_count:5, monthly_remaining_cents:3899, chain.seq:19` |
| 20 | Wei | `w-9` fairprice groceries **3,900** (remaining 3,899 **+ 1 cent**) | **BLOCK** | `monthly_limit_exceeded` |
| 21 | Wei | `w-10` grab transport **3,899** (**== the remaining S$38.99**) | **HOLD** | `guardian_approval_required` |
| 22 | owner | approve `w-10` grab transport 3,899 | **ALLOW** | `guardian_approved` — **spent == S$300.00 exactly; monthly remaining 0** (txn 6) |
| 23 | Wei | `w-11` fairprice groceries **1** (cap + S$0.01) | **BLOCK** | `monthly_limit_exceeded` |

- Reset `forget` deleted **9** rows (household 14's policy, chain, ledger, holds and executed
  markers) → `set-policy` `{policy_set:true}` (SGD, `auto_approve_cents:0`, `daily_limit:8`,
  `hold_ttl_secs:60`) → 23 receipts.
- After seq 23, owner `status`: `has_policy:true, spent_cents:30000, txn_count:6, day_txn_count:6,
  day:"2026-12-22", month:"2026-12", monthly_remaining_cents:0`,
  `policy:{currency:"SGD", auto_approve_cents:0, hold_limit_cents:20000,
  monthly_limit_cents:30000, daily_limit:8, hold_ttl_secs:60, allowed_categories:[…],
  allowed_merchants:[…], blocked_merchants:[…]}` and `chain:{seq:23,
  head:73b6808e9a2c88df4397e17a26f1359f905c349008308f0d5ccf8700170d01dd}`.
- `verifyChain(receipts)` (TS): **23 receipts verified**, head `73b6808e9a2c88df…` — equals
  `status.chain.head`; verdict tally **ALLOW 6 / HOLD 8 / BLOCK 9**; **agent ALLOW receipts: 0**.
- Per caller: **Wei 15 receipts** (seq 1, 2, 4, 5, 7, 10, 11, 12, 13, 14, 15, 16, 20, 21, 23 →
  HOLD×7, BLOCK×8, **ALLOW×0**), **owner 8** (seq 3, 6, 8, 9, 17, 18, 19, 22 → ALLOW×6, HOLD×1,
  BLOCK×1 — every ALLOW in the run).
- Spend: **4,500 credits** for the recorded delegated run (15 delegated receipts × 300); 4,500 more
  were spent on the aborted first attempt. The tenant balance path: `9,881,620.14` (step 24 start)
  → funding `-6,000` → `9,875,620.14` → run 1 end `9,870,795.54` → top-up `-6,000` →
  `9,864,795.54` → end `9,861,011.99` — i.e. **20,608.15 credits** across the two attempts, of
  which 12,000 is funding/top-up and ≈ 8,608.15 is owner/admin calls (createAgent, grant update,
  2× forget, 2× set-policy, 2× status, 16 owner `check-payment` calls over the two runs). Like
  households 2–14 they are not added to the recorded owner figure.
- Delegation after the grants (10 rows, 10 unique delegatees): agents 1, 7, 8, 11–17 → `pausevault::check-payment`
  v0.1.1; household 8's **Builder** row retired to free the slot (its 17 receipts stay pinned).

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all fifteen live contract logs (household 15 via
`parseHousehold15Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **18** (the tenant owner + 17 org-owned agent DIDs: agent 1, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya, Kiran, Yuki, Wei — plus the historically counted Amma, Rohan, Priya and Grandad, whose receipts stay pinned though their grants were retired) — 19 provisioned incl. the org |
| Payment checks | **255** = 17 h1 + 5 h2 + 9 h3 + 11 h4 + 12 h5 + 15 h6 + 18 h7 + 17 h8 + 18 h9 + 20 h10 + 19 h11 + 22 h12 + 22 h13 + 27 h14 + **23 h15** |
| — delegated agent checks | **200** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 + 14 + 15 + 16 + 14 + 14 + 19 + **15 (Wei)** |
| — owner approvals | **55** = 4 + 1 + 2 + 4 + 4 + 5 + 3 + 8 + 8 + 8 + **8 (household 15)** |
| Verdicts | **ALLOW 78 · HOLD 68 · BLOCK 109** |
| Credits consumed | **62,952.01** = 60,000 delegated (200 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-15 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 15" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 **unique** delegatees; the
  cap is full again after this step (household 8's Builder rows were retired to onboard Wei). A
  further household needs a second owner identity or another existing agent's grant rows retired.
- **Builder's grant is retired, its receipts are not.** Household 8's 17 Builder receipts stay in
  the proof pack and in the traction totals; the agent itself can no longer call `check-payment`.
- **"Approval-only" is a policy setting, not a new contract version.** `auto_approve_cents: 0` is
  existing `validate_policy`/`evaluate` behaviour (a 0 auto band); the contract is still
  `pausevault` v0.1.1 (sha256 `bc45907e…`), unchanged since step 7.
- **The daily cap was not exercised in this run.** `daily_limit: 8` is present, but the run makes 6
  charges and ends on the monthly cap; `daily_limit_reached` was proved in households 6–13. The
  approval-only and monthly-boundary proofs are this household's focus.
- **The run sits in one UTC day** (`day:"2026-12-22"`, run at 17:51 UTC); the contract's daily count
  compares `ledger.day == today` on the cluster's UTC clock.
- **The first attempt is described, not pinned as a log.** Its only failure was the script-side
  expectation (25,101 vs 26,101); the contract responses in it were correct. The pinned log is the
  clean second run; `proof/step24_household15_state.json` records both funding seqs.

## Files

| File | What |
|---|---|
| `step24_household15.ts` | The idempotent live-run script (creates/reuses agent 17, funds + tops up, frees a delegatee slot, swaps the policy, 23 checks, status, chain verify, writes the proofs) |
| `contract/examples/policy_singapore_sgd.json` | The S$300/month SGD approval-only policy (`auto_approve_cents: 0`) |
| `proof/step24_household15_run.log` | The recorded 78-line run transcript (`HOUSEHOLD15: ALL OK`) |
| `proof/step24_household15_state.json` | Machine-readable state (agent DID, funding seqs, 23 receipts, status, chain verify) |
| `proof/traction.json` | Regenerated: **18 active DIDs, 255 checks, 78/68/109 verdicts, 62,952.01 credits** |
