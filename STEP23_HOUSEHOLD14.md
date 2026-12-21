# Step 23 — household 14: Yuki's Tokyo allowance — ONE agent (Kavach Guard — Yuki), the first JPY policy, the first live policy with NO `daily_limit`, the first live invalid-policy rejections at `set-policy`, and the first 60 s MINIMUM hold TTL boundary on T3N testnet

Date: 2026-12-21 (UTC; run at 2026-12-21T02:24:44Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD14: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 7,000 credits from the tenant balance (seq 42190), granted
`pausevault::check-payment` v0.1.1 only, and made to act under a **¥30,000/month Tokyo allowance in
JPY** (`contract/examples/policy_tokyo_jpy.json`, which **omits `daily_limit`** and sets
`hold_ttl_secs` to the 60 s minimum). Twenty-seven live receipts ran against contract 1315 —
nineteen delegated checks by Yuki's agent and eight owner self-calls. This household proves five new
things live:

1. **The first JPY policy** — a seventh currency after GBP, INR, EUR, USD, AUD and CAD. JPY has no
   minor unit, so the contract's integer amount field holds **whole yen** (auto ≤ ¥1,000, hold
   ≤ ¥10,000, ¥30,000/month); a GBP request against the JPY pot is a live `currency_mismatch`.
2. **The first live policy with NO `daily_limit` key, and the first live proof the optional daily
   cap is really absent:** eight charges land on the same UTC day and **all eight ALLOW** — the 4th
   through 8th (seq 15–19) pass where every earlier policy (daily limits 3–10) would have refused
   `daily_limit_reached`. The final `status.policy` JSON carries `hold_ttl_secs:60` and **no
   `daily_limit` key at all** (the field is `Option<u32>`).
3. **The first live rejection of invalid policies at `set-policy`:** six malformed policies are
   refused by the enclave with its field-naming validation messages —
   `auto_approve_cents must not exceed hold_limit_cents`,
   `hold_ttl_secs must be between 60 and 604800` (30 s),
   `not a policy document` (an unknown `daily_limits` key — `deny_unknown_fields`),
   `daily_limit must be between 1 and 1000` (0),
   `allowed_categories must not repeat a category`, and
   `each merchant must be a lowercase slug such as tesco` (upper-case `Seven-Eleven`).
   Right after them, an agent check returns **BLOCK `no_policy` with `receipt:null`** — nothing
   was stored by any of the refused calls (the vault stayed empty).
4. **The first live proof of the 60 s MINIMUM `hold_ttl_secs` boundary:** the policy sets
   `hold_ttl_secs: 60` (the smallest value `validate_policy` accepts). The seq-2 hold returns
   `hold.expires_at − receipt.at = 60 s`; after waiting out the TTL, the owner's approval is
   refused **`hold_expired`** and the renewed hold also carries exactly **60 s**, then approves.
5. **The exact ¥30,000 monthly-cap boundary pair:** after 24,501 spent, the next check +1 yen over
   the remaining 5,499 (`y-14` 5,500) → **BLOCK `monthly_limit_exceeded`**; the exact remaining
   amount (`y-15` 5,499) → HOLD and owner-approved → **spent == ¥30,000 exactly**; the next check
   of **1 yen** (`y-16`) → **BLOCK `monthly_limit_exceeded`** (seq 26). The owner's own 10,001-yen
   payment is refused `amount_above_hold_limit` (seq 27 — the single-payment ceiling is checked
   before the monthly cap and binds the guardian too).

## Identities

