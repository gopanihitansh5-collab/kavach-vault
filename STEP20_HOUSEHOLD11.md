# Step 20 — household 11: Sam's campus pot — ONE agent (Kavach Guard — Sam), the first USD policy, and the FIRST live mid-run `set-policy` loosening on T3N testnet

Date: 2026-12-20 (UTC; run at 2026-12-20T08:05:23Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD11: ALL OK`). One more org-owned agent was created under
**Kavach Labs**, funded 5,500 credits from the tenant balance, granted `pausevault::check-payment`
v0.1.1 only, and made to act under a **$600/month campus pot in USD** (US-cent amounts;
`contract/examples/policy_campus_usd.json`, 60 s hold TTL). Nineteen live receipts ran against
contract 1315 — sixteen delegated checks by Sam's agent and three owner self-calls — the **first USD
household**, and the **first live proof that an owner `set-policy` loosening takes effect
immediately without a reset**: the owner first tightens the auto-approve band from $25 to $10
(`policy_campus_usd_tight.json`) and a $18 canteen charge opens a HOLD (seq 15); the owner then
loosens the band to $40 (`policy_campus_usd_loose.json`) and the same $18 canteen charge
auto-approves (seq 16) — with no `forget`, the ledger and the receipt chain continue untouched.

## Identities

| Thing | Value |
|---|---|
| Agent 13 (household 11) | `did:t3n:839b60239fda1d3e6cd2f8b28bbd91bc95ac126b` — **Kavach Guard — Sam** (keyId `d9eca8b992044175`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **5,500** credits (seq 39898) from the tenant balance (16 delegated checks × 300 = 4,800; 700 buffer left on the agent) |
| Delegation | Sam → `pausevault::check-payment` v0.1.1 only; 11 rows / **10 delegatees** (the cap is full again) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Sam")` — an org-owned **agent** DID, not a
human user DID (that path is still blocked at the verified-email directory gate;
`STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — freeing a delegatee slot at the 10-delegatee cap

The member-delegation document accepts at most **10 unique delegatees** and was full after step 19
(agents 1, 4–12; agent 1 holding two rows, `voicepay` + `pausevault`). Household 11 was onboarded
**without a second owner identity** by retiring household 4's agent — **Kavach Guard — Priya**
(`did:t3n:71182db3…1228`, `T3N_AGENT4_DID`): its one `pausevault::check-payment` row was removed to
free the slot. Priya's **11 live receipts stay pinned** (`proof/step13_household4_run.log`) and
every reason code it proved (ALLOW, HOLD, `hold_mismatch`, `merchant_not_allowed`,
`currency_mismatch`, `merchant_blocked`, `hold_expired`, `daily_limit_reached`) is re-proved by
later households. The run log records
`retired 1 household-4 (Priya) grant row(s) to free a delegatee slot (cap: 10)` and the resulting 11
rows:

- agents 1, 5–12 + Sam → `pausevault::check-payment` v0.1.1 (10 rows, 10 delegatees);
- agent 1 → `voicepay::authorize-payment` v0.2.0 (1 row, same delegatee).

**Consequence for scaling:** the cap is full again. A twelfth household needs either a second owner
identity (a new tenant — the wallet-only DID from step 11 cannot self-admit: `submitUserInput` with
`becomeDevTenant` returns `email_not_verified`, and the testnet OTP email provider answered
`Email provider temporarily unavailable` on 2026-12-19, see `BLOCKERS.md`) or another existing
agent's grant retired. This remains a real T3N platform limit for any single-owner app that onboards
one delegated agent per household.

## Campus-pot policy (`contract/examples/policy_campus_usd.json`)

```json
{
  "currency": "USD",
  "auto_approve_cents": 2500,
  "hold_limit_cents": 25000,
  "monthly_limit_cents": 60000,
  "allowed_categories": ["tuition", "books", "food", "transport", "housing"],
  "allowed_merchants": ["university", "bookstore", "canteen", "metro", "hostel", "pharmacy"],
  "blocked_merchants": ["casino", "crypto-exchange", "gift-cards", "betting"],
  "daily_limit": 5,
  "hold_ttl_secs": 60
}
```

All amounts are **US cents** (minor units), the same integer field the GBP (pence), INR (paise) and
EUR (euro-cent) policies use. The story: Sam sets a **$600 monthly campus pot** and gives his
payment agent a delegated identity that can only ask the vault. Canteen, pharmacy and campus
purchases up to $25 auto-approve; $25–$250 needs Sam's own approval; $250 is the single-payment
ceiling; **5 payments a day and $600 a month** are caps; `casino`, `crypto-exchange`, `gift-cards`
and `betting` are blocked outright and the agent may only pay the six-merchant allowlist; a pending
hold expires after **60 seconds** unless Sam approves it inside the window.

**The mid-run tightening then loosening:** after 14 receipts the owner calls `set-policy` with
`policy_campus_usd_tight.json` — the identical policy except `auto_approve_cents: 1000` ($10). No
`forget`: the ledger (spent 45,200, day count 3) and the hash chain stay exactly where they were,
and the very next check — a $18 canteen charge — opens a HOLD at seq 15. Immediately after, the
owner calls `set-policy` again with `policy_campus_usd_loose.json` (`auto_approve_cents: 4000`,
$40): the same $18 canteen charge (seq 16, new payment id) is auto-approved on the very next check,
with the ledger (spent 47,000 after seq 16) and the chain continuing untouched. Both directions of
a live policy change are now proved: a tightening (household 10, €30 → €10) and a **loosening**
(this run, $10 → $40), each with no reset.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day), `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day), `policy_care.json` (auto £10 / hold £45 / £90 mo / 6
per day, 60 s TTL), `policy_renovation.json` (auto £50 / hold £500 / £1,000 mo / 4 per day, 60 s
TTL), `policy_inr_pot.json` (INR auto ₹500 / hold ₹5,000 / ₹15,000 mo / 4 per day) and
`policy_travel_eur.json` (EUR auto €30 / hold €300 / €1,200 mo / 5 per day, 60 s TTL), this is the
**USD campus pot**: the first policy in US dollars — **the contract checks `currency` against the
policy, so a GBP request is blocked live** (`currency_mismatch`).

## Run (`step20_household11.ts`, `proof/step20_household11_run.log`)

The script is idempotent: it reuses `T3N_AGENT13_DID`, records funding in `.step20_state.json`,
resets the vault (`forget` deleted 8 rows + `set-policy` with `policy_campus_usd.json`) and paces
the calls 4 s apart. After the `s-2` hold is created it waits out the real 60 s TTL (34 s of sleep
on top of nine paced calls) before the owner's first approval attempt.

| Receipt seq | Caller | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Sam | `s-1` canteen food 1,200 ($12) | **ALLOW** | `auto_approve` |
| 2 | Sam | `s-2` university tuition 24,000 ($240) | **HOLD** | `guardian_approval_required` — pending hold, 60 s TTL |
| 3 | Sam | `s-2` + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve) |
| 4 | Sam | `s-2` university tuition 25,000 (different amount) | **BLOCK** | `hold_mismatch` |
| 5 | Sam | `s-3` casino food 3,000 ($30) | **BLOCK** | `merchant_blocked` (casino) |
| 6 | Sam | `s-4` stubhub transport 4,000 ($40) | **BLOCK** | `merchant_not_allowed` |
| 7 | Sam | `s-5` bookstore electronics 4,000 ($40) | **BLOCK** | `category_not_allowed` |
| 8 | Sam | `s-6` hostel housing 30,000 ($300) | **BLOCK** | `amount_above_hold_limit` ($250 ceiling) |
| 9 | Sam | `s-7` metro transport 8,000 **GBP** | **BLOCK** | `currency_mismatch` (a GBP request against the USD pot) |
| — | — | *wait for the 60 s `s-2` hold TTL (34 s sleep on top of 9 paced calls)* | — | — |
| 10 | **owner** | approve `s-2` university tuition 24,000 — **after the TTL expired** | **HOLD** | `guardian_approval_required`, `hold_expired` — even the owner cannot approve an expired hold; it is renewed with a fresh 60 s TTL |
| 11 | owner | approve `s-2` university tuition 24,000 (inside the renewed TTL) | **ALLOW** | `guardian_approved` (ledger +24,000) |
| 12 | Sam | `s-2` replay after approval | **BLOCK** | `duplicate_payment` |
| 13 | Sam | hostel housing 20,000 ($200), **no `payment_id`** | **HOLD** | `guardian_approval_required` — contract **mints `hold-1`** (returned `payment_id` + receipt `payment_id` = `hold-1`) |
| 14 | owner | approve `hold-1` hostel housing 20,000 | **ALLOW** | `guardian_approved` (ledger +20,000 → spent 45,200) |
| — | **owner** | **`set-policy` TIGHT**: `auto_approve_cents` 2,500 → 1,000 ($25 → $10), **no `forget`** | `{policy_set:true}` | no receipt (set-policy does not touch the chain); ledger + chain preserved |
| 15 | Sam | `s-8` canteen food 1,800 ($18) | **HOLD** | `guardian_approval_required` — the tightening is immediate (the same charge was ALLOW at seq 1 under $25) |
| — | **owner** | **`set-policy` LOOSE**: `auto_approve_cents` 1,000 → 4,000 ($10 → $40), **no `forget`** | `{policy_set:true}` | no receipt; **FIRST live loosening**; ledger + chain preserved |
| 16 | Sam | `s-9` canteen food 1,800 ($18 — the charge that just HOLDed at seq 15) | **ALLOW** | `auto_approve` — the loosening is immediate (ledger +1,800 → spent 47,000) |
| 17 | Sam | `s-10` pharmacy food 1,500 ($15) | **ALLOW** | `auto_approve` (ledger +1,500 → spent 48,500; 5th charge today — daily cap now full) |
| 18 | Sam | `s-11` canteen food 900 ($9, under the loose $40 auto) | **BLOCK** | `daily_limit_reached` (cap filled: 5/5) |
| 19 | Sam | `s-12` university tuition 24,000 ($240) | **BLOCK** | `monthly_limit_exceeded` (48,500 + 24,000 > 60,000) |

