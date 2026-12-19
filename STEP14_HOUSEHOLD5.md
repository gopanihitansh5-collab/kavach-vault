# Step 14 — fifth household agent DID (Kavach Guard — Grandad, elder scam-shield) on T3N testnet

Date: 2026-12-19 (UTC; run at 2026-12-19T03:08:55Z). Testnet only. No secrets in this file.

**Status: live and proven** (`HOUSEHOLD5: ALL OK`). A fifth org-owned agent identity was created
under **Kavach Labs**, funded from the tenant balance, granted `pausevault::check-payment` v0.1.1
only, given its own **elder scam-shield policy** (`contract/examples/policy_senior.json`) — a tight
auto-approve band, a six-merchant allowlist and four scam-typical blocked merchants — and ran
**twelve** delegated checks against contract 1315. That is a sixth active DID consuming T3N credits
and the first run to block **two distinct scam merchants** (`gift-cards`, `tech-support`) in the
same policy.

## Identities

| Thing | Value |
|---|---|
| Agent 5 (household 5) | `did:t3n:8e80c680944d7e674bf6bb9994982d524e39a533` — **Kavach Guard — Grandad** (keyId `05123fa040143e9e`; key in `~/.hermes/secrets/t3n_runtime.env`, never in the repo) |
| Parent org | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Agent 5 funding | **3,500** credits from the tenant balance (ledger seq 36544) |
| Delegation | agent 5 → `pausevault::check-payment` v0.1.1 only (same owner delegation doc as agents 1–4) |
| Contract | `z:6ec29eeb…32ed:pausevault` 0.1.1, contract_id **1315** |

Created with `t3n.createAgent(orgDid, "Kavach Guard — Grandad")` — an org-owned **agent** DID, not a
human user DID onboarded through `addOrganisationMember` (that path is still blocked at the
verified-email directory gate; see `STEP11_ONBOARDING_ATTEMPT.md`).

## Elder scam-shield policy (`contract/examples/policy_senior.json`)

```json
{
  "currency": "GBP",
  "auto_approve_cents": 800,
  "hold_limit_cents": 5000,
  "monthly_limit_cents": 20000,
  "allowed_categories": ["groceries", "transport", "health", "bills"],
  "allowed_merchants": ["tesco", "sainsburys", "boots", "post-office", "tfl", "british-gas"],
  "blocked_merchants": ["gift-cards", "tech-support", "prize-draw", "crypto-exchange"],
  "daily_limit": 4,
  "hold_ttl_secs": 86400
}
```

The story: an older parent's card operated by a voice/AI agent. Everyday essentials (up to £8)
auto-approve; anything up to £50 needs the guardian; **gift-cards, tech-support, prize-draw and
crypto-exchange are blocked outright** (the classic phone-scam payout rails); anything not on the
six-merchant allowlist or outside the four categories is blocked; and at most four payments a day.
Compared to `policy.json` (auto £15 / hold £50 / £250 mo / 5 per day), `policy_teen.json` (auto £5 /
hold £15 / £40 mo / 3 per day) and `policy_student.json` (auto £10 / hold £40 / £120 mo / 3 per day,
60 s hold TTL), this is the tightest auto band and the largest blocked-merchant list (four).

## Run (`step14_household5.ts`, `proof/step14_household5_run.log`)

The script is idempotent: it reuses an existing `T3N_AGENT5_DID`, records funding in
`.step14_state.json`, resets the vault (`forget` + `set-policy` with `policy_senior.json`), then
paces twelve delegated `check-payment` calls 4 s apart as agent 5.