| Thing | Value |
|---|---|
| Agent 16 (household 14) | `did:t3n:a1928a7ca392c1aff5f887048ff1acef15db4180` — **Kavach Guard — Yuki** (keyId `e7c0ed074e343a82`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **7,000** credits (seq 42190) from the tenant balance (19 delegated checks × 300 = 5,700; 1,300 buffer covers the no-policy probe and the two refused 400s) |
| Delegation | Yuki → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 unique delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Yuki")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing the 10-unique-delegatee slot

The member-delegation document accepts at most **10 unique delegatees** and was full after step 22
(agents 1, 7–15). The script retired **ALL grant rows of household 7's co-agent Kavach Guard —
Carer** (`did:t3n:c273dd4c…efe403`, `T3N_AGENT9_DID`) — 1 row — to free a slot for Yuki, then
pushed the new grant. Successful delegation document (11 rows / 10 unique delegatees):

- agents 1, 7, 8, 10–14 + Yuki → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

Carer's 7 receipts stay pinned (`proof/step16_household7_run.log`), her co-agent **Nani** keeps
household 7's shared care-pot receipts counted, and every reason code she proved is re-proved by
later households. **The cap is full again:** a fifteenth household needs either a second owner
identity (a verified-email T3N user DID — the wallet-only DID from step 11 cannot self-admit) or
another existing agent's grant rows retired.

## Tokyo allowance policy (`contract/examples/policy_tokyo_jpy.json`)

```json
{
  "currency": "JPY",
  "auto_approve_cents": 1000,
  "hold_limit_cents": 10000,
  "monthly_limit_cents": 30000,
  "allowed_categories": ["groceries", "transport", "books", "electronics", "food"],
  "allowed_merchants": ["seven-eleven", "lawson", "family-mart", "jr-east", "kinokuniya"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "pachinko"],
  "hold_ttl_secs": 60
}
```

Note the two deliberate edges: there is **no `daily_limit` key** (the contract models it as
`Option<u32>`; absent means no daily count cap), and `hold_ttl_secs` is **60** — the
`MIN_HOLD_TTL_SECS` validation boundary. JPY has no minor unit, so amounts are whole yen in the
contract's integer field (the JSON keys keep the contract's `_cents` names). The story: Yuki is a
student in Tokyo with a **¥30,000 monthly allowance** (about £150). Convenience-store, transport,
book and food purchases up to ¥1,000 auto-approve; ¥1,000–¥10,000 needs Yuki's guardian to approve
inside 60 s; ¥10,000 is the single-payment ceiling; **¥30,000 is the monthly cap and there is no
daily cap** (the monthly pot is the only count limit); `casino`, `crypto-exchange`, `gift-cards`
and `pachinko` are blocked outright.

Compared to `policy_workshop_cad.json` (CAD, auto ≤ C$30, hold ≤ C$150, C$400/month, 5/day, default
86,400 s TTL) and the earlier GBP/INR/EUR/USD/AUD policies, this is the **JPY allowance without a
daily cap and with the minimum 60 s hold TTL**.

## Invalid policies refused at `set-policy` (before the valid policy)

After `forget` (deleted 9 rows), six malformed policies were sent by the owner; every one was
refused with the contract's own field-naming message (`proof/step23_household14_run.log`):

| # | Malformed policy | Enclave error message |
|---|---|---|
| 1 | `auto_approve_cents: 20000` (> hold limit 10,000) | `invalid policy: auto_approve_cents must not exceed hold_limit_cents` |
| 2 | `hold_ttl_secs: 30` (below the 60 s minimum) | `invalid policy: hold_ttl_secs must be between 60 and 604800` |
| 3 | extra key `daily_limits: 5` | `invalid policy: not a policy document (line 1, column 362)` (`deny_unknown_fields`) |
| 4 | `daily_limit: 0` (below the 1..1000 range) | `invalid policy: daily_limit must be between 1 and 1000` |
| 5 | `allowed_categories: ["groceries","groceries"]` | `invalid policy: allowed_categories must not repeat a category` |
| 6 | `allowed_merchants: ["Seven-Eleven", …]` | `invalid policy: each merchant must be a lowercase slug such as tesco` |

Then agent check `pre-1` → **BLOCK `no_policy`**, `receipt:null` — the vault was still empty, so
the refused `set-policy` calls stored nothing. (No receipt is minted on the `no_policy` path.) After
the valid `set-policy` (`policy_set:true`), two invalid payment requests were also refused with
HTTP 400: `amount_cents: 0` and an upper-case merchant `Seven-Eleven` — no receipts, no ledger
movement (mid-run status matches the expected totals exactly).

## Run (`step23_household14.ts`, `proof/step23_household14_run.log`)

