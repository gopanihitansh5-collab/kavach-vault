# Step 19 — household 10: Léa's travel pot — ONE agent (Kavach Guard — Léa), the first EUR policy, and the FIRST live mid-run `set-policy` tightening on T3N testnet

Date: 2026-12-20 (UTC; run at 2026-12-20T03:52:38Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD10: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,500 credits from the tenant balance, granted `pausevault::check-payment`
v0.1.1 only, and made to act under a **€1,200/month travel pot in EUR** (euro-cent amounts;
`contract/examples/policy_travel_eur.json`, 60 s hold TTL). Twenty live receipts ran against
contract 1315 — fifteen delegated checks by Léa's agent and five owner self-calls — the **first EUR
household** and the **first live proof that an owner `set-policy` tightening takes effect
immediately without a reset**: after the owner lowers the auto-approve band from €30 to €10
(`policy_travel_eur_tight.json`), the same €18 cafe charge that auto-approved at seq 1 opens a HOLD
at seq 15, while the ledger and the receipt chain continue untouched (seq 14 → 15, same chain head
lineage, spent_cents preserved at 60,800).

## Identities

| Thing | Value |
|---|---|
| Agent 12 (household 10) | `did:t3n:d9313dd667674515d5bca98f0029c061b56f4893` — **Kavach Guard — Léa** (keyId `086452332abc7642`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,500** credits (seq 39473) from the tenant balance (15 delegated checks × 300 = 4,500; 1,000 buffer left on the agent) |
| Delegation | Léa → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Léa")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing a delegatee slot at the 10-delegatee cap

The member-delegation document accepts at most **10 unique delegatees** and was full after step 18
(agents 1, 3–11; agent 1 holding two rows, `voicepay` + `pausevault`). Household 10 was onboarded
**without a second owner identity** by retiring household 3's agent — **Kavach Guard — Rohan**
(`did:t3n:ec13a5f0…2e99`, `T3N_AGENT3_DID`): its one `pausevault::check-payment` row was removed to
free the slot. Rohan's **9 live receipts stay pinned** (`proof/step12_household3_run.log`) and every
reason code it proved (ALLOW, HOLD, `merchant_blocked`, `amount_above_hold_limit`,
`category_not_allowed`, `approval_requires_owner`, `daily_limit_reached`) is re-proved by later
households. The run log records
`retired 1 household-3 (Rohan) grant row(s) to free a delegatee slot (cap: 10)` and the resulting 11
rows:

- agents 1, 4–11 + Léa → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

**Consequence for scaling:** the cap is full again. An eleventh household needs either a second
owner identity (a new tenant — the wallet-only DID from step 11 cannot self-admit:
`submitUserInput` with `becomeDevTenant` returns `email_not_verified`, and the testnet OTP email
provider answered `Email provider temporarily unavailable` on 2026-12-19, see `BLOCKERS.md`) or
another existing agent's grant retired. This remains a real T3N platform limit for any single-owner
app that onboards one delegated agent per household.

## Travel-pot policy (`contract/examples/policy_travel_eur.json`)

```json
{
  "currency": "EUR",
  "auto_approve_cents": 3000,
  "hold_limit_cents": 30000,
  "monthly_limit_cents": 120000,
  "allowed_categories": ["transport", "lodging", "food", "groceries", "sightseeing"],
  "allowed_merchants": ["sncf", "ryanair", "booking", "airbnb", "cafe", "carrefour"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "atm-cash"],
  "daily_limit": 5,
  "hold_ttl_secs": 60
}
```

All amounts are **euro cents** (minor units), the same integer field the GBP (pence) and INR (paise)
policies use. The story: Léa sets a **€1,200 monthly travel pot** and gives her payment agent a
delegated identity that can only ask the vault. Cafe, groceries and transit up to €30 auto-approve;
€30–€300 needs Léa's own approval; €300 is the single-payment ceiling; **5 payments a day and
€1,200 a month** are caps; `casino`, `crypto-exchange`, `gift-cards` and `atm-cash` are blocked
outright and the agent may only pay the six-merchant allowlist; a pending hold expires after
**60 seconds** unless Léa approves it inside the window.

**The mid-run tightening:** after 14 receipts the owner calls `set-policy` with
`policy_travel_eur_tight.json` — the identical policy except `auto_approve_cents: 1000` (€10).
No `forget`: the ledger (spent 60,800, day count 3) and the hash chain stay exactly where they
were, and the very next check — the same cafe €18 charge that was auto-approved at seq 1 — now
opens a HOLD at seq 15. This is what "parents can tighten the rules at any moment" means in the
enclave: policy is one map row, every check reads the current row, and the audit chain records the
verdict under whichever policy was live at that moment.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day), `policy_care.json` (auto £10 / hold £45 / £90 mo / 6
per day, 60 s TTL), `policy_renovation.json` (auto £50 / hold £500 / £1,000 mo / 4 per day, 60 s
TTL) and `policy_inr_pot.json` (INR auto ₹500 / hold ₹5,000 / ₹15,000 mo / 4 per day), this is the
**EUR travel pot**: the first policy in euros — **the contract checks `currency` against the
policy, so a GBP request is blocked live** (`currency_mismatch`).

## Run (`step19_household10.ts`, `proof/step19_household10_run.log`)

The script is idempotent: it reuses `T3N_AGENT12_DID`, records funding in `.step19_state.json`,
resets the vault (`forget` deleted 7 rows + `set-policy` with `policy_travel_eur.json`) and paces
the calls 4 s apart. After the `e-2` hold is created it waits out the real 60 s TTL (33 s of sleep
on top of nine paced calls) before the owner's first approval attempt.

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Léa | `e-1` cafe food 1,800 (€18) | **ALLOW** | `auto_approve` |
| 2 | Léa | `e-2` sncf transport 29,500 (€295) | **HOLD** | `guardian_approval_required` — pending hold, 60 s TTL |
| 3 | Léa | `e-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 4 | Léa | `e-2` sncf transport 30,000 (different amount) | **BLOCK** | `hold_mismatch` |
| 5 | Léa | `e-3` casino food 5,000 (€50) | **BLOCK** | `merchant_blocked` (casino) |
| 6 | Léa | `e-4` flixbus transport 4,000 (€40) | **BLOCK** | `merchant_not_allowed` |
| 7 | Léa | `e-5` booking souvenirs 15,000 (€150) | **BLOCK** | `category_not_allowed` |
| 8 | Léa | `e-6` airbnb lodging 35,000 (€350) | **BLOCK** | `amount_above_hold_limit` (€300 ceiling) |
| 9 | Léa | `e-7` sncf transport 1,000 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the EUR pot) |
| — | — | *wait for the 60 s `e-2` hold TTL (33 s sleep on top of 9 paced calls)* | — | — |
| 10 | **owner** | approve `e-2` sncf transport 29,500 — **after the TTL expired** | **HOLD** | `guardian_approval_required`, `hold_expired` — even the owner cannot approve an expired hold; it is renewed with a fresh 60 s TTL |
| 11 | owner | approve `e-2` sncf transport 29,500 (inside the renewed TTL) | **ALLOW** | `guardian_approved` (ledger +29,500) |
| 12 | Léa | `e-2` replay after approval | **BLOCK** | `duplicate_payment` |
| 13 | Léa | booking lodging 29,500 (€295), **no `payment_id`** | **HOLD** | `guardian_approval_required` — contract **mints `hold-1`** (returned `payment_id` + receipt `payment_id` = `hold-1`) |
| 14 | owner | approve `hold-1` booking lodging 29,500 | **ALLOW** | `guardian_approved` (ledger +29,500 → spent 60,800) |
| — | **owner** | **`set-policy` TIGHT**: `auto_approve_cents` 3,000 → 1,000 (€30 → €10), **no `forget`** | `{policy_set:true}` | no receipt (set-policy does not touch the chain); ledger + chain preserved |
| 15 | Léa | `e-8` cafe food 1,800 (€18 — the same charge that was ALLOW at seq 1) | **HOLD** | `guardian_approval_required` — the tightening is immediate |
| 16 | owner | approve `e-8` cafe food 1,800 | **ALLOW** | `guardian_approved` (ledger +1,800 → spent 62,600) |
| 17 | Léa | `e-9` carrefour groceries 29,000 (€290) | **HOLD** | `guardian_approval_required` |
| 18 | owner | approve `e-9` carrefour groceries 29,000 | **ALLOW** | `guardian_approved` (ledger +29,000 → spent 91,600; 5th charge today — daily cap now full) |
| 19 | Léa | `e-10` cafe food 900 (€9, under the tightened €10 auto) | **BLOCK** | `daily_limit_reached` (cap filled: 5/5) |
| 20 | Léa | `e-11` airbnb lodging 30,000 (€300) | **BLOCK** | `monthly_limit_exceeded` (91,600 + 30,000 > 120,000) |

- Reset `forget` deleted **7** rows (household 9's policy, chain, ledger and 4 executed markers) →
  `set-policy` `{policy_set:true}` (base policy, auto €30).
- After seq 20, owner `status`: `has_policy:true, spent_cents:91600, txn_count:5,
  day_txn_count:5, day:"2026-12-20", month:"2026-12", monthly_remaining_cents:28400,
  policy:{currency:"EUR", auto_approve_cents:1000, hold_limit_cents:30000,
  monthly_limit_cents:120000, daily_limit:5, hold_ttl_secs:60, …},
  chain:{seq:20, head:054eba6631d4457f5b58ba3947f49c094694a16bd27aa5187dcf628acb7dccc9}}` — the
  stored policy is the tightened one while the ledger (91,600 spent / 5 txns) and chain (seq 20)
  survived both `set-policy` calls.
- `verifyChain(receipts)` (TS): **20 receipts verified**, head `054eba6631d4457f…` — equals
  `status.chain.head`.
- Per caller: **Léa 15 receipts** (seq 1–9, 12, 13, 15, 17, 19, 20 → ALLOW×1, HOLD×5, BLOCK×9),
  **owner 5** (seq 10 HOLD `hold_expired`, seq 11, 14, 16, 18 ALLOW).
- Spend: **4,500 credits** for the recorded delegated run (15 delegated calls × 300). The tenant
  balance path: `9,930,126.47` (step 18 end) → funding `-5,500` → `9,924,626.47` → `9,921,292.57`
  at the end of the run, i.e. **3,333.90 credits** of owner/admin calls (createAgent, the
  delegation update that retired Rohan's row, forget, 2 × set-policy, 5 owner checks, status);
  like households 2–9 they are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 delegatees): agents 1, 4–11 + Léa →
  `pausevault::check-payment` v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0; household 3's
  Rohan row retired to free the slot.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all ten live contract logs (household 10 via `parseHousehold10Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **13** (the tenant owner + 12 org-owned agent DIDs: agent 1, agents 4–5, Mum, Dad, Nani, Carer, Builder, Papa, Léa — plus the historically counted Amma and Rohan, whose receipts stay pinned though their grants were retired) — 14 provisioned incl. the org |
