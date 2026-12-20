# Step 22 — household 13: Kiran's workshop pot — ONE agent (Kavach Guard — Kiran), the first CAD policy, the first live DEFAULT hold TTL, the first hold-limit tightening that invalidates a pending hold, and the first daily-cap boundary pair on T3N testnet

Date: 2026-12-20 (UTC; run at 2026-12-20T22:34:25Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD13: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,000 credits from the tenant balance (seq 41794), granted
`pausevault::check-payment` v0.1.1 only, and made to act under a **C$400/month workshop pot in
CAD** (Canadian-cent amounts; `contract/examples/policy_workshop_cad.json`, which **omits
`hold_ttl_secs`**). Twenty-two live receipts ran against contract 1315 — fourteen delegated checks
by Kiran's agent and eight owner self-calls. This household proves five new things live:

1. **The first CAD policy** — a sixth currency after GBP, INR, EUR, USD and AUD (a GBP request
   against the CAD pot is a live `currency_mismatch` block).
2. **The first live exercise of the contract's DEFAULT hold TTL:** the policy has no
   `hold_ttl_secs` key, so the contract applies `hold_ttl_secs.unwrap_or(86_400)` — the HOLD at
   seq 2 returned `hold.expires_at − receipt.at = 86,400 s` (every earlier policy set 60 s).
3. **The first live mid-run `set-policy` HOLD-LIMIT tightening that invalidates an ALREADY-PENDING
   hold:** after `k-3` (C$120) opens a hold at seq 5, the owner lowers `hold_limit_cents` C$150 →
   C$100 with **no `forget`**; even the owner's approval of `k-3` is refused
   `amount_above_hold_limit` (seq 6) and the hold is **not consumed** — after restoring the limit
   C$100 → C$150 (again no `forget`), the **same** pending hold is approved at seq 8.
4. **The first live explicit DAILY-CAP boundary pair, and the first live proof that the daily cap
   also refuses an owner approval of a pending hold:** the 5th charge of the day (the owner's own
   C$15 payment, seq 19) **ALLOWs** and fills `daily_limit: 5`; the very next two checks are
   **BLOCK `daily_limit_reached`** — the owner's approval of the pending `k-13` hold (seq 20, hold
   not consumed) and a delegated C$25 check (seq 21).
5. **The first live proof that the guardian's own payment obeys the same policy:** the owner's own
   C$15 auto-band payment auto-approves (seq 19, `auto_approve`), while the owner's C$150.01
   payment is refused `amount_above_hold_limit` (seq 22 — the single-payment ceiling is checked
   before the daily cap and binds the guardian too).

## Identities