| Receipt seq | Payment | Verdict | Reasons |
|---|---|---|---|
| 1 | `h5-1` tesco groceries 650 | **ALLOW** | `auto_approve` (executed; ledger 650) |
| 2 | `h5-2` boots health 1,450 | **HOLD** | `guardian_approval_required` (pending hold created, TTL 24 h) |
| 3 | `h5-2` with `guardian_approved:true` (agent 5) | **HOLD** | `guardian_approval_required`, `approval_requires_owner` |
| 4 | `h5-3` gift-cards bills 2,000 | **BLOCK** | `merchant_blocked` (gift-card scam rail) |
| 5 | `h5-4` tech-support bills 3,000 | **BLOCK** | `merchant_blocked` (remote-access scam rail) |
| 6 | `h5-5` cornershop groceries 400 | **BLOCK** | `merchant_not_allowed` (not on the allowlist) |
| 7 | `h5-6` tesco lottery 700 | **BLOCK** | `category_not_allowed` (policy allows groceries/transport/health/bills) |
| 8 | `h5-7` tesco groceries 6,000 | **BLOCK** | `amount_above_hold_limit` (limit £50) |
| 9 | `h5-8` post-office bills 750 | **ALLOW** | `auto_approve` (txn 2 of 4 today) |
| 10 | `h5-9` tfl transport 450 | **ALLOW** | `auto_approve` (txn 3 of 4 today) |
| 11 | `h5-10` sainsburys groceries 700 | **ALLOW** | `auto_approve` (txn 4 of 4 today) |
| 12 | `h5-11` tesco groceries 500 | **BLOCK** | `daily_limit_reached` |

- Reset `forget` deleted **7** rows (household 4's policy, chain, ledger, executed markers and the
  pending `h4-3` hold) → `set-policy` `{policy_set:true}`.
- After seq 12, owner `status`: `has_policy:true, spent_cents:2550, txn_count:4, day_txn_count:4,
  monthly_remaining_cents:17450, chain:{seq:12, head:aac247a08b81ba7b063ec0a464516a1e5f4a5fb76d3dd483d3b0f3d190a2d528}}`.
- `verifyChain(receipts)` (TS): **12 receipts verified**, head `aac247a08b81…` — equals
  `status.chain.head`.
- Spend: **3,600 credits** for the recorded run (12 delegated calls × 300). The tenant balance path
  `9,971,289.99 → 9,967,789.99` (after the 3,500 funding transfer) `→ 9,966,717.83` (after owner
  `forget` / `set-policy` / `status` and the delegation update: 1,072.16 credits).
- Delegation after the grant (9 rows): agents 1–5 → `pausevault::check-payment` v0.1.1;
  tenant + agent 1 → `voicepay::authorize-payment`; org → `user/contracts` profile reads.

## Traction impact (regenerated `proof/traction.json`)

`npm run traction` now reads all five live contract logs:

| Metric | Value |
|---|---|
| Unique DIDs with activity | **6** (tenant owner, agent 1, agent 2, agent 3, agent 4, agent 5) — 7 provisioned incl. the org |
| Payment checks | **54** = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 |
| — delegated agent checks | **50** = 13 (agent 1) + 5 (agent 2) + 9 (agent 3) + 11 (agent 4) + 12 (agent 5) |
| — owner approvals | **4** |
| Verdicts | **ALLOW 17 · HOLD 14 · BLOCK 23** |
| Credits consumed | **17,952.01** = 15,000 delegated (50 × 300) + 2,952.01 owner self-calls |

## Honest limits

- **Agent DID, not a human user DID.** `createAgent` mints an org-owned agent with its own key;
  a household member's personal user DID still requires a verified-email T3N account and the
  `addOrganisationMember` + `fundAgent` onboarding path (`STEP9_ONBOARDING.md`), whose one live
  attempt was refused (`STEP11_ONBOARDING_ATTEMPT.md`).
- **All five households share one tenant vault.** `pausevault` keys the policy, chain and ledger by
  the calling user DID (the guardian tenant), so the "household" is a distinct payment-agent DID
  acting under that household's sealed policy; each run resets the vault to that household's policy.
- **One pending hold remains** (`h5-2` boots health £14.50, the agent self-approve attempt left it
  pending) — the owner `approveHold` path is proven in the app smoke (`STEP8_APP.md`) and the
  household-1 scenario (`step7_invoke.ts`).
- **Recorded clean run = 12 receipts / 3,600 credits**; the owner reset/status calls (1,072.16
  credits) are observed in the balance path but, like household 2/3/4's owner calls, are not added
  to the 2,952.01 owner figure in `/traction` (that figure is the recorded step-7 balance path).
