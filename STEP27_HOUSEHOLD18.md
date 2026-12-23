# Step 27 — household 18: Tama's Auckland flat pot — ONE agent (Kavach Guard — Tama), the first NZD policy, the first live ONE-PAYMENT POT (`auto == hold == monthly == NZ$20.00`), the first `daily_limit: 1`, and the first live mid-month monthly-limit raise, on T3N testnet

Date: 2026-12-23 (UTC; run at 2026-12-23T07:25:25Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD18: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,000 credits from the tenant balance (seq 51310), granted
`pausevault::check-payment` v0.1.1 only, and made to act under an **NZ$20/month Auckland flat pot**
whose defining edge is the **ONE-PAYMENT POT: `auto_approve_cents == hold_limit_cents ==
monthly_limit_cents == 2,000` (NZ$20.00)** — the validator only requires `auto <= hold <= monthly`,
so all three equal is legal and the hold band is empty. One automatic payment consumes the whole
monthly pot. Fourteen live receipts ran against contract 1315 — twelve delegated checks by Tama's
agent and two owner self-calls — ALLOW 2 / HOLD 0 / BLOCK 12.

This household proves:

1. **The first NZD policy** — an eleventh currency after GBP, INR, EUR, USD, AUD, CAD, JPY, SGD,
   CHF and AED. The pot is NZ$20/month (2,000 cents), 1 payment/day (`daily_limit: 1`, the
   validator minimum), five categories (groceries, food, transport, utilities, laundry), five
   allowed merchants (countdown, paknsave, new-world, at-hop, laundromat), four blocked merchants
   (casino, crypto-exchange, gift-cards, liquorland), no `hold_ttl_secs` key (the hold band is
   empty). A GBP request against the NZD pot is a live `currency_mismatch` (seq 6).
2. **The first live ONE-PAYMENT POT** — `t-1` countdown groceries **2,000** (NZ$20.00) sits exactly
   on the auto line, the hold line AND the monthly line, so it **ALLOWs `auto_approve`** (seq 1) and
   lands the ledger at `spent_cents 2000 == monthly_limit_cents 2000`, `txn_count 1`,
   `day_txn_count 1`. The hold band is empty: **zero HOLD receipts** in the run.
3. **Rule-order proofs under the double cap** —
   - `duplicate_payment` is evaluated **before** the caps: the replay of the spent `t-1` is BLOCK
     `duplicate_payment` (seq 2), not `monthly_limit_exceeded`;
   - with the pot full **and** the day used up (1/1), the reason is **`monthly_limit_exceeded`**
     (seqs 3 and 4) — the contract evaluates the monthly cap before the daily cap;
   - the ceiling is evaluated before the pot: 2,001 (one cent over) is BLOCK
     `amount_above_hold_limit` (seq 5).
4. **The first live MID-MONTH MONTHLY-LIMIT RAISE at `set-policy` (no `forget`)** — the owner raises
   `monthly_limit_cents` **2,000 → 4,000** while keeping auto == hold == 2,000 and `daily_limit 1`.
   `spent_cents` stays **2000**, `monthly_remaining_cents` goes **0 → 2000**, `chain.seq` stays 10.
   Then the **first live `daily_limit: 1` cap** fires cleanly: `t-9` NZ$0.01 with 2,000 room left
   and day 1/1 is BLOCK **`daily_limit_reached`** (seq 11) — contrasting with seqs 3–4 where the
   monthly cap won.
5. **The first live `daily_limit` loosening (1 → 2, no `forget`)** — the next NZ$20.00 payment
   (`t-10`) falls in the auto band and **ALLOWs `auto_approve`** (seq 12), filling the raised pot
   exactly (`spent 4000 == monthly 4000`, day 2/2); `t-11` (NZ$0.01) and the guardian's own `o-2`
   (NZ$1.00) are BLOCK `monthly_limit_exceeded` (seqs 13, 14), and the guardian's own `o-1`
   (seq 10) was already refused by the spent first pot.
6. **A new invalid-policy boundary** — `daily_limit: 1001` (MAX_DAILY_LIMIT + 1) is refused at
   `set-policy`: `invalid policy: daily_limit must be between 1 and 1000` (nothing stored); plus
   `merchant_not_allowed` (kfc), `merchant_blocked` (casino), `category_not_allowed` (fuel).

## Identities

| Thing | Value |
|---|---|
| Agent 20 (household 18) | `did:t3n:2bae423e08034f40195dee664208059b482784b2` — **Kavach Guard — Tama** (keyId `a2c518c43dbc2754`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,000** credits (seq 51310) — 12 delegated checks × 300 = 3,600 |
| Delegation | Tama → `pausevault::check-payment` v0.1.1 only; **10 rows / 10 unique delegatees** (cap full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Tama")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing the 10-unique-delegatee slot

The member-delegation document accepts at most **10 unique delegatees** and was full after step 26.
The script retired **ALL grant rows of household 11's agent Kavach Guard — Sam**
(`did:t3n:839b60239fda1d3e6cd2f8b28bbd91bc95ac126b`, `T3N_AGENT13_DID`) — 1 row — to free a slot
for Tama. (Sam's 19 receipts stay pinned; his mid-run auto loosening is re-proved live by Aisha at
household 17.) Successful delegation document (10 rows / 10 unique delegatees): **agents 1, 8, 11,
14–20 → `pausevault::check-payment` v0.1.1**. **The cap is full again:** a nineteenth household
needs either a second owner identity (a verified-email T3N user DID — the wallet-only DID from
step 11 cannot self-admit) or another existing agent's grant rows retired.

## Auckland policy (`contract/examples/policy_auckland_nzd.json`)

```json
{
  "currency": "NZD",
  "auto_approve_cents": 2000,
  "hold_limit_cents": 2000,
  "monthly_limit_cents": 2000,
  "allowed_categories": ["groceries", "food", "transport", "utilities", "laundry"],
  "allowed_merchants": ["countdown", "paknsave", "new-world", "at-hop", "laundromat"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "liquorland"],
  "daily_limit": 1
}
```

Two derived documents (same file plus one edit each) drive the mid-run changes:

- `contract/examples/policy_auckland_nzd_raise.json` — `monthly_limit_cents` 2000 → **4000**;
- `contract/examples/policy_auckland_nzd_daily2.json` — `daily_limit` 1 → **2** (monthly 4000).

## Run (`step27_household18.ts`) — 14 receipts

| seq | caller | payment | verdict | reasons |
|---|---|---|---|---|
| 1 | Tama | t-1 countdown groceries 2000 (== auto == hold == monthly) | ALLOW | `auto_approve` — the ONE-PAYMENT POT is spent |
| 2 | Tama | t-1 replay | BLOCK | `duplicate_payment` (before the caps) |
| 3 | Tama | t-2 paknsave food 2000 (pot full & day 1/1) | BLOCK | `monthly_limit_exceeded` (monthly before daily) |
| 4 | Tama | t-3 paknsave food 1 | BLOCK | `monthly_limit_exceeded` |
| 5 | Tama | t-4 countdown groceries 2001 | BLOCK | `amount_above_hold_limit` (ceiling before pot) |
| 6 | Tama | t-5 countdown groceries 2000 GBP | BLOCK | `currency_mismatch` |
| 7 | Tama | t-6 kfc food 500 | BLOCK | `merchant_not_allowed` |
| 8 | Tama | t-7 casino food 500 | BLOCK | `merchant_blocked` |
| 9 | Tama | t-8 countdown fuel 500 | BLOCK | `category_not_allowed` |
| 10 | owner | o-1 countdown groceries 100 | BLOCK | `monthly_limit_exceeded` |
| 11 | Tama | t-9 countdown groceries 1 (after monthly raise: room 2000, day 1/1) | BLOCK | `daily_limit_reached` (first live daily_limit 1) |
| 12 | Tama | t-10 countdown groceries 2000 (after daily 1 → 2) | ALLOW | `auto_approve` — fills the raised pot exactly |
| 13 | Tama | t-11 countdown groceries 1 | BLOCK | `monthly_limit_exceeded` |
| 14 | owner | o-2 countdown groceries 100 | BLOCK | `monthly_limit_exceeded` |

Before the checks: `forget` deleted 6 rows; an invalid policy (`daily_limit: 1001`) was refused
(`invalid policy: daily_limit must be between 1 and 1000`); the policy set returned
`{"policy_set":true}`. Mid-run status after seq 10: `spent=2000 txn_count=1 day_txn_count=1
monthly_remaining=0 chain.seq=10 daily_limit=1`. After the monthly raise: `spent=2000
monthly_remaining=2000 chain.seq=10 monthly_limit=4000 daily_limit=1`.

End status: `chain.seq 14`, head
`16ad6b1bd9b7641ea299d2cdfcb72f05557dca2258932a0344b1160ee3597c2f`, `spent_cents 4000`,
`txn_count 2`, `day_txn_count 2`, `monthly_remaining_cents 0`, policy `NZD / auto 2000 / hold 2000 /
monthly 4000 / daily_limit 2`. Chain verified from genesis: 14/14 receipts.
Runtime: ~1 minute of paced calls. Tenant balance 9,847,125.26 → 9,840,002.08 (5,000 funding +
~2,123 owner-call spend).

## Why this matters for the product

A family can set a pot that is **spent once**: "NZ$20 for the week's groceries, one payment, no
approvals, no second charge". Raising the limit mid-month keeps the ledger (`spent` is not reset) —
the room simply grows — and raising the daily count frees the next payment. The one-payment pot is
the smallest legal policy the validator accepts; the run shows the guard stays exact at that edge.

## Traction after this run

- **21 active DIDs** (22 provisioned: tenant, org, 20 agents, 1 failed user attempt)
- **300 checks** — 240 agent (delegated) + 60 owner (self-calls)
- **87 ALLOW / 71 HOLD / 142 BLOCK**
- **74,952.01 credits** consumed in the recorded 0.1.1 live scenarios (72,000 delegated = 240 × 300
  + 2,952.01 owner)
- 18 households, 11 currencies (GBP, INR, EUR, USD, AUD, CAD, JPY, SGD, CHF, AED, NZD)

## Files

- `step27_household18.ts` — the live run script (idempotent agent/funding, delegation retirement)
- `contract/examples/policy_auckland_nzd{,_raise,_daily2}.json`
- `proof/step27_household18_run.log`, `proof/step27_household18_state.json`
- `app/src/traction.ts` (`parseHousehold18Log`, `agent20`) + tests; `proof/traction.json` regenerated