| Thing | Value |
|---|---|
| Agent 15 (household 13) | `did:t3n:d8e09ab9026e2440bd0e48b45793ca8f808e007b` — **Kavach Guard — Kiran** (keyId `848dea4bfb99e2c7`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,000** credits (seq 41794) from the tenant balance (14 delegated checks × 300 = 4,200; 800 buffer left on the agent) |
| Delegation | Kiran → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 unique delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Kiran")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — the 10-delegatee cap counts UNIQUE grantees

The member-delegation document accepts at most **10 unique delegatees** and was full after step 21
(agents 1, 6–14; agent 1 holding two rows, `voicepay` + `pausevault`). The first attempt of step 22
followed household 8's precedent and deleted **only agent 1's `pausevault::check-payment` row**
(keeping its `voicepay` row), then pushed the Kiran grant — the update was **refused**:

```
RPC_ERROR: Member delegation validation failed: delegatees exceeds maximum of 10 entries
```

The cap counts **unique grantees**: agent 1 still occupied a slot through its `voicepay` row, so
deleting one of its two rows did not free one. (The refused update was atomic — the delegation
document was unchanged — and the failed attempt spent only the agent-creation and refused-grant
calls, including the 5,000 funding already done; the re-run reused the funded agent and recorded
the scenario.)

The fix: free ONE slot by retiring **ALL grant rows of one delegatee** — here household 6's agent
**Kavach Guard — Mum** (`did:t3n:ee73dce0…b5265`, `T3N_AGENT6_DID`). Mum's 8 live receipts stay
pinned (`proof/step15_household6_run.log`); her co-agent **Dad** keeps the shared-vault receipts
counted, and every reason code she proved is re-proved by later households. The successful
delegation document has 11 rows / 10 unique delegatees:

- agents 1, 7–14 (Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya) + Kiran → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

**Consequence for scaling:** the cap is full again. A fourteenth household needs either a second
owner identity (a new tenant — the wallet-only DID from step 11 cannot self-admit: `submitUserInput`
with `becomeDevTenant` returns `email_not_verified`, and the testnet OTP email provider answered
`Email provider temporarily unavailable` on 2026-12-19, see `BLOCKERS.md`) or another existing
agent's grant rows retired. This remains a real T3N platform limit for any single-owner app that
onboards one delegated agent per household.

## Workshop policy (`contract/examples/policy_workshop_cad.json`)

```json
{
  "currency": "CAD",
  "auto_approve_cents": 3000,
  "hold_limit_cents": 15000,
  "monthly_limit_cents": 40000,
  "allowed_categories": ["timber", "hardware", "tools", "delivery", "paint"],
  "allowed_merchants": ["canadian-tire", "home-depot", "rona", "home-hardware", "post-canada"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards"],
  "daily_limit": 5
}
```

Note what is **absent**: there is no `hold_ttl_secs` key. The contract models the TTL as
`Option<u64>` and applies `DEFAULT_HOLD_TTL_SECS = 86_400` when it is omitted — this is the first
run to exercise that default live (earlier policies set 60 s). The tight variant used mid-run
(`contract/examples/policy_workshop_cad_tight.json`) is identical except
`"hold_limit_cents": 10000`. All amounts are **Canadian cents** (minor units), the same integer
field the GBP (pence), INR (paise), EUR (euro-cent), USD (US-cent) and AUD (Australian-cent)
policies use. The story: Kiran runs a workshop and sets a **C$400 monthly pot** for his payment
agent. Timber, hardware, tools, delivery and paint up to C$30 auto-approve; C$30–C$150 needs
Kiran's own approval; C$150 is the single-payment ceiling; **5 payments a day and C$400 a month**
are caps; `casino`, `crypto-exchange` and `gift-cards` are blocked outright; a pending hold expires
after **86,400 seconds (24 h)** unless Kiran approves it inside the window.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day), `policy_care.json` (auto £10 / hold £45 / £90 mo / 6
per day, 60 s TTL), `policy_renovation.json` (auto £50 / hold £500 / £1,000 mo / 4 per day, 60 s
TTL), `policy_inr_pot.json` (INR auto ₹500 / hold ₹5,000 / ₹15,000 mo / 4 per day),
`policy_travel_eur.json` (EUR auto €30 / hold €300 / €1,200 mo / 5 per day, 60 s TTL),
`policy_campus_usd.json` (USD auto $25 / hold $250 / $600 mo / 5 per day, 60 s TTL) and
`policy_sharehouse_aud.json` (AUD auto A$20 / hold A$200 / A$500 mo / 10 per day, open payee list,
60 s TTL), this is the **CAD workshop pot with the default 24 h hold TTL** whose numbers are chosen
so the run touches the hold line, the daily cap and the owner's own payments exactly.

## Run (`step22_household13.ts`, `proof/step22_household13_run.log`)

