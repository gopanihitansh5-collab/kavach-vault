# Step 25 — household 16: Marco's Zurich apprenticeship pot — ONE agent (Kavach Guard — Marco), the first CHF policy, the first live policy with an EMPTY HOLD BAND (`auto_approve_cents == hold_limit_cents`), and the first deny-wins-over-allow proof, on T3N testnet

Date: 2026-12-22 (UTC; run at 2026-12-22T23:11:15Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD16: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,000 credits from the tenant balance (seq 50316), granted
`pausevault::check-payment` v0.1.1 only, and made to act under a **CHF 100/month Zurich
apprenticeship pot** whose defining edge is **`auto_approve_cents == hold_limit_cents` (both
5,000 = CHF 50.00)** — the **hold band is empty**. Fifteen live receipts ran against contract 1315
— fourteen delegated checks by Marco's agent and one owner self-call — and **not one of them is a
HOLD**. This household proves five new things live:

1. **The first CHF policy** — a ninth currency after GBP, INR, EUR, USD, AUD, CAD, JPY and SGD.
   The pot is CHF 100/month (10,000 rappen), 6 payments/day; a GBP request against the CHF pot is a
   live `currency_mismatch` (seq 10).
2. **The first live policy with an EMPTY HOLD BAND — `auto_approve_cents == hold_limit_cents`:**
   the contract's hold band is `auto < amount <= hold_limit`; when the two lines coincide there is
   no such amount. The boundary amount itself (CHF 50.00, `m-1`, seq 1) is in the auto band and
   ALLOWs; **one rappen over it** (CHF 50.01, `m-2`, seq 3) is a straight **BLOCK
   `amount_above_hold_limit` — not a HOLD**; the agent's claimed `guardian_approved: true` on that
   amount is BLOCKed the same way (`m-3`, seq 4). The run's verdict tally is **ALLOW 4 / HOLD 0 /
   BLOCK 11** — the first live run with zero HOLD receipts.
3. **The mirror of household 15:** there the smallest valid payment (S$0.01) was HELD because the
   auto band was empty; here the auto band spans the whole valid range ≤ CHF 50.00, so **CHF 0.01
   auto-approves** (`m-4`, seq 5). And the first live proof that `guardian_approved` is **ignored in
   the auto band** (`m-5`, seq 6 — ALLOW `auto_approve`, the flag only ever settles a hold).
4. **The first live proof the deny list wins over the allow list:** `manor` is DELIBERATELY on both
   `allowed_merchants` and `blocked_merchants`; `evaluate()` checks `blocked_merchants` first, so
   `m-6` (manor clothing 1,000) is **BLOCK `merchant_blocked`** (seq 7).
5. **The first live acceptance of the 7-day MAX `hold_ttl_secs` boundary:** `set-policy` with
   **604,801** is refused at the enclave (`invalid policy: hold_ttl_secs must be between 60 and
   604800` — nothing stored), then **604,800** is accepted and echoed by `status.policy`; the
   exact **CHF 100.00 monthly-cap boundary pair** (remaining 3,500 + 1 rappen BLOCK; `== 3,500`
   ALLOW → spent exactly CHF 100.00; +1 rappen BLOCK), and the guardian's own payment refused by
   the same exhausted pot (`o-1`).

## Identities

| Thing | Value |
|---|---|
| Agent 18 (household 16) | `did:t3n:a0736fc6c844028f04875fe49a025b3e4733fdc2` — **Kavach Guard — Marco** (keyId `4f42b551e9c81c7d`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,000** credits (seq 50316) — 14 delegated checks × 300 = 4,200 |
| Delegation | Marco → `pausevault::check-payment` v0.1.1 only; **10 rows / 10 unique delegatees** (cap full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Marco")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing the 10-unique-delegatee slot

The member-delegation document accepts at most **10 unique delegatees** and was full after step 24.
The script retired **ALL grant rows of household 10's agent Kavach Guard — Léa**
(`did:t3n:d9313dd6…4893`, `T3N_AGENT12_DID`) — 1 row — to free a slot for Marco, then pushed the new
grant. Successful delegation document (10 rows / 10 unique delegatees):
**agents 1, 7, 8, 11, 13–18 → `pausevault::check-payment` v0.1.1**. Léa's 15 receipts stay pinned
(`proof/step19_household10_run.log`) and every reason code she proved is re-proved by later
households. **The cap is full again:** a seventeenth household needs either a second owner identity
(a verified-email T3N user DID — the wallet-only DID from step 11 cannot self-admit) or another
existing agent's grant rows retired.

## Zurich policy (`contract/examples/policy_zurich_chf.json`)

```json
{
  "currency": "CHF",
  "auto_approve_cents": 5000,
  "hold_limit_cents": 5000,
  "monthly_limit_cents": 10000,
  "allowed_categories": ["groceries", "food", "transport", "books", "clothing"],
  "allowed_merchants": ["migros", "coop", "sbb", "zurich-transit", "manor"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "manor"],
  "daily_limit": 6,
  "hold_ttl_secs": 604800
}
```

Three deliberate edges, all accepted by the unchanged 0.1.1 `validate_policy`:

- **`auto_approve_cents == hold_limit_cents` (5,000 = CHF 50.00)** — `validate_policy` only requires
  `auto_approve_cents <= hold_limit_cents`, so the two lines may coincide. `evaluate()` tests
  `amount <= auto_approve_cents` first and BLOCKs `amount > hold_limit_cents` before any hold
  logic, so the hold branch is unreachable: **every amount ≤ CHF 50.00 ALLOWs, every amount above
  it BLOCKs** — the agent can never even create a pending hold. The story: Marco is an apprentice
  in Zurich with a **CHF 100 monthly pot**; small everyday charges (≤ CHF 50) settle instantly, and
  anything larger is simply refused — a one-line policy for someone who does not want a hold flow
  at all.
- **`manor` on BOTH `allowed_merchants` and `blocked_merchants`** — a deliberate overlap: the
  contract checks the deny list first, so the deny list wins.
- **`hold_ttl_secs: 604800`** — the 7-day MAXIMUM the contract accepts (`MIN_HOLD_TTL_SECS = 60`,
  `MAX_HOLD_TTL_SECS = 7 * 86_400`). With an empty hold band the TTL is never used by a hold; the
  point is the policy-validation boundary: 604,801 is refused, 604,800 is stored and echoed.

## Run (`step25_household16.ts`, `proof/step25_household16_run.log`)

The script is idempotent: it reuses `T3N_AGENT18_DID`, records funding in `.step25_state.json`,
retires Léa's grant row to free a slot, resets the vault (`forget` deleted 9), refuses the
604,801 s-TTL policy, installs the CHF policy, checks the invalid payment refusal, then the
15-receipt scenario paced 4 s apart. It passed **first time** (`HOUSEHOLD16: ALL OK`).

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Marco | `m-1` migros groceries **5,000** (**== CHF 50.00 == auto == hold line**) | **ALLOW** | `auto_approve` — the collapsed boundary amount is in the auto band |
| 2 | Marco | `m-1` replay after approval | **BLOCK** | `duplicate_payment` |
| 3 | Marco | `m-2` coop food **5,001** (**1 rappen over the line**) | **BLOCK** | `amount_above_hold_limit` — **first proof the hold band is empty: not a HOLD** |
| 4 | Marco | `m-3` coop food 5,001 + `guardian_approved:true` (agent) | **BLOCK** | `amount_above_hold_limit` — a claimed approval cannot bypass the ceiling |
| 5 | Marco | `m-4` coop food **1** (CHF 0.01 — the smallest valid payment) | **ALLOW** | `auto_approve` — mirror of household 15, where S$0.01 was HELD |
| 6 | Marco | `m-5` sbb transport **1,499** + `guardian_approved:true` | **ALLOW** | `auto_approve` — first live proof the flag is ignored in the auto band |
| 7 | Marco | `m-6` **manor** clothing 1,000 (on **both** allow and deny lists) | **BLOCK** | `merchant_blocked` — **first live deny-wins-over-allow proof** |
| 8 | Marco | `m-7` casino food 500 | **BLOCK** | `merchant_blocked` |
| 9 | Marco | `m-8` migros **crypto** 500 | **BLOCK** | `category_not_allowed` |
| 10 | Marco | `m-9` migros groceries 500 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the CHF pot) |
| 11 | Marco | `m-10` lidl groceries 500 (not on the allowlist) | **BLOCK** | `merchant_not_allowed` |
| — | — | *owner `status` mid-run* | — | `spent_cents:6500, txn_count:3, day_txn_count:3, monthly_remaining_cents:3500, chain.seq:11` |
| 12 | Marco | `m-11` migros groceries **3,501** (remaining 3,500 **+ 1 rappen**) | **BLOCK** | `monthly_limit_exceeded` |
| 13 | Marco | `m-12` sbb transport **3,500** (**== the CHF 35.00 remaining**) | **ALLOW** | `auto_approve` — **spent == CHF 100.00 exactly; monthly remaining 0** (txn 4) |
| 14 | Marco | `m-13` migros groceries **1** (cap + CHF 0.01) | **BLOCK** | `monthly_limit_exceeded` |
| 15 | **owner** | `o-1` coop food 500 (guardian's own payment, pot empty) | **BLOCK** | `monthly_limit_exceeded` — the guardian obeys the same exhausted pot |

- Before the receipts: `forget` deleted **9** rows → **invalid `set-policy`** with `hold_ttl_secs`
  604,801 refused: `RPC Error: contract error: invalid policy: hold_ttl_secs must be between 60 and
  604800` → `set-policy` `{policy_set:true}` (CHF, `auto_approve_cents` 5000, `hold_limit_cents`
  5000, `monthly_limit_cents` 10000, `daily_limit` 6, `hold_ttl_secs` 604800) → invalid payment
  `amount_cents: 0` refused HTTP 400 (no receipt, no ledger movement) → 15 receipts.
- After seq 15, owner `status`: `has_policy:true, spent_cents:10000, txn_count:4,
  day_txn_count:4, day:"2026-12-22", month:"2026-12", monthly_remaining_cents:0`,
  `policy:{currency:"CHF", auto_approve_cents:5000, hold_limit_cents:5000,
  monthly_limit_cents:10000, daily_limit:6, hold_ttl_secs:604800, allowed_categories:[…],
  allowed_merchants:[…], blocked_merchants:[…]}` and `chain:{seq:15,
  head:3d5cefc102144934067cfffe1f9cfddbff30bcd855f975261295a8e025ed44ef}`.
- `verifyChain(receipts)` (TS): **15 receipts verified**, head `3d5cefc102144934…` — equals
  `status.chain.head`; verdict tally **ALLOW 4 / HOLD 0 / BLOCK 11**; **HOLD receipts: 0**.
- Per caller: **Marco 14 receipts** (seq 1–14 → ALLOW×4, BLOCK×10, HOLD×0), **owner 1** (seq 15 →
  BLOCK `monthly_limit_exceeded`).
- Spend: **4,200 credits** for the recorded delegated run (14 delegated receipts × 300). The tenant
  balance path: `9,860,981.49` (step 25 start) → funding `-5,000` → `9,855,981.49` → end
  `9,854,288.80` — i.e. **6,692.69 credits** total, of which 5,000 is the agent funding and
  ≈ 1,692.69 is owner/admin calls (createAgent, delegation update, forget, refused + valid
  set-policy, 2 × status, 3 owner `check-payment` calls? no — 1 owner check + 1 invalid-payment
  call). Like households 2–15 they are not added to the recorded owner figure.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all sixteen live contract logs (household 16 via
`parseHousehold16Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **19** (the tenant owner + 18 org-owned agent DIDs: agent 1, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya, Kiran, Yuki, Wei, Marco — plus the historically counted Amma, Rohan, Priya and Grandad, whose receipts stay pinned though their grants were retired) — 20 provisioned incl. the org |
| Payment checks | **270** = 17 h1 + 5 h2 + 9 h3 + 11 h4 + 12 h5 + 15 h6 + 18 h7 + 17 h8 + 18 h9 + 20 h10 + 19 h11 + 22 h12 + 22 h13 + 27 h14 + 23 h15 + **15 h16** |
| — delegated agent checks | **214** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 + 14 + 15 + 16 + 14 + 14 + 19 + 15 + **14 (Marco)** |
| — owner receipts | **56** = 4 + 1 + 2 + 4 + 4 + 5 + 3 + 8 + 8 + 8 + 8 + **1 (household 16)** |
| Verdicts | **ALLOW 82 · HOLD 68 · BLOCK 120** |
| Credits consumed | **67,152.01** = 64,200 delegated (214 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-16 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 16" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 **unique** delegatees; the
  cap is full again after this step (household 10's Léa rows were retired to onboard Marco). A
  further household needs a second owner identity or another existing agent's grant rows retired.
- **Léa's grant is retired, its receipts are not.** Household 10's 15 Léa receipts stay in the
  proof pack and in the traction totals; the agent itself can no longer call `check-payment`.
- **"Empty hold band" is a policy setting, not a new contract version.** `auto_approve_cents ==
  hold_limit_cents` is existing `validate_policy`/`evaluate` behaviour; the contract is still
  `pausevault` v0.1.1 (sha256 `bc45907e…`), unchanged since step 7.
- **The 7-day MAX hold TTL is accepted but never exercised by a hold.** With an empty hold band no
  hold exists to expire; the proof is the `set-policy` boundary (604,801 refused, 604,800 stored).
- **The daily cap was not exercised in this run.** `daily_limit: 6` is present, but the run makes 4
  charges (plus blocks) and ends on the monthly cap; `daily_limit_reached` was proved in households
  6–13. The empty-band and deny-wins proofs are this household's focus.
- **The run sits in one UTC day** (`day:"2026-12-22"`, run at 23:11 UTC); the contract's daily
  count compares `ledger.day == today` on the cluster's UTC clock.

## Files

| File | What |
|---|---|
| `step25_household16.ts` | The idempotent live-run script (creates/reuses agent 18, funds, frees a delegatee slot, refused + valid set-policy, 15 checks, status, chain verify, writes the proofs) |
| `contract/examples/policy_zurich_chf.json` | The CHF 100/month Zurich policy (`auto_approve_cents == hold_limit_cents`, `manor` on both lists, `hold_ttl_secs` 604800) |
| `proof/step25_household16_run.log` | The recorded 66-line run transcript (`HOUSEHOLD16: ALL OK`) |
| `proof/step25_household16_state.json` | Machine-readable state (agent DID, funding seq, refused policy/payment, 15 receipts, status, chain verify) |
| `proof/traction.json` | Regenerated: **19 active DIDs, 270 checks, 82/68/120 verdicts, 67,152.01 credits** |