- Reset `forget` deleted **8** rows (household 10's policy, chain, ledger and 5 executed markers) →
  `set-policy` `{policy_set:true}` (base policy, auto $25).
- After seq 19, owner `status`: `has_policy:true, spent_cents:48500, txn_count:5,
  day_txn_count:5, day:"2026-12-20", month:"2026-12", monthly_remaining_cents:11500,
  policy:{currency:"USD", auto_approve_cents:4000, hold_limit_cents:25000,
  monthly_limit_cents:60000, daily_limit:5, hold_ttl_secs:60, …},
  chain:{seq:19, head:f5822e5b9835e5bedd5b902f1d2ee2ad7f564641197a172a0db3c3e0bf19bfff}}` — the
  stored policy is the loosened one while the ledger (48,500 spent / 5 txns) and chain (seq 19)
  survived all three `set-policy` calls.
- `verifyChain(receipts)` (TS): **19 receipts verified**, head `f5822e5b9835e5be…` — equals
  `status.chain.head`.
- Per caller: **Sam 16 receipts** (seq 1–9, 12, 13, 15, 16, 17, 18, 19 → ALLOW×3, HOLD×4, BLOCK×9),
  **owner 3** (seq 10 HOLD `hold_expired`, seq 11, 14 ALLOW).
- Spend: **4,800 credits** for the recorded delegated run (16 delegated calls × 300). The tenant
  balance path: `9,921,292.57` (step 19 end) → funding `-5,500` → `9,915,792.57` → `9,913,159.14`
  at the end of the run, i.e. **2,633.42 credits** of owner/admin calls (createAgent, the
  delegation update that retired Priya's row, forget, 3 × set-policy, 3 owner checks, status);
  like households 2–10 they are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 delegatees): agents 1, 5–12 + Sam →
  `pausevault::check-payment` v0.1.1; agent 1 → `voicepay::authorize-payment` v0.2.0; household 4's
  Priya row retired to free the slot.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all eleven live contract logs (household 11 via
`parseHousehold11Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **14** (the tenant owner + 13 org-owned agent DIDs: agent 1, agents 4–5, Mum, Dad, Nani, Carer, Builder, Papa, Léa, Sam — plus the historically counted Amma, Rohan and Priya, whose receipts stay pinned though their grants were retired) — 15 provisioned incl. the org |
| Payment checks | **161** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 + 17 household 8 + 18 household 9 + 20 household 10 + 19 household 11 |
| — delegated agent checks | **138** = 13 + 5 + 9 + 11 + 12 + 14 + 16 + 13 (Builder) + 14 (Papa) + 15 (Léa) + 16 (Sam) |
| — owner approvals | **23** = 4 + 1 + 2 + 4 + 4 (household 9) + 5 (household 10) + 3 (household 11) |
| Verdicts | **ALLOW 49 · HOLD 41 · BLOCK 71** |
| Credits consumed | **44,352.01** = 41,400 delegated (138 × 300) + 2,952.01 owner self-calls (household 1 run) |

## Honest limits

- **Agent DIDs, not human user DIDs.** The household-11 identity is an org-owned agent minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`). The second-tenant self-admit probe
  (2026-12-19) returned `email_not_verified` / OTP email provider unavailable (`BLOCKERS.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 11" is a distinct payment-agent DID
  acting on that one sealed vault; each run resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 delegatees; the cap is full
  again after this step (household 4's Priya row was retired to onboard Sam). A further household
  needs a second owner identity or another existing agent's `pausevault` grant retired.
- **Priya's grant is retired, her receipts are not.** Household 4's 11 receipts stay in the proof
  pack and in the traction totals; the agent itself can no longer call `check-payment` (her row was
  the slot freed for Sam). Every reason code she proved is re-proved by later households.
- **`set-policy` has no receipt of its own.** The tightening and the loosening are evidenced by the
  three `set-policy` replies (`{policy_set:true}`), the final `status` (policy.auto_approve_cents
  4000 with the ledger at spent 48,500 / 5 txns and chain seq 19), and receipts 1 vs 15 vs 16: the
  $18 canteen charge is HOLD under the tight band and ALLOW (auto_approve) under the loosened band,
  with no `forget` between.
- **Owner self-calls are not added to the traction credit figure.** Household 11's owner/admin calls
  (2,633.42 credits observed, including the 5,500 funding) are excluded from the 2,952.01 owner
  figure, the same convention as households 2–10; its 3 owner call receipts (including the refused
  expired-hold approval) are counted in the receipt totals.
- **The hold TTL is 60 s and was genuinely waited out** (34 s sleep after 9 paced calls ≈ 68 s since
  hold creation). The renewed hold was then owner-approved ~4 s later, inside its fresh TTL.
- **The run sits in one UTC day** (`day:"2026-12-20"`, started 08:05 UTC); the contract's daily
  count compares `ledger.day == today` on the cluster's UTC clock.
