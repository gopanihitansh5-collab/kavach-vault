# Step 16 — household 7: Nani's care pot — TWO agents (Kavach Guard — Nani + Kavach Guard — Carer) with a 60 s hold TTL on T3N testnet

Date: 2026-12-19 (UTC; run at 2026-12-19T15:12:10Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD7: ALL OK`). Two more org-owned agent identities were created
under **Kavach Labs**, each funded 3,000 credits from the tenant balance, each granted
`pausevault::check-payment` v0.1.1 only, and both made to act under **one shared care-pot policy**
(`contract/examples/policy_care.json`, 60 s hold TTL) and **one shared ledger**. Eighteen
delegated/evaluated checks ran against contract 1315 — alternating Nani's own voice agent and her
home carer's agent — including the **first live proof of an auto-minted hold id** (`hold-1`: the
request carried no `payment_id`), a delegated self-approve refusal on that minted hold, the owner
approving `hold-1`, and a real **60 s hold expiry → renewal → owner approval** cycle on `n-4`.

## Identities

| Thing | Value |
|---|---|
| Agent 8 (household 7) | `did:t3n:2501f4c6977de6bdc7754a342a44bb9ddcb39d0b` — **Kavach Guard — Nani** (keyId `c29807f6669014a8`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Agent 9 (household 7) | `did:t3n:c273dd4cde2d9d7e33354ba0df334f7d81efe403` — **Kavach Guard — Carer** (keyId `cb1ec7932715a2ff`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Funding | **3,000** credits to each agent from the tenant balance (ledger seq 37965 Nani, 37966 Carer) |
| Delegation | Nani and Carer → `pausevault::check-payment` v0.1.1 only (11 grant rows after this step, **10 delegatees** — the platform maximum) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Nani")` and
`t3n.createAgent(orgDid, "Kavach Guard — Carer")` — org-owned **agent** DIDs, not human user DIDs
(that path is still blocked at the verified-email directory gate; `STEP11_ONBOARDING_ATTEMPT.md`).

## Platform finding — member delegation caps delegatees at 10

The first attempt created and funded both agents, granted Nani (the 10th delegatee), then the
Carer grant was refused by the platform:

```
RPC Error: Member delegation validation failed: delegatees exceeds maximum of 10 entries
```

The delegation document already held 10 delegatees: agents 1–7, the tenant (its own
`voicepay::authorize-payment` self-grant) and the org (`user/contracts` `get-profile` +
`get-profile-fields-name-only` — two rows from onboarding). To stay under the cap the script's
`ensureGrants()` **retired the two org profile-read rows** (the vault flows never call
`user/contracts`) and then granted Carer. The run log records
`retired 2 org profile-read grant row(s) to stay under the 10-delegatee cap` and the resulting
11 rows:

- agents 1–9 → `pausevault::check-payment` v0.1.1 (9 rows);
- tenant + agent 1 → `voicepay::authorize-payment` (2 rows, kept from onboarding).

No household-1–6 grant was touched: the vault grants of the earlier agents remain valid.
**Consequence for scaling:** a single owner's delegation document can authorise at most 10
delegatees; households 8+ would need either a second owner identity (a new tenant) or the org to own
the vault. This is a real T3N platform limit discovered by running the flow instead of assuming it.

## Care-pot policy (`contract/examples/policy_care.json`)

```json
{
  "currency": "GBP",
  "auto_approve_cents": 1000,
  "hold_limit_cents": 4500,
  "monthly_limit_cents": 9000,
  "allowed_categories": ["groceries", "pharmacy", "transport", "care", "utilities"],
  "allowed_merchants": ["tesco", "boots", "pharmacy2u", "tfl", "helping-hands", "octopus-energy"],
  "blocked_merchants": ["gift-cards", "crypto-exchange", "bet365"],
  "daily_limit": 6,
  "hold_ttl_secs": 60
}
```

The story: Nani, 78, lives at home with a paid carer. Her daughter (the guardian owner) sets a
**£90/month care pot**; Nani's voice agent and the carer's agent both draw on it. Everyday care
essentials up to £10 auto-approve; £10–£45 needs the guardian; £45 is the single-payment ceiling;
**6 payments a day and £90 a month are caps shared by both agents**; `gift-cards`,
`crypto-exchange` and `bet365` are blocked outright; both agents are restricted to the
six-merchant allowlist (tesco, boots, pharmacy2u, tfl, helping-hands, octopus-energy); a pending
hold expires after **60 seconds** unless the guardian approves it.

Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day), `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s TTL), `policy_senior.json` (auto £8 / hold £50 / £200 mo / 4 per day) and `policy_family.json`
(auto £12 / hold £50 / £120 mo / 8 per day), this is the **care pot**: a tighter auto band, a
£90 monthly cap, six payments a day, a 60 s hold TTL and a new empty-`payment_id` hold flow.

## Run (`step16_household7.ts`, `proof/step16_household7_run.log`)

The script is idempotent: it reuses existing `T3N_AGENT8_DID` / `T3N_AGENT9_DID`, records funding in
`.step16_state.json`, resets the vault (`forget` + `set-policy` with `policy_care.json`), then paces
eighteen calls 4 s apart, alternating Nani and Carer across one shared chain. After the `n-4` hold is
created it waits for the real 60 s TTL to elapse (~43 s of sleep on top of the five calls in between).

| Receipt seq | Agent | Payment | Verdict | Reasons |
|---|---|---|---|---|
| 1 | Nani | `n-1` tesco groceries 850 | **ALLOW** | `auto_approve` |
| 2 | Carer | pharmacy2u pharmacy 1,200, **no `payment_id`** | **HOLD** | `guardian_approval_required` — contract **mints `hold-1`** (returned `payment_id` + receipt `payment_id` = `hold-1`) |
| 3 | Nani | `hold-1` same details + `guardian_approved:true` | **HOLD** | `guardian_approval_required`, `approval_requires_owner` (a delegated agent cannot self-approve, even via the minted id) |
| 4 | owner | approve `hold-1` pharmacy2u pharmacy 1,200 | **ALLOW** | `guardian_approved` (owner self-call; ledger +1,200) |
| 5 | Nani | `hold-1` replay after approval | **BLOCK** | `duplicate_payment` |
| 6 | Carer | `n-3` tesco groceries 950 | **ALLOW** | `auto_approve` |
| 7 | Nani | `n-4` helping-hands care 3,200 | **HOLD** | `guardian_approval_required` (pending hold, TTL 60 s) |
| 8 | Carer | `n-4` same id, amount 3,300 | **BLOCK** | `hold_mismatch` (the carer cannot bump a pending hold) |
| 9 | Carer | `n-5` gift-cards care 1,000 | **BLOCK** | `merchant_blocked` |
| 10 | Nani | `n-6` amazon pharmacy 1,500 | **BLOCK** | `merchant_not_allowed` (not in the allowlist) |
| 11 | Carer | `n-7` boots cosmetics 900 | **BLOCK** | `category_not_allowed` |
| 12 | Nani | `n-8` helping-hands care 5,000 | **BLOCK** | `amount_above_hold_limit` (hold limit £45) |
| — | — | *wait for the 60 s `n-4` hold TTL (43 s sleep on top of 5 paced calls)* | — | — |
| 13 | Nani | `n-4` re-check after TTL | **HOLD** | `guardian_approval_required`, `hold_expired` (hold renewed with a fresh 60 s TTL) |
| 14 | owner | approve `n-4` helping-hands care 3,200 | **ALLOW** | `guardian_approved` (ledger +3,200) |
| 15 | Carer | `n-9` tfl transport 700 | **ALLOW** | `auto_approve` |
| 16 | Nani | `n-10` boots pharmacy 1,000 (6th charge today) | **ALLOW** | `auto_approve` — fills the shared daily cap |
| 17 | Carer | `n-11` octopus-energy utilities 900 | **BLOCK** | `daily_limit_reached` (cap filled by both agents) |
| 18 | Nani | `n-12` boots pharmacy 2,000 | **BLOCK** | `monthly_limit_exceeded` (shared £90 pot: 7,900 + 2,000 > 9,000) |

- Reset `forget` deleted **11** rows (household 6's policy, chain, ledger and 8 executed markers) →
  `set-policy` `{policy_set:true}`.
- After seq 18, owner `status`: `has_policy:true, spent_cents:7900, txn_count:6, day_txn_count:6,
  monthly_remaining_cents:1100, chain:{seq:18, head:bc54b978b4e2da714ae49b520549706b73e8e052156667f8e93fe98b5986d312}}`.
- `verifyChain(receipts)` (TS): **18 receipts verified**, head `bc54b978b4e2da71…` — equals
  `status.chain.head`.
- Per agent: **Nani 9 receipts** (seq 1, 3, 5, 7, 10, 12, 13, 16, 18 → ALLOW×2, HOLD×3, BLOCK×4),
  **Carer 7 receipts** (seq 2, 6, 8, 9, 11, 15, 17 → ALLOW×2, HOLD×1, BLOCK×4), owner 2 (seq 4, 14).
- Spend: **4,800 credits** for the recorded delegated run (16 delegated calls × 300). Tenant balance
  path: `9,958,533.45` (after household 6) → the first (refused) attempt created the two agents and
  funded them `-6,000` plus the Nani grant → `9,951,769.718264` at the start of the recorded run →
  `9,949,536.510939` at the end (`2,233.21` for the second delegation update, `forget`, `set-policy`,
  two owner approvals and `status`). Admin/owner calls besides the funding transfer total **2,996.94
  credits** and, like households 2–6, are not added to the recorded owner figure.
- Delegation after the grants (11 rows, 10 delegatees): agents 1–9 → `pausevault::check-payment`
  v0.1.1; tenant + agent 1 → `voicepay::authorize-payment`; the org's `user/contracts` profile-read
  rows were retired for the 10-delegatee cap.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all seven live contract logs (household 7 via `parseHousehold7Log`):

| Metric | Value |
|---|---|
| Unique DIDs with activity | **10** (tenant owner, agent 1, agents 2–5, Mum, Dad, Nani, Carer) — 11 provisioned incl. the org |
| Payment checks | **87** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 + 18 household 7 (9 Nani + 7 Carer + 2 owner) |
| — delegated agent checks | **80** = 13 (agent 1) + 5 + 9 + 11 + 12 + 14 (household 6, two agents) + 16 (household 7, two agents) |
| — owner approvals | **7** = 4 (household 1) + 1 (household 6) + 2 (household 7) |
| Verdicts | **ALLOW 31 · HOLD 20 · BLOCK 36** |
| Credits consumed | **26,952.01** = 24,000 delegated (80 × 300) + 2,952.01 owner self-calls |

## Honest limits

- **Agent DIDs, not human user DIDs.** Both household-7 identities are org-owned agents minted with
  `createAgent`; a household member's personal user DID still requires a verified-email T3N account
  and the `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one
  live attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **One vault, keyed by the guardian tenant.** `pausevault` stores one policy, one chain and one
  ledger for the calling user DID (the tenant), so "household 7" is two distinct payment-agent DIDs
  sharing that one sealed vault — the shared cap is real because the state is shared. Each run
  resets the vault to that household's policy.
- **Delegation cap.** The member-delegation document accepts at most 10 delegatees; the org
  profile-read grants were retired to onboard Carer. The live refusal message is quoted above; the
  run log shows the 2-row retirement and the 11 resulting rows.
- **Owner self-calls are not added to the traction credit figure.** Household 7's owner/admin calls
  (2,996.94 credits observed in the tenant balance path, including the 2 `createAgent` + 2
  delegation-update calls of both attempts) are excluded from the 2,952.01 owner figure, the same
  convention as households 2–6; its 2 owner approval receipts are counted in the receipt totals.
- **The hold TTL is 60 s and was genuinely waited out** (43 s sleep after 5 paced calls ≈ 65 s since
  hold creation); the renewal and the owner approval happened ~4 s apart.
