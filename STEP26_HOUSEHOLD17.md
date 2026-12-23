# Step 26 — household 17: Aisha's Dubai study pot — ONE agent (Kavach Guard — Aisha), the first AED policy, the first live TIGHTEST LEGAL POT (`hold_limit_cents == monthly_limit_cents`), and the first live auto-band ALLOW that clears a pending hold, on T3N testnet

Date: 2026-12-23 (UTC; run at 2026-12-23T03:13:27Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD17: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,000 credits from the tenant balance (seq 50875), granted
`pausevault::check-payment` v0.1.1 only, and made to act under an **AED 500/month Dubai study pot**
whose defining edge is the **tightest policy the validator accepts: `hold_limit_cents ==
monthly_limit_cents` (both 50,000 = AED 500.00)**. Sixteen live receipts ran against contract 1315
— fourteen delegated checks by Aisha's agent and two owner self-calls — ALLOW 3 / HOLD 3 /
BLOCK 10. This household proves four new things live:

1. **The first AED policy** — a tenth currency after GBP, INR, EUR, USD, AUD, CAD, JPY, SGD and
   CHF. The pot is AED 500/month (50,000 fils), 5 payments/day, 300 s hold TTL; a GBP request
   against the AED pot is a live `currency_mismatch` (seq 12).
2. **The first live TIGHTEST LEGAL POT SHAPE — `hold_limit_cents == monthly_limit_cents`:** the
   validator only requires `monthly_limit_cents >= hold_limit_cents`, so equality is the floor of
   the pot. One hold-band payment can therefore consume the whole monthly pot. The run proves both
   sides of that edge:
   - the validator's floor: a policy with `monthly_limit_cents` **49,999** (hold − 1) is **refused
     at `set-policy`** (`invalid policy: monthly_limit_cents must be at least hold_limit_cents and
     at most 1000000000000` — nothing stored), then 50,000 is accepted and echoed;
   - the spending edge: with **29,999** left of the pot, a **hold-band** amount of **30,000**
     (≤ the hold limit) is **BLOCK `monthly_limit_exceeded` — not a HOLD** (seq 7); the exact
     remaining **29,999** HOLDs (seq 8) and the owner's approval (seq 9) fills the pot to exactly
     AED 500.00, after which even **AED 0.01** BLOCKs `monthly_limit_exceeded` (seq 11).
3. **The first live proof that an auto-band ALLOW clears a pending hold:** `a-2` (AED 100.01, one
   fils over the auto line) opens a HOLD at seq 3; the agent's `guardian_approved: true` is refused
   (`approval_requires_owner`, seq 4). The owner then **loosens the auto line 10,000 → 15,000 with
   NO `forget`** (`set-policy`, no reset: ledger + chain continue). The **same `a-2` payment** now
   falls inside the auto band and is **ALLOW `auto_approve`** at seq 5 — the contract's
   `delete_hold` branch clears the stored hold — and a replay is BLOCK `duplicate_payment` (seq 6).
4. **The exact remaining-room boundary pair and rule-order checks:** hold-band 30,000 vs 29,999
   room (BLOCK) and the exact 29,999 (HOLD → approved → pot zero); ceiling evaluated before the
   pot (99,999 → `amount_above_hold_limit`, seq 10); plus `merchant_not_allowed`,
   `merchant_blocked`, `category_not_allowed`, `duplicate_payment`, a **300 s** hold TTL
   (`hold.expires_at − receipt.at == 300`) and the guardian's own payment refused by the exhausted
   pot (`o-1`, seq 16).

## Identities

| Thing | Value |
|---|---|
| Agent 19 (household 17) | `did:t3n:7e857ff27e8ec35a311a9a05481cab20d164fd01` — **Kavach Guard — Aisha** (keyId `988043f844544d6d`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,000** credits (seq 50875) — 14 delegated checks × 300 = 4,200 |
| Delegation | Aisha → `pausevault::check-payment` v0.1.1 only; **10 rows / 10 unique delegatees** (cap full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Aisha")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing the 10-unique-delegatee slot

The member-delegation document accepts at most **10 unique delegatees** and was full after step 25.
The script retired **ALL grant rows of household 6's second agent Kavach Guard — Dad**
(`did:t3n:3f204786…73c73b`, `T3N_AGENT7_DID`) — 1 row — to free a slot for Aisha, then pushed the
new grant. (Dad's co-agent Mum had already been retired at household 13, so this completes the
retirement of the household-6 pair; Dad's 6 receipts stay pinned.) Successful delegation document
(10 rows / 10 unique delegatees): **agents 1, 8, 11, 13–19 → `pausevault::check-payment`
v0.1.1**. **The cap is full again:** an eighteenth household needs either a second owner identity
(a verified-email T3N user DID — the wallet-only DID from step 11 cannot self-admit) or another
existing agent's grant rows retired.

## Dubai policy (`contract/examples/policy_dubai_aed.json`)

```json
{
  "currency": "AED",
  "auto_approve_cents": 10000,
  "hold_limit_cents": 50000,
  "monthly_limit_cents": 50000,
  "allowed_categories": ["groceries", "food", "transport", "books", "school"],
  "allowed_merchants": ["carrefour", "spinneys", "careem", "dubai-metro", "kinokuniya"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "vape-shop"],
  "daily_limit": 5,
  "hold_ttl_secs": 300
}
```

`contract/examples/policy_dubai_aed_loose.json` is the same document with
`auto_approve_cents: 15000` — the mid-run loosening (AED 100.00 → AED 150.00) applied with
`set-policy` and **no `forget`**.

Deliberate edges, all accepted by the unchanged 0.1.1 `validate_policy`:

- **`hold_limit_cents == monthly_limit_cents` (50,000 = AED 500.00)** — `validate_policy` only
  requires `monthly_limit_cents >= hold_limit_cents`, so equality is the smallest legal pot: one
  hold-band payment can use the entire monthly budget. The story: Aisha is a student in Dubai with
  a **single AED 500 monthly transfer**; there is no second tranche, so the hold ceiling and the
  pot are the same number.
- **`hold_ttl_secs: 300`** — a five-minute hold TTL, between the 60 s minimum proved at household 14
  and the 86,400 s default proved at household 13.
- **`auto_approve_cents: 10,000` → `15,000`** — the auto line is loosened mid-run (no reset) so the
  already-pending `a-2` payment moves from the hold band into the auto band.

## Run (`step26_household17.ts`, `proof/step26_household17_run.log`)

The script is idempotent: it reuses `T3N_AGENT19_DID`, records funding in `.step26_state.json`,
retires Dad's grant row to free a slot, resets the vault (`forget` deleted 7), refuses the
`monthly 49999` policy, installs the AED policy, then the 16-receipt scenario paced 4 s apart. It
passed **first time** (`HOUSEHOLD17: ALL OK`).

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Aisha | `a-1` carrefour groceries **10,000** (**== AED 100.00 auto**) | **ALLOW** | `auto_approve` — the boundary amount is in the auto band |
| 2 | Aisha | `a-1` replay after approval | **BLOCK** | `duplicate_payment` |
| 3 | Aisha | `a-2` spinneys food **10,001** (**1 fils over auto**) | **HOLD** | `guardian_approval_required` — hold expires **300 s** after the receipt |
| 4 | Aisha | `a-2` replay + `guardian_approved:true` (agent) | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |
| — | **owner** | *`set-policy` loosening: auto 10,000 → 15,000, **no forget*** | — | `{policy_set:true}` — ledger + chain continue |
| 5 | Aisha | `a-2` **again** (same id, same details, now ≤ auto 15,000) | **ALLOW** | `auto_approve` — **first live auto-band ALLOW that clears a pending hold** (`delete_hold`) |
| 6 | Aisha | `a-2` replay after the auto-band ALLOW | **BLOCK** | `duplicate_payment` |
| — | — | *owner `status` mid-run* | — | `spent_cents:20001, txn_count:2, day_txn_count:2, monthly_remaining_cents:29999, chain.seq:6, auto_approve_cents:15000` |
| 7 | Aisha | `a-3` careem transport **30,000** (hold-band amount, **1 fils over the 29,999 remaining**) | **BLOCK** | `monthly_limit_exceeded` — **not a HOLD**: the pot cannot fit it |
| 8 | Aisha | `a-3` careem transport **29,999** (**== the remaining room**) | **HOLD** | `guardian_approval_required` |
| 9 | **owner** | `a-3` approve (same details, `guardian_approved:true`) | **ALLOW** | `guardian_approved` — **spent == AED 500.00 == hold_limit == monthly_limit; pot zero** (txn 3) |
| 10 | Aisha | `a-4` spinneys food **99,999** (above the ceiling, pot empty) | **BLOCK** | `amount_above_hold_limit` — ceiling evaluated before the pot |
| 11 | Aisha | `a-5` dubai-metro transport **1** (AED 0.01, pot empty) | **BLOCK** | `monthly_limit_exceeded` |
| 12 | Aisha | `a-6` carrefour groceries 10,000 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the AED pot) |
| 13 | Aisha | `a-7` talabat food 2,000 (not on the allowlist) | **BLOCK** | `merchant_not_allowed` |
| 14 | Aisha | `a-8` casino food 500 | **BLOCK** | `merchant_blocked` |
| 15 | Aisha | `a-9` carrefour **fuel** 500 | **BLOCK** | `category_not_allowed` |
| 16 | **owner** | `o-1` carrefour groceries 100 (guardian's own payment, pot empty) | **BLOCK** | `monthly_limit_exceeded` — the guardian obeys the same exhausted pot |

- Before the receipts: `forget` deleted **7** rows → **invalid `set-policy`** with
  `monthly_limit_cents` 49,999 refused: `RPC Error: contract error: invalid policy:
  monthly_limit_cents must be at least hold_limit_cents and at most 1000000000000` →
  `set-policy` `{policy_set:true}` (AED, `auto_approve_cents` 10000, `hold_limit_cents` 50000,
  `monthly_limit_cents` 50000, `daily_limit` 5, `hold_ttl_secs` 300).
- After seq 16, owner `status`: `has_policy:true, spent_cents:50000, txn_count:3,
  day_txn_count:3, day:"2026-12-23", month:"2026-12", monthly_remaining_cents:0`,
  `policy:{currency:"AED", auto_approve_cents:15000, hold_limit_cents:50000,
  monthly_limit_cents:50000, daily_limit:5, hold_ttl_secs:300, allowed_categories:[…],
  allowed_merchants:[…], blocked_merchants:[…]}` and `chain:{seq:16,
  head:a18c006bb78845b3052be9788851f2a8e7e0a768d5a8512a01217e8bc4dbf735}`.
- `verifyChain(receipts)` (TS): **16 receipts verified**, head `a18c006bb78845b3…` — equals
  `status.chain.head`; verdict tally **ALLOW 3 / HOLD 3 / BLOCK 10**.
- Per caller: **Aisha 14 receipts** (seq 1–8, 10–15 → ALLOW×2, HOLD×3, BLOCK×9), **owner 2**
  (seq 9 ALLOW `guardian_approved`, seq 16 BLOCK `monthly_limit_exceeded`).
- Spend: **4,200 credits** for the recorded delegated run (14 delegated receipts × 300). The tenant
  balance path: `9,854,258.29` (step 26 start) → funding `-5,000` → `9,849,258.29` → end
  `9,847,125.26` — i.e. **7,133.03 credits** total, of which 5,000 is the agent funding and
  ≈ 2,133.03 is owner/admin calls (createAgent, delegation update, forget, refused + valid
  set-policy, the loosening set-policy, 2 × status, 2 owner `check-payment` calls). Like
  households 2–16 they are not added to the recorded owner figure.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all seventeen live contract logs (household 17 via
`parseHousehold17Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **20** (the tenant owner + 19 org-owned agent DIDs: agent 1, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya, Kiran, Yuki, Wei, Marco, Aisha — plus the historically counted Amma, Rohan, Priya and Grandad, whose receipts stay pinned though their grants were retired) — 21 provisioned incl. the org |
| Payment checks | **286** = 17 h1 + 5 h2 + 9 h3 + 11 h4 + 12 h5 + 15 h6 + 18 h7 + 17 h8 + 18 h9 + 20 h10 + 19 h11 + 22 h12 + 22 h13 + 27 h14 + 23 h15 + 15 h16 + **16 h17** |
| — delegated agent checks | **228** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 + 14 + 15 + 16 + 14 + 14 + 19 + 15 + 14 + **14 (Aisha)** |
| — owner receipts | **58** = 4 + 1 + 2 + 4 + 4 + 5 + 3 + 8 + 8 + 8 + 8 + 1 + **2 (household 17)** |
| Verdicts | **ALLOW 85 · HOLD 71 · BLOCK 130** |
| Credits consumed | **71,352.01** = 68,400 delegated (228 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-17 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 17" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 **unique** delegatees; the
  cap is full again after this step (household 6's Dad rows were retired to onboard Aisha). A
  further household needs a second owner identity or another existing agent's grant rows retired.
- **Dad's grant is retired, his receipts are not.** Household 6's second agent 6 receipts stay in
  the proof pack and in the traction totals; the agent itself can no longer call `check-payment`.
- **"Tightest pot shape" is a policy setting, not a new contract version.** `hold_limit_cents ==
  monthly_limit_cents` is existing `validate_policy`/`evaluate` behaviour; the contract is still
  `pausevault` v0.1.1 (sha256 `bc45907e…`), unchanged since step 7.
- **The auto-band ALLOW's hold deletion is internal.** The observable fact is the ALLOW itself
  (verdict `ALLOW`, reason `auto_approve`) for a payment whose hold was pending one receipt
  earlier; the cleared hold is the `delete_hold` code path and cannot be read back through the API
  (the executed marker blocks any replay first).
- **The daily cap was not exercised in this run.** `daily_limit: 5` is present, but the run makes 3
  charges (plus blocks) and ends on the monthly pot; `daily_limit_reached` was proved in households
  6–13. The tightest-pot and pending-hold edges are this household's focus.
- **The run sits in one UTC day** (`day:"2026-12-23"`, run at 03:13 UTC); the contract's daily
  count compares `ledger.day == today` on the cluster's UTC clock.

## Files

| File | What |
|---|---|
| `step26_household17.ts` | The idempotent live-run script (creates/reuses agent 19, funds, frees a delegatee slot, refused + valid set-policy, mid-run auto loosening, 16 checks, status, chain verify, writes the proofs) |
| `contract/examples/policy_dubai_aed.json` | The AED 500/month Dubai policy (`hold_limit_cents == monthly_limit_cents`, auto 10,000, `hold_ttl_secs` 300) |
| `contract/examples/policy_dubai_aed_loose.json` | The same policy after the mid-run auto loosening (`auto_approve_cents` 15,000) |
| `proof/step26_household17_run.log` | The recorded 75-line run transcript (`HOUSEHOLD17: ALL OK`) |
| `proof/step26_household17_state.json` | Machine-readable state (agent DID, funding seq, refused policy, 16 receipts, status, chain verify) |
| `proof/traction.json` | Regenerated: **20 active DIDs, 286 checks, 85/71/130 verdicts, 71,352.01 credits** |