| Payment checks | **142** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 + 17 household 8 + 18 household 9 + 20 household 10 |
| — delegated agent checks | **122** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 (Builder) + 14 (Papa) + 15 (Léa) |
| — owner approvals | **20** = 4 + 1 + 2 + 4 + 4 (household 9) + 5 (household 10) |
| Verdicts | **ALLOW 44 · HOLD 36 · BLOCK 62** |
| Credits consumed | **39,552.01** = 36,600 delegated (122 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-10 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`). The second-tenant self-admit probe
  (2026-12-19) returned `email_not_verified` / OTP email provider unavailable (`BLOCKERS.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 10" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 delegatees; the cap is full
  again after this step (household 3's Rohan row was retired to onboard Léa). A further household
  needs a second owner identity or another existing agent's `pausevault` grant retired.
- **Rohan's grant is retired, its receipts are not.** Household 3's 9 receipts stay in the proof
  pack and in the traction totals; the agent itself can no longer call `check-payment` (its row was
  the slot freed for Léa). Every reason code it proved is re-proved by later households.
- **`set-policy` has no receipt of its own.** The tightening is evidenced by the two `set-policy`
  replies (`{policy_set:true}`), the final `status` (policy.auto_approve_cents 1000 with the ledger
  at spent 91,600 / 5 txns and chain seq 20), and receipts 1 vs 15: the same €18 cafe charge is
  ALLOW `auto_approve` before and HOLD `guardian_approval_required` after, with no `forget` between.
- **Owner self-calls are not added to the traction credit figure.** Household 10's owner/admin calls
  (3,333.90 credits observed, including the 5,500 funding) are excluded from the 2,952.01 owner
  figure, the same convention as households 2–9; its 5 owner call receipts (including the refused
  expired-hold approval) are counted in the receipt totals.
- **The hold TTL is 60 s and was genuinely waited out** (33 s sleep after 9 paced calls ≈ 65 s since
  hold creation). The renewed hold was then owner-approved ~4 s later, inside its fresh TTL.
- **The run sits in one UTC day** (`day:"2026-12-20"`, started 03:52 UTC); the contract's daily
  count compares `ledger.day == today` on the cluster's UTC clock.