The script is idempotent: it reuses `T3N_AGENT16_DID`, records funding in `.step23_state.json`,
retires Carer's grant row to free a slot, resets the vault (`forget` deleted 9), runs the six
invalid-policy refusals + the `no_policy` probe, installs the JPY policy, runs the two HTTP 400
payment refusals, then the 27 receipt scenario paced 4 s apart (with a 63 s wait for the 60 s TTL).

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Yuki | `y-1` seven-eleven groceries 1,000 (**== auto line ¥1,000**) | **ALLOW** | `auto_approve` — boundary inclusive |
| 2 | Yuki | `y-2` lawson groceries 1,001 (**auto + 1 yen**) | **HOLD** | `guardian_approval_required` — **`hold.expires_at − receipt.at = 60 s` (MIN hold TTL boundary, first live proof)** |
| 3 | Yuki | `y-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| — | — | *wait 63 s — the 60 s hold TTL expires* | — | — |
| 4 | owner | approve `y-2` lawson groceries 1,001 | **HOLD** | `guardian_approval_required`, `hold_expired` — **renewed hold also `expires_at − receipt.at = 60 s`** |
| 5 | owner | approve `y-2` lawson groceries 1,001 (inside the fresh 60 s window) | **ALLOW** | `guardian_approved` (ledger +1,001 → spent 2,001; txn 2) |
| 6 | Yuki | `y-2` replay after approval | **BLOCK** | `duplicate_payment` |
| 7 | Yuki | `y-3` casino groceries 500 | **BLOCK** | `merchant_blocked` |
| 8 | Yuki | `y-4` seven-eleven crypto 500 | **BLOCK** | `category_not_allowed` |
| 9 | Yuki | `y-5` lawson groceries 500 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the JPY pot) |
| 10 | Yuki | `y-6` famima groceries 500 (not on the allowlist) | **BLOCK** | `merchant_not_allowed` |
| 11 | Yuki | `y-7` seven-eleven electronics 10,001 (**== hold line + 1 yen**) | **BLOCK** | `amount_above_hold_limit` — boundary exclusive |
| 12 | Yuki | `y-8` kinokuniya books 10,000 (**== hold line ¥10,000**) | **HOLD** | `guardian_approval_required` — boundary inclusive |
| 13 | owner | approve `y-8` amount 9,999 (different amount) | **BLOCK** | `hold_mismatch` |
| 14 | owner | approve `y-8` kinokuniya books 10,000 | **ALLOW** | `guardian_approved` (ledger +10,000 → spent 12,001; txn 3) |
| 15 | Yuki | `y-9` jr-east transport 800 | **ALLOW** | `auto_approve` — **4th charge of the day** |
| 16 | Yuki | `y-10` seven-eleven food 900 | **ALLOW** | `auto_approve` — **5th charge of the day** |
| 17 | Yuki | `y-11` lawson food 700 | **ALLOW** | `auto_approve` — **6th charge: NO daily cap (no `daily_limit` key)** |
| 18 | Yuki | `y-12` jr-east transport 600 | **ALLOW** | `auto_approve` — **7th charge: NO daily cap** |
| 19 | **owner** | `o-1` family-mart groceries 500 (guardian's own payment) | **ALLOW** | `auto_approve` — **8th same-day charge, still no daily cap** |
| 20 | Yuki | *(no `payment_id`)* lawson books 9,000 | **HOLD** | `guardian_approval_required` — **mints `hold-1`** |
| 21 | Yuki | `hold-1` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |
| 22 | owner | approve `hold-1` lawson books 9,000 | **ALLOW** | `guardian_approved` (ledger +9,000 → spent 24,501; txn 9) |
| — | — | *owner `status` mid-run* | — | `spent_cents:24501, txn_count:9, day_txn_count:9, monthly_remaining_cents:5499, chain.seq:22` |
| 23 | Yuki | `y-14` jr-east transport 5,500 (remaining 5,499 **+ 1 yen**) | **BLOCK** | `monthly_limit_exceeded` |
| 24 | Yuki | `y-15` lawson groceries 5,499 (**== the remaining ¥5,499**) | **HOLD** | `guardian_approval_required` |
| 25 | owner | approve `y-15` lawson groceries 5,499 | **ALLOW** | `guardian_approved` — **spent == ¥30,000 exactly; monthly remaining 0** (txn 10) |
| 26 | Yuki | `y-16` seven-eleven groceries **1 yen** | **BLOCK** | `monthly_limit_exceeded` — **cap + 1 yen boundary** |
| 27 | **owner** | `o-2` seven-eleven electronics 10,001 | **BLOCK** | `amount_above_hold_limit` — the single-payment ceiling is checked before the monthly cap and binds the guardian too |

- Reset `forget` deleted **9** rows (household 13's policy, chain, ledger, holds and executed
  markers) → six invalid `set-policy` refusals → agent `pre-1` BLOCK `no_policy` (`receipt:null`) →
  `set-policy` `{policy_set:true}` (JPY, no `daily_limit`, `hold_ttl_secs:60`) → two HTTP 400
  invalid-payment refusals (`amount_cents:0`, upper-case merchant) → 27 receipts.
- After seq 27, owner `status`: `has_policy:true, spent_cents:30000, txn_count:10,
  day_txn_count:10, day:"2026-12-21", month:"2026-12", monthly_remaining_cents:0`,
  `policy:{currency:"JPY", auto_approve_cents:1000, hold_limit_cents:10000,
  monthly_limit_cents:30000, hold_ttl_secs:60, allowed_categories:[…], allowed_merchants:[…],
  blocked_merchants:[…]}` — **no `daily_limit` key** — and `chain:{seq:27,
  head:04dcfab138d198470fd1a4352fd4d3048ccb41dfc438b4cc359385b256fa6ee5}`.
- `verifyChain(receipts)` (TS): **27 receipts verified**, head `04dcfab138d19847…` — equals
  `status.chain.head`; verdict tally **ALLOW 10 / HOLD 7 / BLOCK 10**.
- Per caller: **Yuki 19 receipts** (seq 1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 20, 21, 23,
  24, 26 → ALLOW×5, HOLD×6, BLOCK×8), **owner 8** (seq 4, 5, 13, 14, 19, 22, 25, 27 → ALLOW×5,
  HOLD×1, BLOCK×2).
- Spend: **5,700 credits** for the recorded delegated run (19 delegated receipts × 300). The
  tenant balance path: `9,894,508.26` (step 23 start) → funding `-7,000` → `9,887,508.26` → end
  `9,883,243.58`, i.e. **4,264.68 credits** of owner/admin calls in total across the run
  (createAgent, delegation update, forget, 6 refused set-policy, 1 valid set-policy, 2 refused
  invalid payments, no_policy probe, 8 owner check-payment calls, status); like households 2–13
  they are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 unique delegatees): agents 1, 7, 8, 10–14 + Yuki →
  `pausevault::check-payment` v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0;
  household 7's co-agent **Carer** rows retired to free the slot (her co-agent Nani keeps
  household 7's receipts).

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all fourteen live contract logs (household 14 via
`parseHousehold14Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **17** (the tenant owner + 16 org-owned agent DIDs: agent 1, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya, Kiran, Yuki — plus the historically counted Amma, Rohan, Priya and Grandad, whose receipts stay pinned though their grants were retired) — 18 provisioned incl. the org |
| Payment checks | **232** = 17 h1 + 5 h2 + 9 h3 + 11 h4 + 12 h5 + 15 h6 + 18 h7 + 17 h8 + 18 h9 + 20 h10 + 19 h11 + 22 h12 + 22 h13 + **27 h14** |
| — delegated agent checks | **185** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 + 14 + 15 + 16 + 14 + 14 + **19 (Yuki)** |
| — owner approvals | **47** = 4 + 1 + 2 + 4 + 4 + 5 + 3 + 8 + 8 + **8 (household 14)** |
| Verdicts | **ALLOW 72 · HOLD 60 · BLOCK 100** |
| Credits consumed | **58,452.01** = 55,500 delegated (185 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-14 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`). The second-tenant self-admit probe
  (2026-12-19) returned `email_not_verified` / OTP email provider unavailable (`BLOCKERS.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 14" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 **unique** delegatees; the
  cap is full again after this step (household 7's co-agent Carer rows were retired to onboard
  Yuki). A further household needs a second owner identity or another existing agent's grant rows
  retired.
- **Carer's grant is retired, her receipts are not.** Household 7's 7 Carer receipts stay in the
  proof pack and in the traction totals; the agent itself can no longer call `check-payment`. Her
  co-agent Nani keeps the shared care-pot receipts, and every code Carer proved is re-proved later.
- **Invalid-policy attempts cost owner calls but mint no receipts.** The six refused `set-policy`
  calls and the two HTTP 400 `check-payment` attempts are recorded in the run log with the
  enclave's error messages, not as receipts; the `no_policy` probe is a BLOCK response with
  `receipt:null` (the contract mints no receipt when no policy exists). That is why the run has
  27 receipts rather than 36 checks.
- **"No daily cap" is proven by 8 same-day charges, not by exhausting a limit.** The policy has no
  `daily_limit` key and `status.policy` confirms the key is absent; eight ALLOW charges in one UTC
  day (4th–8th, seq 15–19) demonstrate the optional cap is not enforced, while the exact ¥30,000
  monthly cap is proven at seq 21–26.
- **`monthly_limit_exceeded` is proven at the end of the run by design.** The run spends the whole
  ¥30,000 pot and ends on the monthly cap and the owner ceiling; `daily_limit_reached` is not
  re-proved in this run (it was proved in households 6–13) because this policy has no daily limit.
- **Owner self-calls are not added to the traction credit figure.** Household 14's owner/admin calls
  (4,264.68 credits observed incl. the 7,000 funding) are excluded from the 2,952.01 owner figure,
  the same convention as households 2–13; its 8 owner call receipts are counted in the receipt
  totals.
- **The run sits in one UTC day** (`day:"2026-12-21"`, run at 02:24 UTC); the contract's daily
  count compares `ledger.day == today` on the cluster's UTC clock.