The script is idempotent: it reuses `T3N_AGENT15_DID`, records funding in `.step22_state.json`,
retires Mum's grant rows to free a slot, resets the vault (`forget` deleted 11 rows + `set-policy`
with `policy_workshop_cad.json`) and paces the calls 4 s apart. Mid-run it applies the tight policy
(no `forget`), then restores the original policy (no `forget`).

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Kiran | `k-1` canadian-tire hardware 3,000 (**== auto line C$30.00**) | **ALLOW** | `auto_approve` — boundary inclusive |
| 2 | Kiran | `k-2` home-depot timber 3,001 (**auto + 1 cent**) | **HOLD** | `guardian_approval_required` — **default TTL: `hold.expires_at − receipt.at = 86,400 s`** (first live proof) |
| 3 | Kiran | `k-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 4 | owner | approve `k-2` home-depot timber 3,001 | **ALLOW** | `guardian_approved` (ledger +3,001 → spent 6,001) |
| 5 | Kiran | `k-3` home-depot tools 12,000 (C$120 in the hold band) | **HOLD** | `guardian_approval_required` — pending hold `k-3` created |
| — | — | *owner `set-policy` TIGHT: `hold_limit_cents` C$150 → C$100, **no `forget`*** | — | — |
| 6 | **owner** | approve `k-3` home-depot tools 12,000 | **BLOCK** | `amount_above_hold_limit` — **first live proof a hold-limit tightening invalidates an already-pending hold; the hold is NOT consumed** |
| 7 | Kiran | `k-4` canadian-tire hardware 10,001 (tightened limit + 1 cent) | **BLOCK** | `amount_above_hold_limit` |
| — | — | *owner `set-policy` RESTORE: `hold_limit_cents` C$100 → C$150, **no `forget`*** | — | — |
| 8 | owner | approve `k-3` home-depot tools 12,000 — **the SAME pending hold** | **ALLOW** | `guardian_approved` (ledger +12,000 → spent 18,001) |
| 9 | Kiran | `k-3` replay after approval | **BLOCK** | `duplicate_payment` |
| 10 | Kiran | `k-5` casino hardware 2,000 | **BLOCK** | `merchant_blocked` |
| 11 | Kiran | `k-6` home-depot crypto 2,000 | **BLOCK** | `category_not_allowed` |
| 12 | Kiran | `k-7` rona timber 2,000 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the CAD pot) |
| 13 | Kiran | `k-8` sally-beauty hardware 2,000 (not on the allowlist) | **BLOCK** | `merchant_not_allowed` |
| 14 | Kiran | `k-9` home-depot tools 15,001 (**== hold line + 1 cent**) | **BLOCK** | `amount_above_hold_limit` — boundary exclusive |
| 15 | Kiran | `k-10` home-depot tools 15,000 (**== hold line C$150.00**) | **HOLD** | `guardian_approval_required` — boundary inclusive |
| 16 | owner | approve `k-10` amount 14,999 (different amount) | **BLOCK** | `hold_mismatch` |
| 17 | owner | approve `k-10` home-depot tools 15,000 | **ALLOW** | `guardian_approved` (ledger +15,000 → spent 33,001; txn 4) |
| 18 | Kiran | `k-13` home-depot paint 4,000 | **HOLD** | `guardian_approval_required` — a HOLD does not consume a daily slot (day count stays 4) |
| — | — | *owner `status` mid-run* | — | `spent_cents:33001, txn_count:4, day_txn_count:4, chain.seq:18` |
| 19 | **owner** | `o-1` canadian-tire hardware 1,500 (**the guardian's own auto-band payment**) | **ALLOW** | `auto_approve` — **first live proof the guardian's own payment obeys the same policy**; this is the **5th charge of the day** and fills the daily cap |
| 20 | **owner** | approve `k-13` home-depot paint 4,000 | **BLOCK** | `daily_limit_reached` — **first live proof the daily cap also refuses an owner approval of a pending hold; the hold is NOT consumed** |
| 21 | Kiran | `k-12` home-depot paint 2,500 (day cap full) | **BLOCK** | `daily_limit_reached` — **daily-cap boundary: 5th charge ALLOWed (seq 19), the next check BLOCKs** |
| 22 | **owner** | `o-2` home-depot tools 15,001 (owner above the C$150.00 ceiling) | **BLOCK** | `amount_above_hold_limit` — the single-payment ceiling is checked before the daily cap and binds the guardian too |

- Reset `forget` deleted **11** rows (household 12's policy, chain, ledger and executed markers) →
  `set-policy` `{policy_set:true}` (CAD workshop policy, auto C$30, no `hold_ttl_secs`).
- After seq 22, owner `status`: `has_policy:true, spent_cents:34501, txn_count:5,
  day_txn_count:5, day:"2026-12-20", month:"2026-12", monthly_remaining_cents:5499,
  policy:{currency:"CAD", auto_approve_cents:3000, hold_limit_cents:15000,
  monthly_limit_cents:40000, daily_limit:5, allowed_categories:[…], allowed_merchants:[…],
  blocked_merchants:[…]} — with **no `hold_ttl_secs` key** (it is `None`, i.e. the default TTL is
  in force), and `chain:{seq:22,
  head:3f31b271aebf72624d86dc25e26098904d7a3cfa172d0a2cc3ffe993518f8a38}`.
- `verifyChain(receipts)` (TS): **22 receipts verified**, head `3f31b271aebf7262…` — equals
  `status.chain.head`; verdict tally **ALLOW 5 / HOLD 5 / BLOCK 12**.
- Per caller: **Kiran 14 receipts** (seq 1, 2, 3, 5, 7, 9, 10, 11, 12, 13, 14, 15, 18, 21 → ALLOW×1,
  HOLD×5, BLOCK×8), **owner 8** (seq 4, 6, 8, 16, 17, 19, 20, 22 → ALLOW×4, BLOCK×4).
- Spend: **4,200 credits** for the recorded delegated run (14 delegated calls × 300). The tenant
  balance path: `9,903,884.63` (step 21 end) → funding `-5,000` → `9,898,823.55`; the refused first
  delegation attempt drew 61.08 (createAgent + the refused update) to `9,898,793.00`; the recorded
  run ended at `9,894,508.26`, i.e. **4,376.37 credits** of owner/admin calls in total across the
  two attempts (createAgent, 2 delegation updates, forget, 2 set-policy, 8 owner check-payment
  calls, status); like households 2–12 they are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 unique delegatees): agents 1, 7–14 + Kiran →
  `pausevault::check-payment` v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0; household 6's
  Mum rows retired to free the slot (her co-agent Dad keeps household 6's receipts).

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all thirteen live contract logs (household 13 via
`parseHousehold13Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **16** (the tenant owner + 15 org-owned agent DIDs: agent 1, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam, Anya, Kiran — plus the historically counted Amma, Rohan, Priya and Grandad, whose receipts stay pinned though their grants were retired) — 17 provisioned incl. the org |
| Payment checks | **205** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 + 17 household 8 + 18 household 9 + 20 household 10 + 19 household 11 + 22 household 12 + 22 household 13 |
| — delegated agent checks | **166** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 (Builder) + 14 (Papa) + 15 (Léa) + 16 (Sam) + 14 (Anya) + 14 (Kiran) |
| — owner approvals | **39** = 4 + 1 + 2 + 4 + 4 (household 9) + 5 (household 10) + 3 (household 11) + 8 (household 12) + 8 (household 13) |
| Verdicts | **ALLOW 62 · HOLD 53 · BLOCK 90** |
| Credits consumed | **52,752.01** = 49,800 delegated (166 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-13 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`). The second-tenant self-admit probe
  (2026-12-19) returned `email_not_verified` / OTP email provider unavailable (`BLOCKERS.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 13" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 **unique** delegatees; the
  cap is full again after this step (household 6's Mum rows were retired to onboard Kiran). A
  further household needs a second owner identity or another existing agent's grant rows retired.
- **Mum's grant is retired, her receipts are not.** Household 6's 8 Mum receipts stay in the proof
  pack and in the traction totals; the agent itself can no longer call `check-payment` (her rows
  were the slot freed for Kiran). Her co-agent Dad and all other households' proofs remain.
- **The default TTL was observed, not waited out.** The seq-2 hold carries
  `expires_at = receipt.at + 86,400` (the contract's `DEFAULT_HOLD_TTL_SECS`), confirmed from the
  response and the run log; the run does not wait 24 h for it to expire (the 60 s expiry path was
  proved live in households 4, 7–12 and by the native contract tests).
- **`monthly_limit_exceeded` is not re-proved in this run by design.** The run spends 34,501 of the
  C$400 monthly pot and ends on the daily cap; the monthly cap was proved live in households 6–12
  and is covered by the native contract tests.
- **The hold-limit invalidation is a policy-state effect, not a hold mutation.** `set-policy`
  rewrites only the policy key; the pending `k-3` hold row survived the tighten/block and the
  restore, which is why the same hold could be approved afterwards (seq 8) and its replay blocked
  as `duplicate_payment` (seq 9).
- **Owner self-calls are not added to the traction credit figure.** Household 13's owner/admin calls
  (4,376.37 credits observed across two attempts, including the 5,000 funding) are excluded from the
  2,952.01 owner figure, the same convention as households 2–12; its 8 owner call receipts
  (including the hold-limit-invalidated block, the daily-cap block, and the owner's own auto-band
  ALLOW and above-ceiling BLOCK) are counted in the receipt totals.
- **The run sits in one UTC day** (`day:"2026-12-20"`, run at 22:34 UTC); the contract's daily count
  compares `ledger.day == today` on the cluster's UTC clock.
