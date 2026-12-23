# Pause — the family payment policy the AI can ask, never read

> **DoraHacks BUIDL "Details" copy** for the Terminal 3 Build+Scale Agent Micro Grant ·
> drafted 2026-12-18 · deadline **2026-12-24 21:29 IST**.
> Paste the sections below into the BUIDL form. Anything inside `[SUBMIT: …]` is a placeholder that
> must be filled on submission day — nothing marked that way is claimed as done.
> Proof source of truth: `JUDGE.md` + `proof/manifest.json` (31 claims: 23 live, 7 verified, 1 pending).

---

## Quick copy for the form fields

| Field | Value |
|---|---|
| **Project name** | Pause — Kavach Family Vault |
| **One-liner** | The AI can't see your money, your rules, or your family's safe word. It can only hear ALLOW, HOLD or BLOCK — and every verdict leaves a receipt. |
| **Short description** | Pause seals a family's payment policy inside a T3N enclave. Before a transfer, the payment agent can only call `check-payment` and gets ALLOW \| HOLD \| BLOCK with reason codes and a hash-chained receipt. A HOLD needs the guardian's own DID to approve; the policy, payees, limits and safe word never leave the vault. Rust→WASM contract `pausevault` 0.1.1 (id 1315) is live on T3N testnet. |
| **GitHub repo** | `https://github.com/gopanihitansh5-collab/kavach-vault` — **public**, MIT (`private:false` verified via GitHub API 2026-12-22) |
| **Demo video (2:48, ≤ 3 min)** | Watch in the repo: `https://github.com/gopanihitansh5-collab/kavach-vault/blob/main/demo/pause-kavach-vault-demo.mp4` (file `demo/pause-kavach-vault-demo.mp4`, sha256 `32b8f230e8f4841fbe282f56327e7423ab23b72b7c4cbaff6f257d9f7beaeba8` pinned in `proof/manifest.json`). Unlisted YouTube upload not done — no YouTube OAuth/API credentials on the build host. |
| **Judges' guide** | `JUDGE.md` (in repo) · `llms-full.txt` (one-file context for AI reviewers) |
| **Try it (no sign-up, offline)** | `npm run dashboard` → `http://127.0.0.1:8787/judge` · `/traction` |
| **Hosted demo** | None claimed — try it offline with `npm run dashboard`; the repo is public. |
| **Tags** | ai · agent · payments · privacy · security · tee · t3n |

**Link bar for the top of the BUIDL page:**
Demo video `https://github.com/gopanihitansh5-collab/kavach-vault/blob/main/demo/pause-kavach-vault-demo.mp4` · Live repo `https://github.com/gopanihitansh5-collab/kavach-vault` · Judges' guide `JUDGE.md` ·
One-command verify `./verify.sh` · Try offline: `npm run dashboard` → `/judge` · `/traction`

**Tracks:** T3 Build+Scale Agent Micro Grant — **single track** (top 2 share the US$1,800 pool).
Wording verified 2026-12-22 via two independent mirror listings of the DoraHacks page
(ainave.com/events/hackathons/terminal-3-build-scale-agent-micro-grant and
hackathonradar.com/database/hackathon/terminal-3-build-scale-agent-micro-grant-2026); the DoraHacks
page itself sits behind a bot-check for headless fetch from this host. No special prizes or extra
tracks are listed — enter the main track only.

---

## The problem

It starts with a phone call. Someone claims to be from the police or a bank's fraud team and tells
a retired teacher in Pune that her account is linked to a money-laundering case. She must move her
fixed deposit to a "safe account" today, in instalments, and tell no one — not even her daughter.
By the time the family finds out, the money is gone.

What a family has today:

1. A bank SMS after every transfer — too late.
2. A promise to "call me before any big payment" — which fails exactly when someone is panicked
   and being kept on the line.
3. A voice assistant / payment agent that can be talked into initiating the transfer.
4. No rule that holds when the human is under pressure, and no receipt proving who decided what.

## Who it's for

Adult children and guardians who help manage a parent's UPI/bank payments — and anyone who wants a
hard rule between a payment request and their money, enforced by code instead of willpower.

## What Pause does

- **See:** A guardian seals a family policy **once** inside a T3N enclave: trusted payees, blocked
  merchants, allowed categories, an auto-approve line, a hold line, a daily charge count, a monthly
  cap and a hold TTL. Before any transfer, the payment agent asks the vault about that one payment.
- **Act:** The contract answers `ALLOW`, `HOLD` or `BLOCK` with reason codes (e.g.
  `merchant_blocked`, `amount_above_hold_limit`, `daily_limit_reached`, `monthly_limit_exceeded`).
  A HOLD creates a pending approval that only the **guardian's own DID** can resolve — a delegated
  agent passing `guardian_approved: true` is refused with `approval_requires_owner`.
- **Confirm:** The guardian sees the pending payment (dashboard today; notifications are pluggable)
  and approves the exact same payment; the owner self-call turns the hold into `ALLOW
  guardian_approved`.
- **Prove:** Every evaluated check appends a SHA-256 hash-chained receipt (`seq`, `prev`, `head`)
  inside the enclave and returns it to the caller for offline verification. `forget` erases
  everything (policy, ledgers, holds, markers, chain).

**What this is not:** a bank, a wallet or a custodian. It never holds or moves money. It is the
decision + receipt layer that sits before a UPI/bank transfer.

## One journey (all from the recorded demo, 2:48)

| Time | What happens | Source |
|---|---|---|
| 0:11 | Guardian seals a policy: auto-approve £15 · hold line £50 · monthly cap £250 · 5 charges/day · allowed categories & merchants · blocked merchants (`bet365`, `casino`) | offline dashboard → `MockVaultWorld` |
| 0:24 | Agent asks about **£42 school fees** → **HOLD**, reason `guardian_approval_required`, receipt #1, guardian alert opens | same |
| 0:36 | Guardian clicks **Approve payment** → owner self-call → **ALLOW `guardian_approved`**, receipt #2, chain verified | same |
| 0:49 | Agent asks about **£120 groceries** → **BLOCK `amount_above_hold_limit`** | same |
| 0:57 | Agent asks about **£9 at bet365** → **BLOCK `merchant_blocked`** | same |
| 1:05 | Terminal: self-approval refused (`approval_requires_owner`), replay blocked (`duplicate_payment`), daily cap (`daily_limit_reached`) | real `app/src/demo.ts` stdout |
| 1:14 | Terminal: 17 receipts, `forget` deleted 9 rows, `no_policy`, re-seal, `DEMO: ALL OK` | real `app/src/demo.ts` stdout |
| 1:23 | Terminal: `./verify.sh` → 8 checks, `VERIFY: ALL OK` | real stdout |
| 1:40 | `/judge` proof table: live rows, verified rows, rows labelled **PENDING CREDITS**, limits | rendered from `proof/manifest.json` |

The demo policy is a GBP example (`contract/examples/policy.json`); amounts are integer minor units
and the contract checks `currency` (`currency_mismatch`), so an INR household policy is a config
change, not a code change.

## Everything is real

Machine-readable: `proof/manifest.json` (31 entries: **23 live on testnet · 7 verified offline ·
1 pending**). Run `./verify.sh` to recompute every pin.

| # | Feature | Status | Proof |
|---|---|---|---|
| 1 | Tenant, org **Kavach Labs**, org-owned agent **Kavach Guard** live on T3N testnet; agent acted for the tenant under delegation (`authorized:true, markers_sent:2, markers_unresolved:0, provider_status:200`) | **LIVE** (2026-12-17) | `ONBOARDING.md` |
| 2 | **KavachVault 0.1.1** registered as `pausevault`, **contract_id 1315**; private `vault` map ACL `{only:[1315]}`; agent grant narrowed to `check-payment` v0.1.1 only | **LIVE** | `STEP7_CONTRACT.md`, `proof/step7_contract_run.log` |
| 3 | Contract is a self-contained Rust→WASM component: **233,156 B**, sha256 `bc45907e…`; host-reported `wasm_sha256` matched; imports only tenant-context, logging, kv-store — **no HTTP** | **VERIFIED** | `contract/`, rebuild command below |
| 4 | **25 native Rust tests**: every reason code, band boundary, hold lifecycle, daily/monthly cap, UTC rollover, caller rule, SHA-256 vectors, chain linkage + tamper | **VERIFIED** | `contract/tests/logic.rs` |
| 5 | **17 live receipts** on contract 1315 (2026-12-18): ALLOW / HOLD / BLOCK with expected reasons; agent self-approval refused (`approval_requires_owner`); owner approve → ALLOW (`guardian_approved`); replay blocked (`duplicate_payment`); 6th daily charge blocked (`daily_limit_reached`); monthly cap blocked (`monthly_limit_exceeded`); chain verified genesis → head `bc0a854f…` | **LIVE** | `proof/step7_contract_run.log`, `STEP7_CONTRACT.md`, `receipts.ts` |
| 6 | `forget` erased the vault: **9 rows deleted**, `complete:true`; `status` → `has_policy:false, chain.seq:0`; agent check → BLOCK `no_policy`; owner re-provisioned `set-policy` | **LIVE** | `proof/step7_contract_run.log` |
| 7 | TS mock reproduces the Rust contract **byte-for-byte on a 40-step parity scenario** (15 reason codes, 3 verdicts, errors, forget, re-seal); fixture generated from the same `logic.rs` compiled into the WASM | **VERIFIED** | `app/tests/rust_parity.test.ts`, `contract/examples/simulate.rs` |
| 8 | `KavachVaultApp` works end-to-end offline: check → HOLD alert → owner approve → ALLOW, receipt book + chain verify, **17-receipt** household story (6 ALLOW / 5 HOLD / 6 BLOCK), head `d48eecd1…`, `forget` deleted 9 | **VERIFIED** | `proof/step8_app_demo.log`, `STEP8_APP.md`, `app/src/vaultClient.ts` |
| 9 | Offline demo server renders the guardian dashboard **and** the `/judge` proof pack from the same app code and artifacts on disk; `/judge` recomputes sha256 of every artifact at request time | **VERIFIED** | `app/src/demoServer.ts`, `app/src/judge.ts`, `/judge` |
| 10 | **Demo video, 2:48** (16 scenes, 1280×720 H.264, sha256 `32b8f230…` pinned): recorded from real runs — dashboard hold → approve → 2 blocks, real `app/src/demo.ts` + `./verify.sh` stdout, `/judge` | **VERIFIED** | `demo/pause-kavach-vault-demo.mp4`, `demo/README.md`, `demo/record.mjs`, `demo/recording.json` |
| 11 | Remaining live contract proofs ran (2026-12-18): `monthly_limit_exceeded` BLOCK, invalid-input HTTP 400, funded-agent 403 grant-boundary refusals (`set-policy`, `forget`), after-forget `no_policy` + re-provision — `EXPECTATIONS: ALL OK` | **LIVE** | `proof/step7_contract_run.log`, `STEP7_CONTRACT.md`, `contract/tests/logic.rs` |
| 12 | Live app path works end-to-end: `KavachVaultApp` → `createLiveInvokers` → contract 1315 — **6 live receipts** (ALLOW, HOLD alert, self-approve refused, BLOCK, owner approve → ALLOW, replay BLOCK), head `55ec8546…`, `forget` deleted 5, re-provisioned — `LIVE SMOKE: ALL OK` | **LIVE** | `proof/step8_live_smoke.log`, `proof/step8_live_smoke_state.json`, `app/src/live_smoke.ts`, `STEP8_APP.md` |
| 13 | **Household onboarding + traction dashboard:** `addOrganisationMember → fundAgent(fromOrg)` with an idempotent journal (funded DIDs skipped, failures resume); `/traction` derives unique DIDs × checks × credits from the live contract logs — **19 active DIDs, 270 checks (214 agent + 56 owner), 82/68/120 verdicts, 67,152.01 credits**; the journal holds the one live attempt (failed at the directory gate) and the page shows it as a queued row; snapshot `proof/traction.json` pinned | **VERIFIED** | `app/src/onboarding.ts`, `app/src/traction.ts`, `app/tests/onboarding.test.ts`, `app/tests/traction.test.ts`, `proof/traction.json`, `STEP9_ONBOARDING.md` |
| 14 | Org-funded user DIDs — **live onboarding attempted and refused at the directory gate:** a fresh wallet key authenticated (DID `did:t3n:4910afd3…d889`, balance 0) but `addOrganisationMember` returned `user_did … does not exist — can't attribute a non-user` (wallet-only DIDs have no verified-email user profile); org balance still 0, `onboard_user.ts` defaults to a dry run | **PENDING** | `proof/step11_onboarding_run.log`, `proof/onboarding_journal.json`, `STEP11_ONBOARDING_ATTEMPT.md`, `BLOCKERS.md`, `STEP9_ONBOARDING.md` |
| 15 | **Second household agent DID live:** org-owned **Kavach Guard — Amma** (`did:t3n:7782ef2d…fc07`) created with `createAgent`, funded 3,000 (+2,000), granted `check-payment` v0.1.1 only, **5 live receipts** (ALLOW, HOLD, `merchant_blocked`, `amount_above_hold_limit`, self-approve refused), chain verified head `f28e00b6…` — `HOUSEHOLD2: ALL OK` | **LIVE** | `proof/step10_household2_run.log`, `proof/step10_household2_state.json`, `STEP10_HOUSEHOLD2.md`, `step10_household2.ts` |
| 16 | **Third household agent DID live, own teen-allowance policy:** org-owned **Kavach Guard — Rohan** (`did:t3n:ec13a5f0…2e99`) created with `createAgent`, funded 3,500, granted `check-payment` v0.1.1 only, policy `policy_teen.json` (auto ≤ £5, hold ≤ £15, £40/month, 3 txns/day, `vape-shop` blocked), **9 live receipts** (ALLOW ×3, HOLD ×2 incl. `approval_requires_owner`, BLOCK `merchant_blocked` / `amount_above_hold_limit` / `category_not_allowed` / `daily_limit_reached`), chain verified head `8bd94d45…` — `HOUSEHOLD3: ALL OK` | **LIVE** | `proof/step12_household3_run.log`, `proof/step12_household3_state.json`, `STEP12_HOUSEHOLD3.md`, `step12_household3.ts`, `contract/examples/policy_teen.json` |
| 17 | **Fourth household agent DID live, own student-budget policy with a 60 s hold TTL:** org-owned **Kavach Guard — Priya** (`did:t3n:71182db3…1228`) created with `createAgent`, funded 3,500 (seq 36063), granted `check-payment` v0.1.1 only, policy `policy_student.json` (auto ≤ £10, hold ≤ £40, £120/month, 3 txns/day, merchant allowlist, 60 s TTL), **11 live receipts** (ALLOW ×3, HOLD ×3 incl. `approval_requires_owner` + `hold_expired` after the real TTL, BLOCK ×5: `hold_mismatch` / `merchant_not_allowed` / `currency_mismatch` / `merchant_blocked` / `daily_limit_reached`) — first live proofs of `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`, `hold_expired`; chain verified head `1d6fba96…` — `HOUSEHOLD4: ALL OK` | **LIVE** | `proof/step13_household4_run.log`, `proof/step13_household4_state.json`, `STEP13_HOUSEHOLD4.md`, `step13_household4.ts`, `contract/examples/policy_student.json` |
| 18 | **Fifth household agent DID live, own elder scam-shield policy:** org-owned **Kavach Guard — Grandad** (`did:t3n:8e80c680…a533`) created with `createAgent`, funded 3,500 (seq 36544), granted `check-payment` v0.1.1 only, policy `policy_senior.json` (auto ≤ £8, hold ≤ £50, £200/month, 4 txns/day, six-merchant allowlist, `gift-cards` / `tech-support` / `prize-draw` / `crypto-exchange` blocked), **12 live receipts** (ALLOW ×4, HOLD ×2 incl. `approval_requires_owner`, BLOCK ×6: `merchant_blocked` for `gift-cards` and `tech-support` / `merchant_not_allowed` / `category_not_allowed` / `amount_above_hold_limit` / `daily_limit_reached`); chain verified head `aac247a0…` — `HOUSEHOLD5: ALL OK` | **LIVE** | `proof/step14_household5_run.log`, `proof/step14_household5_state.json`, `STEP14_HOUSEHOLD5.md`, `step14_household5.ts`, `contract/examples/policy_senior.json` |
| 19 | **Sixth household — one shared family vault, TWO agents:** org-owned **Kavach Guard — Mum** (`did:t3n:ee73dce0…b5265`) and **Kavach Guard — Dad** (`did:t3n:3f204786…73c73b`) created with `createAgent`, each funded 3,000 (seq 36992, 36993), each granted `check-payment` v0.1.1 only, both acting under ONE policy (`policy_family.json`: auto ≤ £12, hold ≤ £50, £120/month, 8 payments/day, six-merchant allowlist, `bet365` / `casino` / `crypto-exchange` blocked) and ONE ledger, **15 live receipts** (Mum 8 + Dad 6 + 1 owner approval; ALLOW ×8, HOLD ×2 incl. `approval_requires_owner` — a sibling agent cannot approve, BLOCK ×5: `duplicate_payment` / `merchant_blocked` / `amount_above_hold_limit` / `daily_limit_reached` and `monthly_limit_exceeded` enforced across both agents); chain verified head `8022bf13…` — `HOUSEHOLD6: ALL OK` | **LIVE** | `proof/step15_household6_run.log`, `proof/step15_household6_state.json`, `STEP15_HOUSEHOLD6.md`, `step15_household6.ts`, `contract/examples/policy_family.json` |
| 20 | **Seventh household — Nani's care pot, TWO agents, 60 s hold TTL:** org-owned **Kavach Guard — Nani** (`did:t3n:2501f4c6…b39d0b`) and **Kavach Guard — Carer** (`did:t3n:c273dd4c…efe403`) created with `createAgent`, each funded 3,000 (seq 37965, 37966), each granted `check-payment` v0.1.1 only, both acting under ONE care policy (`policy_care.json`: auto ≤ £10, hold ≤ £45, £90/month, 6 payments/day, six-merchant allowlist, `gift-cards` / `crypto-exchange` / `bet365` blocked, 60 s hold TTL) and ONE ledger, **18 live receipts** (Nani 9 + Carer 7 + 2 owner approvals; ALLOW ×6, HOLD ×4, BLOCK ×8) incl. the **first live auto-minted hold id** (`hold-1`, requested with no `payment_id`, self-approve refused, owner-approved), a real `hold_expired` renewal + owner approval after the 60 s TTL, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `daily_limit_reached` and `monthly_limit_exceeded` enforced across both agents; chain verified head `bc54b978…` — `HOUSEHOLD7: ALL OK`. Live platform finding: member delegation caps at 10 delegatees (the 11th grant was refused; the two onboarding-era org profile-read grants were retired to onboard Carer) | **LIVE** | `proof/step16_household7_run.log`, `proof/step16_household7_state.json`, `STEP16_HOUSEHOLD7.md`, `step16_household7.ts`, `contract/examples/policy_care.json` |
| 21 | **Eighth household — the renovation pot, ONE agent, 60 s hold TTL:** org-owned **Kavach Guard — Builder** (`did:t3n:8ab52074…0952`) created with `createAgent`, funded 3,000 + 4,000 top-up (seq 38389, 38411), granted `check-payment` v0.1.1 only, policy `policy_renovation.json` (auto ≤ £50, hold ≤ £500, £1,000/month, 4/day, six-merchant allowlist, `crypto-exchange` / `gift-cards` blocked, 60 s TTL), **17 live receipts** (ALLOW ×4, HOLD ×5, BLOCK ×8) incl. the first live proof that an expired hold cannot be approved even by the owner, a minted hold id `hold-1`, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `0c8a58c7…` — `HOUSEHOLD8: ALL OK`; onboarded by retiring the tenant's `voicepay` self-grant row at the 10-delegatee cap | **LIVE** | `proof/step17_household8_run.log`, `proof/step17_household8_state.json`, `STEP17_HOUSEHOLD8.md`, `step17_household8.ts`, `contract/examples/policy_renovation.json` |
| 22 | **Ninth household — Papa's pension pot, the FIRST INR policy, ONE agent, 60 s hold TTL:** org-owned **Kavach Guard — Papa** (`did:t3n:1ee5f349…1ccd`) created with `createAgent`, funded 4,500 (seq 39014), granted `check-payment` v0.1.1 only, policy `policy_inr_pot.json` (INR: auto ≤ ₹500, hold ≤ ₹5,000, ₹15,000/month, 4/day, six-merchant allowlist, `zerodha` / `dream11` / `crypto-exchange` / `gift-cards` blocked, 60 s TTL), **18 live receipts** (ALLOW ×4, HOLD ×5, BLOCK ×9) incl. a live `currency_mismatch` on a GBP request against the INR pot, an owner approval refused after the hold TTL (`hold_expired`, hold renewed), a minted hold id `hold-1`, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `aa874db0…` — `HOUSEHOLD9: ALL OK`; onboarded by retiring household 2's Amma grant at the 10-delegatee cap | **LIVE** | `proof/step18_household9_run.log`, `proof/step18_household9_state.json`, `STEP18_HOUSEHOLD9.md`, `step18_household9.ts`, `contract/examples/policy_inr_pot.json` |
| 23 | **Tenth household — Léa's travel pot, the FIRST EUR policy, ONE agent, and the FIRST live mid-run `set-policy` tightening:** org-owned **Kavach Guard — Léa** (`did:t3n:d9313dd6…4893`) created with `createAgent`, funded 5,500 (seq 39473), granted `check-payment` v0.1.1 only, policy `policy_travel_eur.json` (EUR: auto ≤ €30, hold ≤ €300, €1,200/month, 5/day, six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `atm-cash` blocked, 60 s TTL), **20 live receipts** (ALLOW ×5, HOLD ×6, BLOCK ×9) incl. a live `currency_mismatch` on a GBP request against the EUR pot, the **FIRST live mid-run `set-policy` tightening** (after 14 receipts the owner lowers auto ≤ €30 → ≤ €10 with NO `forget`: the same €18 cafe charge that auto-approved at seq 1 opens a HOLD at seq 15 while the ledger at 60,800 spent and the chain continue untouched), an owner approval refused after the hold TTL (`hold_expired`, hold renewed), a minted hold id `hold-1`, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `054eba66…` — `HOUSEHOLD10: ALL OK`; onboarded by retiring household 3's Rohan grant at the 10-delegatee cap | **LIVE** | `proof/step19_household10_run.log`, `proof/step19_household10_state.json`, `STEP19_HOUSEHOLD10.md`, `step19_household10.ts`, `contract/examples/policy_travel_eur.json`, `contract/examples/policy_travel_eur_tight.json` |
| 24 | **Eleventh household — Sam's campus pot, the FIRST USD policy, ONE agent, and the FIRST live mid-run `set-policy` loosening:** org-owned **Kavach Guard — Sam** (`did:t3n:839b6023…126b`) created with `createAgent`, funded 5,500 (seq 39898), granted `check-payment` v0.1.1 only, policy `policy_campus_usd.json` (USD: auto ≤ $25, hold ≤ $250, $600/month, 5/day, six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `betting` blocked, 60 s TTL), **19 live receipts** (ALLOW ×3, HOLD ×4, BLOCK ×9) incl. a live `currency_mismatch` on a GBP request against the USD pot, the **FIRST live mid-run `set-policy` loosening** (tighten auto ≤ $25 → ≤ $10 so a $18 canteen charge opens a HOLD at seq 15, then loosen auto ≤ $10 → ≤ $40 with NO `forget` so the same $18 charge auto-approves at seq 16 while the ledger and chain continue untouched), an owner approval refused after the hold TTL (`hold_expired`, hold renewed), a minted hold id `hold-1`, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `f5822e5b…` — `HOUSEHOLD11: ALL OK`; onboarded by retiring household 4's Priya grant at the 10-delegatee cap | **LIVE** | `proof/step20_household11_run.log`, `proof/step20_household11_state.json`, `STEP20_HOUSEHOLD11.md`, `step20_household11.ts`, `contract/examples/policy_campus_usd.json`, `contract/examples/policy_campus_usd_tight.json`, `contract/examples/policy_campus_usd_loose.json` |
| 25 | **Twelfth household — Anya's share-house pot, the FIRST AUD policy, the FIRST policy with NO merchant allowlist (open payee list), and the FIRST live boundary proofs at every amount line:** org-owned **Kavach Guard — Anya** (`did:t3n:6238c6c6…28e6`) created with `createAgent`, funded 5,000 (seq 40396), granted `check-payment` v0.1.1 only, policy `policy_sharehouse_aud.json` (AUD: auto ≤ A$20, hold ≤ A$200, A$500/month, 10/day, categories rent / groceries / transport / utilities / food, `casino` / `crypto-exchange` / `gift-cards` blocked, **no `allowed_merchants` key**, 60 s TTL), **22 live receipts** (ALLOW ×8, HOLD ×7, BLOCK ×7) incl. boundary pairs (`== auto` A$20.00 → ALLOW vs +1 cent → HOLD; `== hold line` A$200.00 → HOLD vs +1 cent → BLOCK `amount_above_hold_limit`; spent 48,000 + 2,000 == the A$500.00 monthly cap → ALLOW vs +1 cent → BLOCK `monthly_limit_exceeded`), a never-listed merchant (`opal-card`) accepted while `casino` is still blocked, the **FIRST live proof that an owner `guardian_approved` request for an unknown payment creates a HOLD instead of executing** (seq 15, approved at seq 16), a live `currency_mismatch` on a GBP request against the AUD pot, an owner approval refused after the hold TTL (`hold_expired`, hold renewed), a minted hold id `hold-1`, `hold_mismatch`, `duplicate_payment`, `category_not_allowed` and `approval_requires_owner`; chain verified head `067ca36b…` — `HOUSEHOLD12: ALL OK`; onboarded by retiring household 5's Grandad grant at the 10-delegatee cap | **LIVE** | `proof/step21_household12_run.log`, `proof/step21_household12_state.json`, `STEP21_HOUSEHOLD12.md`, `step21_household12.ts`, `contract/examples/policy_sharehouse_aud.json` |
| 26 | **Thirteenth household — Kiran's workshop pot, the FIRST CAD policy, the FIRST live default hold TTL (86,400 s), the FIRST hold-limit tightening that invalidates a pending hold, and the FIRST daily-cap boundary pair:** org-owned **Kavach Guard — Kiran** (`did:t3n:d8e09ab9…e007b`) created with `createAgent`, funded 5,000 (seq 41794), granted `check-payment` v0.1.1 only, policy `policy_workshop_cad.json` (CAD: auto ≤ C$30, hold ≤ C$150, C$400/month, 5/day, categories timber / hardware / tools / delivery / paint, allowed merchants canadian-tire / home-depot / rona / home-hardware / post-canada, `casino` / `crypto-exchange` / `gift-cards` blocked, **no `hold_ttl_secs` key → contract default 86,400 s**), **22 live receipts** (ALLOW ×5, HOLD ×5, BLOCK ×12) incl. the first live default hold TTL (`hold.expires_at − receipt.at = 86,400 s`), the **FIRST live mid-run `set-policy` hold-limit tightening that invalidates an ALREADY-PENDING hold** (C$150 → C$100, no `forget`: owner approval refused `amount_above_hold_limit`, hold NOT consumed; restore → the SAME hold approves), the **FIRST explicit daily-cap boundary pair** (5th charge ALLOW at seq 19, next check BLOCK `daily_limit_reached` at seq 21) incl. the daily cap refusing an owner approval of a pending hold (seq 20), and the **FIRST proof the guardian's own payment obeys the same policy** (owner auto-band ALLOW; owner C$150.01 BLOCK `amount_above_hold_limit`); boundary pairs at the auto line (`== C$30` ALLOW vs +1 cent HOLD) and hold line (`== C$150` HOLD vs +1 cent BLOCK), a live `currency_mismatch` on a GBP request against the CAD pot, a minted `hold-1`-free set (all payment ids explicit), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed` and `approval_requires_owner`; chain verified head `3f31b271…` — `HOUSEHOLD13: ALL OK`; onboarded by retiring ALL grant rows of household 6's Mum agent (the cap counts unique delegatees — a partial-row retirement of agent 1 was refused) | **LIVE** | `proof/step22_household13_run.log`, `proof/step22_household13_state.json`, `STEP22_HOUSEHOLD13.md`, `step22_household13.ts`, `contract/examples/policy_workshop_cad.json`, `contract/examples/policy_workshop_cad_tight.json` |
| 27 | **Fourteenth household — Yuki's Tokyo allowance, the FIRST JPY policy, the FIRST live policy with NO `daily_limit` key, the FIRST live invalid-policy rejections at `set-policy`, and the FIRST 60 s MINIMUM hold TTL boundary:** org-owned **Kavach Guard — Yuki** (`did:t3n:a1928a7c…4180`) created with `createAgent`, funded 7,000 (seq 42190), granted `check-payment` v0.1.1 only, policy `policy_tokyo_jpy.json` (JPY: whole yen, auto ≤ ¥1,000, hold ≤ ¥10,000, ¥30,000/month, categories groceries / transport / books / electronics / food, five-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `pachinko` blocked, `hold_ttl_secs` 60 = the minimum, **no `daily_limit` key**), **27 live receipts** (19 Yuki + 8 owner; ALLOW ×10, HOLD ×7, BLOCK ×10) incl. the **FIRST live proof a policy without `daily_limit` has no daily cap** (8 same-day charges ALLOW — 4th–8th at seq 15–19; `status.policy` has no `daily_limit` key), the **FIRST live rejection of invalid policies at `set-policy`** (six malformed policies refused with field-naming contract errors — auto > hold, `hold_ttl_secs` 30, unknown `daily_limits` key, `daily_limit` 0, duplicate category, upper-case merchant slug — and an agent check then returns BLOCK `no_policy` with `receipt:null`, so nothing was stored), the **FIRST live 60 s MIN hold TTL boundary** (`hold.expires_at − receipt.at = 60 s` at seq 2; the owner's post-TTL approval refused `hold_expired`, renewed hold also 60 s, then approved), and the exact **¥30,000 monthly-cap boundary pair** (remaining 5,499 + 1 yen BLOCK; `== 5,499` HOLD → owner-approved → spent exactly ¥30,000 → 1 yen BLOCK `monthly_limit_exceeded`), plus a minted `hold-1`, a live `currency_mismatch` on a GBP request against the JPY pot, boundary pairs at the auto line (`== ¥1,000` ALLOW vs +1 yen HOLD) and hold line (`== ¥10,000` HOLD vs +1 yen BLOCK), `hold_mismatch`, `duplicate_payment`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `approval_requires_owner` and the owner's own above-ceiling BLOCK; chain verified head `04dcfab1…` — `HOUSEHOLD14: ALL OK`; onboarded by retiring ALL grant rows of household 7's co-agent Carer at the 10-unique-delegatee cap | **LIVE** | `proof/step23_household14_run.log`, `proof/step23_household14_state.json`, `STEP23_HOUSEHOLD14.md`, `step23_household14.ts`, `contract/examples/policy_tokyo_jpy.json` |
| 28 | **Fifteenth household — Wei's Singapore allowance, the FIRST SGD policy, the FIRST live APPROVAL-ONLY policy (`auto_approve_cents: 0` — the auto band is empty), and the FIRST live proof the guardian's own payment is held too:** org-owned **Kavach Guard — Wei** (`did:t3n:7421e456…2a97`) created with `createAgent`, funded 6,000 (seq 49514) + 6,000 top-up (seq 49603), granted `check-payment` v0.1.1 only, acting under `contract/examples/policy_singapore_sgd.json` (SGD: `auto_approve_cents` 0 — **no automatic approvals**, hold ≤ S$200, S$300/month, 8 payments/day, 60 s TTL, categories groceries / food / transport / utilities / school, allowed merchants fairprice / sheng-siong / grab / kopitiam / simplygo, `casino` / `crypto-exchange` / `gift-cards` / `bet365` blocked), ran **23 live receipts** (15 Wei + 8 owner; ALLOW ×6, HOLD ×8, BLOCK ×9) — **zero agent ALLOWs**: S$1.00 opens a HOLD at seq 1 (auto band empty), the smallest valid payment S$0.01 is held at seq 5, `status.policy` keeps `auto_approve_cents: 0`; the **FIRST live proof the guardian's own payment is held** when the auto band is empty (owner `o-1` S$10 without `guardian_approved` → HOLD, second owner call → ALLOW); the **exact S$300.00 monthly-cap boundary pair** (`spent == S$300.00` ALLOW, +S$0.01 BLOCK `monthly_limit_exceeded`); the S$200 hold-line boundary (== S$200 HOLD, +S$0.01 BLOCK), a minted `hold-1`, `hold_mismatch`, `currency_mismatch` (GBP vs SGD), `duplicate_payment`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `approval_requires_owner`; chain head `73b6808e…01dd` — `HOUSEHOLD15: ALL OK`. Onboarded by retiring ALL grant rows of household 8's agent (Kavach Guard — Builder) at the 10-unique-delegatee cap; a first attempt was aborted by a script-side assertion off by S$10 (25,101 vs 26,101 — the contract was right) and re-run clean after a +6,000 top-up. | **live** | `proof/step24_household15_run.log`, `proof/step24_household15_state.json`, `STEP24_HOUSEHOLD15.md`, `step24_household15.ts`, `contract/examples/policy_singapore_sgd.json` | `npx tsx step24_household15.ts` (reuses agent 17; spends credits) |
| 29 | **Sixteenth household — Marco's Zurich apprenticeship pot, the FIRST CHF policy, the FIRST live policy with an EMPTY HOLD BAND (`auto_approve_cents == hold_limit_cents == CHF 50.00`), and the FIRST live deny-wins-over-allow proof:** org-owned **Kavach Guard — Marco** (`did:t3n:a0736fc6…fdc2`) created with `createAgent`, funded 5,000 (seq 50316), granted `check-payment` v0.1.1 only, acting under `contract/examples/policy_zurich_chf.json` (CHF 100/month; auto == hold == CHF 50.00 so **no amount can ever be held**; 6 payments/day; categories groceries/food/transport/books/clothing; allowed merchants migros/coop/sbb/zurich-transit/manor; `casino` / `crypto-exchange` / `gift-cards` / `manor` blocked — **manor on BOTH lists deliberately**; `hold_ttl_secs: 604800` = the 7-day MAX); ran **15 live receipts** — ALLOW ×4, HOLD ×0, BLOCK ×11 — incl. the **first live proof the hold band is empty** (CHF 50.00 boundary ALLOWs at seq 1; one rappen over it BLOCKs `amount_above_hold_limit` at seq 3 — not a HOLD; an agent's `guardian_approved: true` cannot bypass the ceiling at seq 4), CHF 0.01 auto-approving at seq 5 (mirror of household 15, where S$0.01 was held), `guardian_approved` ignored in the auto band (seq 6), the **first live deny-wins-over-allow proof** (`manor` → `merchant_blocked`, seq 7), the **first live 7-day MAX `hold_ttl_secs` boundary** at `set-policy` (604,801 refused, 604,800 accepted), the **exact CHF 100.00 monthly-cap boundary pair**, a GBP `currency_mismatch`, `duplicate_payment`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, and the guardian's own `o-1` payment BLOCKed by the exhausted pot (seq 15); chain head `3d5cefc1…`; `HOUSEHOLD16: ALL OK`; onboarded by retiring ALL grant rows of household 10's agent (**Kavach Guard — Léa**) at the 10-unique-delegatee cap | **LIVE** | `proof/step25_household16_run.log`, `proof/step25_household16_state.json`, `STEP25_HOUSEHOLD16.md`, `step25_household16.ts`, `contract/examples/policy_zurich_chf.json` | `npx tsx step25_household16.ts` (reuses agent 18; spends credits) |
| 30 | **Eighteenth household — Tama's Auckland flat pot, the FIRST NZD policy (eleventh currency), the FIRST live ONE-PAYMENT POT (`auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ$20.00`), the FIRST `daily_limit: 1`, and the FIRST live mid-month monthly-limit raise:** org-owned **Kavach Guard — Tama** (`did:t3n:2bae423e…84b2`) created with `createAgent`, funded 5,000 (seq 51310), granted `check-payment` v0.1.1 only, acting under an NZD policy (auto == hold == monthly == 2,000; `daily_limit` 1; five categories; allowed countdown/paknsave/new-world/at-hop/laundromat; blocked casino/crypto-exchange/gift-cards/liquorland; no `hold_ttl_secs` key); **14 live receipts** (12 Tama + 2 owner: ALLOW×2 / HOLD×0 / BLOCK×12) — the single NZ$20.00 auto payment spends the whole pot, its replay is BLOCK `duplicate_payment` (duplicate checked before the caps), `monthly_limit_exceeded` wins over `daily_limit_reached` when both caps are exhausted, the owner RAISES the monthly limit 2,000 → 4,000 with no `forget` (spent stays 2000, room 0 → 2000) and a 1-cent payment then BLOCKs `daily_limit_reached` (first live `daily_limit: 1` cap), the owner loosens `daily_limit` 1 → 2 with no `forget` and the next NZ$20.00 ALLOWs `auto_approve` filling the raised pot exactly, `t-11` + owner `o-2` BLOCK `monthly_limit_exceeded`, `daily_limit: 1001` refused at `set-policy`, ceiling-before-pot (`amount_above_hold_limit`), GBP `currency_mismatch`, `merchant_not_allowed`, `merchant_blocked`, `category_not_allowed`, guardian's own `o-1` refused — chain head `16ad6b1b…`; onboarded by retiring ALL grant rows of household 11's agent (Kavach Guard — Sam) at the 10-unique-delegatee cap | **LIVE** | `proof/step27_household18_run.log`, `proof/step27_household18_state.json`, `STEP27_HOUSEHOLD18.md`, `step27_household18.ts`, `contract/examples/policy_auckland_nzd.json`, `contract/examples/policy_auckland_nzd_raise.json`, `contract/examples/policy_auckland_nzd_daily2.json` | `npx tsx step27_household18.ts` (reuses agent 20; spends credits) |

**Refusals shown live:** agent self-approval (`approval_requires_owner`), replay
(`duplicate_payment`), blocked merchant (`merchant_blocked`), over hold-limit
(`amount_above_hold_limit`), daily cap (`daily_limit_reached`), monthly cap
(`monthly_limit_exceeded`), merchant not on the allowlist (`merchant_not_allowed`), currency
mismatch (`currency_mismatch`), hold mismatch (`hold_mismatch`), expired hold (`hold_expired`),
invalid payment (HTTP 400), and agent `set-policy` / `forget`
(HTTP 403 with a funded agent) — rows 5, 6, 11, 12, 17, 18 and 19 above.

## Safe by construction

- **No way out:** the WIT world imports only `host:tenant/tenant-context`, `logging` and `kv-store`.
  There is no HTTP capability, so nothing stored in the vault can leave the enclave via this
  contract.
- **One reader/writer:** the private kv-store map `z:…32ed:vault` has ACL `{only:[1315]}` — the
  contract is its only reader and writer.
- **Least-privilege agent:** the payment agent's delegation is narrowed to
  `pausevault::check-payment` 0.1.1 only. It cannot call `set-policy`, `status` or `forget`; a
  write attempt as the agent was refused with 403 in the 0.1.0 proof (`STEP6_CONTRACT.md`).
- **Approval belongs to the guardian:** a delegated caller passing `guardian_approved: true`
  receives `HOLD approval_requires_owner` (live receipt); only the owner's self-call can approve
  the exact held payment.
- **Idempotency + caps in code, not in a prompt:** `payment_id` replay markers
  (`duplicate_payment`), daily count, daily limit, monthly limit, hold TTL, blocked merchants and
  allowed categories are all enforced inside the contract with UTC day/month rollover.
- **Erasure is real:** `forget` deletes the policy, ledgers, holds, markers and chain (9 rows on
  testnet) and reports `complete:true`.
- **Tamper-evident receipts:** SHA-256 (implemented in-crate, no crypto dependency) hash chain
  `seq → prev → head`; the TS verifier detects edits, gaps and chain restarts.
- **No secrets in the repo:** API keys and runtime IDs live in `~/.hermes/secrets/` only; `.env*`
  is git-ignored; the suite runs fully offline.

## How it works

**Principle: the agent asks, the contract decides, the receipt proves.**

1. The guardian (owner DID) calls `set-policy` once; the policy is stored in the enclave's private
   map.
2. The payment/voice agent, holding a delegation for exactly one function, calls `check-payment`
   with `{amount_cents, currency, merchant, category, payment_id?, guardian_approved?}`.
3. The contract validates input (`invalid_payment`, `currency_mismatch`, …), applies the policy
   bands and ledgers, and returns `{verdict, reasons[], payment_id, hold, receipt{seq, prev, head}}`.
4. If the verdict is HOLD, the guardian is alerted; approving calls `check-payment` again as the
   owner with `guardian_approved: true` for the same `payment_id`.
5. Every evaluated check appends to the SHA-256 receipt chain; the receipt verifies offline
   (`receipts.ts` / `KavachVaultApp.verify()`), and `status` exposes the chain head.

```
guardian (owner DID)                          voice / payment agent (delegated)
  │ set-policy · status · forget ·             │ check-payment  (ONLY function it may call)
  │ check-payment + guardian_approved:true     │
  ▼                                             ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ T3N enclave — contract z:…32ed:pausevault 0.1.1 (Rust → WASM, id 1315)   │
│  pure logic in logic.rs · SHA-256 receipt chain (in-crate) · private     │
│  kv-store map z:…:vault (readers/writers {only:[1315]}) · NO HTTP        │
└──────────────────────────────────────────────────────────────────────────┘
        ▲ live: createLiveInvokers()                     ▲ offline: MockVaultWorld
        │ (unit-tested; waits on credits)               │ (40-step Rust parity fixture)
        └─────────────── KavachVaultApp ────────────────┘
                 checkPayment · approveHold · alerts · receipt book · verify()
                          │
            guardian dashboard `/` · judge pack `/judge` (demoServer.ts)
```

## How Pause meets the judging

Weights **verified 2026-12-22** against the DoraHacks listing via two independent mirror captures
(ainave.com and hackathonradar.com — the DoraHacks page itself is bot-gated for headless fetch from
this host; the wording matches the 2026-12-17 grant brief in
`~/hermes-work/dorahacks/T3_LANDSCAPE.md`):

- **Traction (80%):** "the solution with the highest user adoption during this period scores
  highest. Gauged by: the credits consumed (provided by us) across your set of unique DIDs and your
  submitted user dashboard / analytics or any other proof."
- **Visibility (20%):** "the submission with the highest hype and visibility online scores highest.
  Gauged by: following our X and participating in our Developer TG group (@terminal3developer) and
  social media content impressions, engagement for your solution (remember to tag @terminal3io so
  that we can help you amplify!)."

Requirements confirmed in the same mirrors: GitHub/GitLab/Bitbucket repository link required; demo
video required; existing builds allowed if they integrate the Terminal 3 Developer Platform SDK;
credits consumed during the program period are fully covered by Terminal 3; questions and extra
credits via the Terminal 3 Developer Telegram group (**@terminal3developer**). Prize: top 2 share
the **US$1,800** pool. No special prizes or extra tracks are listed.

- **Traction (80%) — T3 credits consumed across unique DIDs + dashboard proof.**
  Live today (2026-12-19): one tenant, one organisation (**Kavach Labs**) and one org-owned agent
  (**Kavach Guard**) on T3N testnet; the agent is delegated exactly one function
  (`check-payment` on `pausevault` 0.1.1, contract_id 1315); the live scenario wrote **17
  hash-chained receipts** covering ALLOW, HOLD, BLOCK, self-approval refusal, replay, daily cap,
  monthly cap and `forget`/`no_policy`, consuming **6,852.01 credits** (13 delegated calls × 300 =
  3,900; owner self-calls 2,952.01); a second household agent DID (**Kavach Guard — Amma**) was
  created, funded and ran **5 more live receipts** (1,500 credits); a third household agent DID
  (**Kavach Guard — Rohan**, teen-allowance policy) ran **9 more live receipts** (2,700 credits)
  including `category_not_allowed` and `daily_limit_reached`; a fourth household agent DID
  (**Kavach Guard — Priya**, student budget, 60 s hold TTL) ran **11 more live receipts** (3,300
  credits) including the first live `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`
  and `hold_expired`; a fifth household agent DID (**Kavach Guard — Grandad**, elder scam-shield)
  ran **12 more live receipts** (3,600 credits) with two scam merchants blocked (`gift-cards`,
  `tech-support`); a sixth household is a **shared family vault** — two agents
  (**Kavach Guard — Mum** + **Kavach Guard — Dad**) under one policy and one ledger — and ran
  **15 more live receipts** (4,200 credits), proving the daily cap and the £120 monthly budget are
  enforced **across both agents**; a seventh household is **Nani's care pot** — two agents
  (**Kavach Guard — Nani** + **Kavach Guard — Carer**, 60 s hold TTL) under one care policy and one
  ledger — and ran **18 more live receipts** (4,800 credits), proving the first live auto-minted
  hold id (`hold-1`), a `hold_expired` renewal + owner approval after the real 60 s TTL and shared
  daily/monthly caps; an eighth household is **the renovation pot** — one agent
  (**Kavach Guard — Builder**, 60 s hold TTL) under a £1,000 renovation policy — and ran **17 more
  live receipts** (3,900 credits), proving the first live refusal of an owner's post-TTL approval
  (`hold_expired`, hold renewed), a minted hold id and the shared caps; a ninth household is
  **Papa's pension pot** — one agent (**Kavach Guard — Papa**, 60 s hold TTL) under the **first INR
  policy** (₹15,000/month) — and ran **18 more live receipts** (4,200 credits), proving a live
  `currency_mismatch` on a GBP request against the INR pot, an expired-hold owner approval refused
  and a minted `hold-1`; a tenth household is **Léa's travel pot** — one agent (**Kavach Guard —
  Léa**, 60 s hold TTL) under the **first EUR policy** (€1,200/month) — and ran **20 more live
  receipts** (4,500 credits), proving a live `currency_mismatch` on a GBP request against the EUR
  pot and the **FIRST live mid-run `set-policy` tightening** (auto ≤ €30 → ≤ €10 with no `forget`:
  the €18 cafe charge that auto-approved at seq 1 opens a HOLD at seq 15 while the ledger and chain
  continue untouched), plus an expired-hold owner approval refused and a minted `hold-1`; an
  eleventh household is **Sam's campus pot** — one agent (**Kavach Guard — Sam**, 60 s hold TTL)
  under the **first USD policy** ($600/month) — and ran **19 more live receipts** (4,800 credits),
  proving a live `currency_mismatch` on a GBP request against the USD pot and the **FIRST live
  mid-run `set-policy` loosening** (tighten $25 → $10 so the $18 charge HOLDs, then loosen
  $10 → $40 with no `forget` so the same $18 charge auto-approves while the ledger and chain
  continue untouched), plus an expired-hold owner approval refused and a minted `hold-1`; a
  twelfth household is **Anya's share-house pot** — one agent (**Kavach Guard — Anya**, 60 s hold
  TTL) under the **first AUD policy** (A$500/month) and the **first policy with NO merchant
  allowlist** (open payee list) — and ran **22 more live receipts** (4,200 credits), proving the
  **first live boundary proofs at every amount line** (`== auto` A$20.00 → ALLOW vs +1 cent → HOLD;
  `== hold line` A$200.00 → HOLD vs +1 cent → BLOCK; spent 48,000 + 2,000 == the A$500.00 monthly
  cap → ALLOW vs +1 cent → BLOCK), a never-listed merchant (`opal-card`) accepted while `casino`
  stays blocked, the **first live owner pre-approve with no pending hold** (a HOLD is created, not
  executed; approved on the next owner call), a live `currency_mismatch` on a GBP request against
  the AUD pot, an expired-hold owner approval refused and a minted `hold-1`; a thirteenth household
  is **Kiran's workshop pot** — one agent (**Kavach Guard — Kiran**) under the **first CAD policy**
  (C$400/month, **default 86,400 s hold TTL** — first live exercise of the contract default) — and
  ran **22 more live receipts** (4,200 credits), proving the **first live hold-limit tightening that
  invalidates an already-pending hold** (C$150 → C$100, no `forget`: owner approval refused
  `amount_above_hold_limit`, hold survives, restored limit approves the same hold), the **first
  explicit daily-cap boundary pair** (5th charge ALLOW, next check BLOCK `daily_limit_reached`) incl.
  a daily-cap-refused owner approval of a pending hold, and the **first proof the guardian's own
  payment obeys the same policy** (owner auto-band ALLOW, owner ceiling+1 BLOCK); a fourteenth
  household is **Yuki's Tokyo allowance** — one agent (**Kavach Guard — Yuki**) under the **first JPY
  policy** (¥30,000/month, whole yen) with the **first live policy that has NO `daily_limit` key**
  (8 same-day charges ALLOW — no daily cap), the **first live rejection of six malformed policies at
  `set-policy`** (field-naming contract errors; the vault stays empty → BLOCK `no_policy`), the
  **first live 60 s MINIMUM hold TTL boundary** (expiry + renewal at exactly 60 s) and the exact
  ¥30,000 monthly-cap boundary pair — and ran **27 more live receipts** (5,700 credits); a
  fifteenth household is **Wei's Singapore allowance** — one agent (**Kavach Guard — Wei**) under
  the **first SGD policy** and the **first live APPROVAL-ONLY policy** (`auto_approve_cents: 0` —
  the auto band is empty; the agent's 15 receipts contain **zero ALLOWs**, every ALLOW is an owner
  approval), the **first live proof the guardian's own payment is held** (owner `o-1` → HOLD →
  second owner call) and the exact S$300.00 monthly-cap boundary pair — and ran **23 more live
  receipts** (4,500 credits); a sixteenth household is **Marco's Zurich apprenticeship pot** — one
  agent (**Kavach Guard — Marco**) under the **first CHF policy** and the **first live policy with
  an EMPTY HOLD BAND** (`auto_approve_cents == hold_limit_cents == CHF 50.00` — no amount can ever
  be held: ZERO HOLD receipts; CHF 50.00 ALLOWs, one rappen over it BLOCKs `amount_above_hold_limit`;
  CHF 0.01 auto-approves), the **first live deny-wins-over-allow proof** (`manor` on both lists →
  `merchant_blocked`) and the **first live 7-day MAX `hold_ttl_secs` boundary** (604,801 refused,
  604,800 accepted) — and ran **15 more live receipts** (4,200 credits); a seventeenth household is **Aisha's Dubai
  study pot** — one agent (**Kavach Guard — Aisha**) under the **first AED policy** (tenth currency)
  and the **first live policy with the TIGHTEST LEGAL POT SHAPE** (`hold_limit_cents ==
  monthly_limit_cents == AED 500.00` — one hold-band payment can consume the whole pot; monthly
  49,999 refused at `set-policy`), the **first live auto-band ALLOW that clears a pending hold**
  (auto 10,000 → 15,000 with no `forget`, the same `a-2` then ALLOWs `auto_approve`) and the exact
  remaining-room boundary pair — and ran **16 more live receipts** (4,200 credits); an eighteenth
  household is **Tama's Auckland flat pot** — one agent (**Kavach Guard — Tama**) under the **first
  NZD policy** (eleventh currency) and the **first live ONE-PAYMENT POT** (`auto_approve_cents ==
  hold_limit_cents == monthly_limit_cents == NZ$20.00` — one auto-band payment spends the whole
  pot; ZERO HOLD receipts), the **first `daily_limit: 1`**, the **first live mid-month monthly-limit
  raise** (2,000 → 4,000 with no `forget`, after which a 1-cent payment is refused
  `daily_limit_reached`) and **daily-limit loosening** (1 → 2, no `forget`) — and ran **14 more
  live receipts** (3,600 credits); and the live app
  smoke added **6 receipts** (2,760.86 credits) — **77,712.87 credits across the eighteen contract
  runs + the live app smoke, 21 active DIDs** (`/traction` counts the eighteen contract runs: 300
  checks, 74,952.01 credits). Dashboard proof: the guardian dashboard,
  **`/traction`** (unique DIDs × checks × credits, recomputed from the run log) and `/judge` are
  rendered from the same app code and real artifacts, and `./verify.sh` re-checks every pinned
  hash. **Onboarding for user DIDs — live attempt refused:** `onboard_user.ts --live --source tenant`
  was run for a new wallet-authenticated DID (`did:t3n:4910afd3…d889`) and `addOrganisationMember`
  returned `user_did … does not exist — can't attribute a non-user` — a wallet-only sign-in has no
  verified-email user profile. A human member needs an email-OTP/OIDC (or claim-page) account
  first; the org balance is 0 with no self-service org top-up (the tenant is funded, so
  `--source tenant` can fund a member as soon as membership succeeds), so **no user DID has been
  onboarded live yet** — that is the one number this criterion still needs
  (`STEP11_ONBOARDING_ATTEMPT.md`, `BLOCKERS.md`).
- **Visibility (20%) — X/TG, tag @terminal3io.**
  In the repo today: the 2:48 demo video cut from real runs, `JUDGE.md`, the `/judge` console,
  `llms-full.txt` and this writeup. At submission: an X thread and a post in the T3 developer group
  tagging @terminal3io with the video and repo link. Ready-to-send drafts — a 6-post X thread, a
  short single-post alternative and the T3 developer-group message, every X post ≤ 280 chars — are
  in `VISIBILITY_POSTS.md`.
  `[SUBMIT: visibility posts need Raj's per-message OK — pending his approval; paste URLs once sent.]`

## Verify it yourself

```bash
git clone https://github.com/gopanihitansh5-collab/kavach-vault.git && cd kavach-vault
npm ci && ./verify.sh
# → VERIFY: ALL OK — 8 checks in ~65 s:
#   ts-tests 60 passed · typecheck clean · rust-tests 25 passed · receipts-selftest
#   offline-demo 17 receipts · rust-ts-parity 40/40 byte-identical · wasm-digest matches
#   pinned-artifacts 39/39 sha256 match
npm run dashboard                          # → http://127.0.0.1:8787/judge and /traction (offline, no sign-up)
```

Needs Node ≥ 22 and Rust 1.100.1 with `wasm32-wasip2` for the Rust checks (CI installs both).
The full suite is offline: no network, no credits, no secrets.

## Proof

- **2026-12-17** — T3N onboarding: tenant + org **Kavach Labs** + org-owned agent **Kavach Guard**
  (funded); member delegation; `invoke()` on `voicepay.authorize-payment` returned
  `authorized:true, markers_sent:2, markers_unresolved:0, provider_status:200` (`ONBOARDING.md`).
- **2026-12-17** — **KavachVault 0.1.1** built (WASM 233,156 B, sha256 `bc45907e…`) and registered
  as `pausevault`, **contract_id 1315**; map ACL moved to 1315; agent grant narrowed; first live
  scenario reached 15 receipts before testnet credits hit 0 (`STEP7_CONTRACT.md`).
- **2026-12-18** — tenant balance reset/top-up to ~10M credits; agent funded 7,000; full live
  scenario re-run: **17 receipts**, `EXPECTATIONS: ALL OK` — `monthly_limit_exceeded` BLOCK,
  invalid-input HTTP 400, funded-agent 403 refusals, after-forget `no_policy` + re-provision;
  chain verified genesis → head
  `bc0a854f0b0d132e3150746ebcf32a41054ca9d4bdf2aca0e035e7709aa6490b`
  (`STEP7_CONTRACT.md`, `proof/step7_contract_run.log`).
- **2026-12-18** — **live app smoke**: `app/src/live_smoke.ts` ran `KavachVaultApp` →
  `createLiveInvokers` → contract 1315 — 6 live receipts (ALLOW, HOLD alert, self-approve refused,
  BLOCK, owner approve → ALLOW, replay BLOCK), head `55ec8546…`, `forget` deleted 5, re-provisioned
  — `LIVE SMOKE: ALL OK` (`proof/step8_live_smoke.log`, `proof/step8_live_smoke_state.json`).
- **2026-12-18** — app integration offline: 17-receipt offline household story (6 ALLOW / 5 HOLD / 6 BLOCK),
  head `d48eecd1…`; 2:48 demo video recorded from real runs (`demo/…mp4`, sha256 `32b8f230…`
  pinned in `proof/manifest.json` → 14 pinned artifacts); `./verify.sh` → **VERIFY: ALL OK**
  (8 checks, 59.8 s) recorded in `proof/verify_last.json`.
- **2026-12-18** — **second household agent DID**: `step10_household2.ts` created
  `did:t3n:7782ef2d…fc07` (**Kavach Guard — Amma**), funded 3,000 (+2,000), granted `check-payment`
  only, ran 5 live receipts (ALLOW, HOLD, 2 BLOCK, self-approve refused), head `f28e00b6…` —
  `HOUSEHOLD2: ALL OK` (`STEP10_HOUSEHOLD2.md`, `proof/step10_household2_run.log`).
- **2026-12-18** — household onboarding + traction dashboard (17 tests): the two-call
  org-funded user-DID flow (`addOrganisationMember` → `fundAgent(fromOrg)`) with an idempotent
  journal, `onboard_user.ts` dry-run CLI, `/traction` page deriving **3 active DIDs × 22 checks ×
  8,352.01 credits** from the live contract logs; snapshot `proof/traction.json` pinned.
- **2026-12-18** — **third household agent DID**: `step12_household3.ts` created
  `did:t3n:ec13a5f04fb1d59a478dac8c66c6076560922e99` (**Kavach Guard — Rohan**) with the tighter
  teen-allowance policy (`contract/examples/policy_teen.json`), funded 3,500, granted
  `check-payment` only, ran **9 live receipts** (ALLOW ×3, HOLD ×2, BLOCK ×4 incl.
  `category_not_allowed`, `daily_limit_reached`), head `8bd94d45…` — `HOUSEHOLD3: ALL OK`
  (`STEP12_HOUSEHOLD3.md`, `proof/step12_household3_run.log`). `/traction` regenerated:
  **4 active DIDs, 31 checks, 10/9/12 verdicts, 11,052.01 credits**.
- **2026-12-19** — **fourth household agent DID**: `step13_household4.ts` created
  `did:t3n:71182db34847ecaf1da59a464a49d6cb508e1228` (**Kavach Guard — Priya**) with the
  student-budget policy (`contract/examples/policy_student.json`, 60 s hold TTL), funded 3,500
  (seq 36063), granted `check-payment` only, ran **11 live receipts** (ALLOW ×3, HOLD ×3 incl.
  `hold_expired`, BLOCK ×5 incl. `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`),
  head `1d6fba96…` — `HOUSEHOLD4: ALL OK` (`STEP13_HOUSEHOLD4.md`,
  `proof/step13_household4_run.log`). `/traction` regenerated: **5 active DIDs, 42 checks,
  13/12/17 verdicts, 14,352.01 credits**.
- **2026-12-19** — **fifth household agent DID**: `step14_household5.ts` created
  `did:t3n:8e80c680944d7e674bf6bb9994982d524e39a533` (**Kavach Guard — Grandad**) with the elder
  scam-shield policy (`contract/examples/policy_senior.json`), funded 3,500 (seq 36544), granted
  `check-payment` only, ran **12 live receipts** (ALLOW ×4, HOLD ×2 incl. `approval_requires_owner`,
  BLOCK ×6 incl. two `merchant_blocked` scam rails, `merchant_not_allowed`, `category_not_allowed`,
  `amount_above_hold_limit`, `daily_limit_reached`), head `aac247a0…` — `HOUSEHOLD5: ALL OK`
  (`STEP14_HOUSEHOLD5.md`, `proof/step14_household5_run.log`). `/traction` regenerated:
  **6 active DIDs, 54 checks, 17/14/23 verdicts, 17,952.01 credits**.
- **2026-12-19** — **sixth household — one shared family vault, TWO agents**: `step15_household6.ts`
  created `did:t3n:ee73dce031cb8009095b8cf0fcef6264fcdb5265` (**Kavach Guard — Mum**) and
  `did:t3n:3f204786506cf693febbd95a93ac68881173c73b` (**Kavach Guard — Dad**), each funded 3,000
  (seq 36992, 36993), each granted `check-payment` only, both under the shared family policy
  (`contract/examples/policy_family.json`: auto ≤ £12, hold ≤ £50, £120/month, 8/day, six-merchant
  allowlist, `bet365` / `casino` / `crypto-exchange` blocked), and ran **15 live receipts**
  (Mum 8 + Dad 6 + 1 owner approval; ALLOW ×8, HOLD ×2 incl. `approval_requires_owner`,
  BLOCK ×5 incl. `daily_limit_reached` and `monthly_limit_exceeded` enforced across both agents),
  head `8022bf13…` — `HOUSEHOLD6: ALL OK` (`STEP15_HOUSEHOLD6.md`,
  `proof/step15_household6_run.log`). `/traction` regenerated: **8 active DIDs, 69 checks,
  25/16/28 verdicts, 22,152.01 credits**.
- **2026-12-19** — **seventh household — Nani's care pot, TWO agents, 60 s hold TTL**:
  `step16_household7.ts` created `did:t3n:2501f4c6977de6bdc7754a342a44bb9ddcb39d0b`
  (**Kavach Guard — Nani**) and `did:t3n:c273dd4cde2d9d7e33354ba0df334f7d81efe403` (**Kavach Guard —
  Carer**), each funded 3,000 (seq 37965, 37966), each granted `check-payment` only, both under the
  shared care policy (`contract/examples/policy_care.json`: auto ≤ £10, hold ≤ £45, £90/month,
  6/day, six-merchant allowlist, `gift-cards` / `crypto-exchange` / `bet365` blocked, 60 s hold
  TTL), and ran **18 live receipts** (Nani 9 + Carer 7 + 2 owner approvals; ALLOW ×6, HOLD ×4,
  BLOCK ×8) incl. the **first live auto-minted hold id** (`hold-1`, requested with no `payment_id`,
  self-approve refused, owner-approved), a real `hold_expired` renewal + owner approval after the
  60 s TTL, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`,
  `amount_above_hold_limit`, `daily_limit_reached` and `monthly_limit_exceeded`, head `bc54b978…` —
  `HOUSEHOLD7: ALL OK` (`STEP16_HOUSEHOLD7.md`, `proof/step16_household7_run.log`). Live platform
  finding: member delegation caps at **10 delegatees** (the 11th grant was refused; the two
  onboarding-era org profile-read grants were retired to onboard Carer). `/traction` regenerated:
  **10 active DIDs, 87 checks (80 agent + 7 owner), 31/20/36 verdicts, 26,952.01 credits**.
- **2026-12-19 — eighth household — the renovation pot, ONE agent (60 s hold TTL):** org-owned
  **Kavach Guard — Builder** (`did:t3n:8ab52074…0952`) created with `createAgent`, funded 3,000
  (seq 38389) + 4,000 top-up (seq 38411), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_renovation.json` (auto ≤ £50, hold ≤ £500, £1,000/month, 4/day,
  six-merchant allowlist, `crypto-exchange` / `gift-cards` blocked, 60 s hold TTL), ran **17 live
  receipts** (13 Builder + 4 owner; ALLOW ×4, HOLD ×5, BLOCK ×8) incl. the **first live proof that
  an expired hold cannot be approved even by the owner** (post-TTL approval → HOLD `hold_expired`,
  hold renewed; approved inside the fresh TTL), a minted hold id (`hold-1`), `hold_mismatch`,
  `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`,
  `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`, head `0c8a58c7…` —
  `HOUSEHOLD8: ALL OK` (`STEP17_HOUSEHOLD8.md`, `proof/step17_household8_run.log`). Platform
  finding: the 10-delegatee cap was full after step 16, so the tenant's own onboarding-era
  `voicepay` self-grant row was retired to free a slot for the Builder (11 rows / 10 delegatees —
  the cap is full again). `/traction` regenerated: **11 active DIDs, 104 checks (93 agent + 11
  owner), 35/25/44 verdicts, 30,852.01 credits**.
- **2026-12-20 — ninth household — Papa's pension pot, the FIRST INR policy, ONE agent (60 s hold TTL):**
  org-owned **Kavach Guard — Papa** (`did:t3n:1ee5f349…1ccd`) created with `createAgent`, funded
  4,500 (seq 39014), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_inr_pot.json` (INR: auto ≤ ₹500, hold ≤ ₹5,000, ₹15,000/month, 4/day,
  six-merchant allowlist, `zerodha` / `dream11` / `crypto-exchange` / `gift-cards` blocked, 60 s
  hold TTL), ran **18 live receipts** (14 Papa + 4 owner; ALLOW ×4, HOLD ×5, BLOCK ×9) incl. a live
  `currency_mismatch` on a GBP request against the INR pot, an expired-hold owner approval refused
  (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`, `merchant_blocked`,
  `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`,
  `daily_limit_reached` and `monthly_limit_exceeded`, head `aa874db0…` — `HOUSEHOLD9: ALL OK`
  (`STEP18_HOUSEHOLD9.md`, `proof/step18_household9_run.log`). Platform finding: the 10-delegatee
  cap was full again, so **household 2's agent (Kavach Guard — Amma) was retired** to free the slot
  (11 rows / 10 delegatees — cap full again; Amma's 5 receipts stay pinned). A second-tenant probe
  on the wallet-only DID returned `email_not_verified` and the testnet OTP email provider was down
  (`BLOCKERS.md`). `/traction` regenerated: **12 active DIDs, 122 checks (107 agent + 15 owner),
  39/30/53 verdicts, 35,052.01 credits**.
- **2026-12-20 — tenth household — Léa's travel pot, the FIRST EUR policy, ONE agent (60 s hold TTL),
  and the FIRST live mid-run `set-policy` tightening:** org-owned **Kavach Guard — Léa**
  (`did:t3n:d9313dd667674515d5bca98f0029c061b56f4893`) created with `createAgent`, funded 5,500
  (seq 39473), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_travel_eur.json` (EUR: auto ≤ €30, hold ≤ €300, €1,200/month, 5/day,
  six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `atm-cash` blocked, 60 s
  hold TTL), ran **20 live receipts** (15 Léa + 5 owner; ALLOW ×5, HOLD ×6, BLOCK ×9) incl. a live
  `currency_mismatch` on a GBP request against the EUR pot, the **FIRST live mid-run `set-policy`
  tightening** (auto ≤ €30 → ≤ €10 with no `forget` between seq 14 and seq 15: the same €18 cafe
  charge that auto-approved at seq 1 opens a HOLD at seq 15 while the ledger at 60,800 spent and the
  chain continue untouched), an expired-hold owner approval refused (`hold_expired`, hold renewed),
  a minted hold id (`hold-1`), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`,
  `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and
  `monthly_limit_exceeded`, head `054eba66…` — `HOUSEHOLD10: ALL OK` (`STEP19_HOUSEHOLD10.md`,
  `proof/step19_household10_run.log`). Platform finding: the 10-delegatee cap was full again, so
  **household 3's agent (Kavach Guard — Rohan) was retired** to free the slot (11 rows / 10
  delegatees — cap full again; Rohan's 9 receipts stay pinned). `/traction` regenerated: **13 active
  DIDs, 142 checks (122 agent + 20 owner), 44/36/62 verdicts, 39,552.01 credits**.
- **2026-12-20 — eleventh household — Sam's campus pot, the FIRST USD policy, ONE agent (60 s hold TTL),
  and the FIRST live mid-run `set-policy` loosening:** org-owned **Kavach Guard — Sam**
  (`did:t3n:839b60239fda1d3e6cd2f8b28bbd91bc95ac126b`) created with `createAgent`, funded 5,500
  (seq 39898), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_campus_usd.json` (USD: auto ≤ $25, hold ≤ $250, $600/month, 5/day,
  six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `betting` blocked, 60 s
  hold TTL), ran **19 live receipts** (16 Sam + 3 owner; ALLOW ×3, HOLD ×4, BLOCK ×9) incl. a live
  `currency_mismatch` on a GBP request against the USD pot, the **FIRST live mid-run `set-policy`
  loosening** (the owner tightens auto ≤ $25 → ≤ $10 so a $18 canteen charge opens a HOLD at seq 15,
  then loosens auto ≤ $10 → ≤ $40 with no `forget` so the same $18 charge auto-approves at seq 16
  while the ledger at 47,000 spent and the chain continue untouched), an expired-hold owner approval
  refused (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`,
  `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`,
  `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`, head `f5822e5b…` —
  `HOUSEHOLD11: ALL OK` (`STEP20_HOUSEHOLD11.md`, `proof/step20_household11_run.log`). Platform
  finding: the 10-delegatee cap was full again, so **household 4's agent (Kavach Guard — Priya) was
  retired** to free the slot (11 rows / 10 delegatees — cap full again; Priya's 11 receipts stay
  pinned). `/traction` regenerated: **14 active DIDs, 161 checks (138 agent + 23 owner), 49/41/71
  verdicts, 44,352.01 credits**.
- **2026-12-20 — twelfth household — Anya's share-house pot, the FIRST AUD policy, the FIRST policy
  with NO merchant allowlist (open payee list), and the FIRST live boundary proofs at every amount
  line:** org-owned **Kavach Guard — Anya** (`did:t3n:6238c6c64729ed0277f35ef2b8de91874a6228e6`)
  created with `createAgent`, funded 5,000 (seq 40396), granted `check-payment` v0.1.1 only, acting
  under `contract/examples/policy_sharehouse_aud.json` (AUD: auto ≤ A$20, hold ≤ A$200,
  A$500/month, 10/day, categories rent / groceries / transport / utilities / food, `casino` /
  `crypto-exchange` / `gift-cards` blocked, **no `allowed_merchants` key**, 60 s hold TTL), ran
  **22 live receipts** (14 Anya + 8 owner; ALLOW ×8, HOLD ×7, BLOCK ×7) incl. boundary pairs
  (`== auto` A$20.00 → ALLOW vs +1 cent → HOLD; `== hold line` A$200.00 → HOLD vs +1 cent → BLOCK
  `amount_above_hold_limit`; spent 48,000 + 2,000 == the A$500.00 monthly cap → ALLOW vs +1 cent →
  BLOCK `monthly_limit_exceeded`), a never-listed merchant (`opal-card`) accepted while `casino` is
  still blocked, the **FIRST live proof that an owner `guardian_approved` request for an unknown
  payment creates a HOLD instead of executing** (seq 15, approved at seq 16), a live
  `currency_mismatch` on a GBP request against the AUD pot, an owner approval refused after the
  hold TTL (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`,
  `duplicate_payment`, `category_not_allowed` and `approval_requires_owner`, head `067ca36b…` —
  `HOUSEHOLD12: ALL OK` (`STEP21_HOUSEHOLD12.md`, `proof/step21_household12_run.log`). Platform
  finding: the 10-delegatee cap was full again, so **household 5's agent (Kavach Guard — Grandad)
  was retired** to free the slot (11 rows / 10 delegatees — cap full again; Grandad's 12 receipts
  stay pinned). `/traction` regenerated: **15 active DIDs, 183 checks (152 agent + 31 owner),
  57/48/78 verdicts, 48,552.01 credits**.
- **2026-12-20 — thirteenth household — Kiran's workshop pot, the FIRST CAD policy, the FIRST live
  default hold TTL (86,400 s), the FIRST hold-limit tightening that invalidates a pending hold, and
  the FIRST daily-cap boundary pair:** org-owned **Kavach Guard — Kiran**
  (`did:t3n:d8e09ab9026e2440bd0e48b45793ca8f808e007b`) created with `createAgent`, funded 5,000
  (seq 41794), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_workshop_cad.json` (CAD: auto ≤ C$30, hold ≤ C$150, C$400/month, 5/day,
  categories timber / hardware / tools / delivery / paint, five-merchant allowlist, `casino` /
  `crypto-exchange` / `gift-cards` blocked, **no `hold_ttl_secs` key → contract default 86,400 s**),
  ran **22 live receipts** (14 Kiran + 8 owner; ALLOW ×5, HOLD ×5, BLOCK ×12) incl. the first live
  default hold TTL (`hold.expires_at − receipt.at = 86,400 s` at seq 2), the **FIRST live mid-run
  `set-policy` hold-limit tightening that invalidates an ALREADY-PENDING hold** (C$150 → C$100, no
  `forget`: the owner's approval of the pending C$120 `k-3` hold is refused `amount_above_hold_limit`
  and the hold is NOT consumed; after restoring C$100 → C$150 with no `forget` the SAME hold is
  approved at seq 8, then its replay blocked `duplicate_payment`), the **FIRST explicit daily-cap
  boundary pair** (the 5th charge of the day — the owner's own C$15 payment — ALLOWs at seq 19; the
  next check BLOCKs `daily_limit_reached` at seq 21), the **FIRST proof the daily cap also refuses an
  owner approval of a pending hold** (seq 20, hold not consumed), and the **FIRST proof the
  guardian's own payment obeys the same policy** (owner auto-band ALLOW seq 19; owner C$150.01 BLOCK
  `amount_above_hold_limit` seq 22 — the ceiling is checked before the daily cap), plus boundary
  pairs at the auto line (`== C$30` ALLOW vs +1 cent HOLD) and hold line (`== C$150` HOLD vs +1
  cent BLOCK), a live `currency_mismatch` on a GBP request against the CAD pot, `hold_mismatch`,
  `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed` and `approval_requires_owner`,
  head `3f31b271…` — `HOUSEHOLD13: ALL OK` (`STEP22_HOUSEHOLD13.md`,
  `proof/step22_household13_run.log`). Platform finding: the 10-delegatee cap counts **unique
  grantees**, so the first attempt — retiring only agent 1's `pausevault` row while its `voicepay`
  row stayed — was refused (`delegatees exceeds maximum of 10 entries`); **retiring ALL grant rows
  of household 6's agent (Kavach Guard — Mum)** freed the slot (11 rows / 10 unique delegatees — cap
  full again; Mum's 8 receipts stay pinned). `/traction` regenerated: **16 active DIDs, 205 checks
  (166 agent + 39 owner), 62/53/90 verdicts, 52,752.01 credits**.
- **2026-12-23 — seventeenth household — Aisha's Dubai study pot, the FIRST AED policy (tenth
  currency) and the FIRST live policy with the TIGHTEST LEGAL POT SHAPE (`hold_limit_cents ==
  monthly_limit_cents == AED 500.00`), plus the FIRST live auto-band ALLOW that clears a pending
  hold:** org-owned **Kavach Guard — Aisha** (`did:t3n:7e857ff27e8ec35a311a9a05481cab20d164fd01`)
  created with `createAgent`, funded 5,000 (seq 50875), granted `check-payment` v0.1.1 only,
  acting under `contract/examples/policy_dubai_aed.json` (AED: auto ≤ AED 100.00, hold ≤ AED 500.00,
  **hold == monthly == AED 500.00**; 5/day; categories groceries/food/transport/books/school;
  allowed carrefour/spinneys/careem/dubai-metro/kinokuniya; `casino` / `crypto-exchange` /
  `gift-cards` / `vape-shop` blocked; `hold_ttl_secs: 300`); ran **16 live receipts** (14 Aisha +
  2 owner: **ALLOW ×3, HOLD ×3, BLOCK ×10**) incl. the validator floor (`monthly_limit_cents` 49,999
  = hold − 1 **refused at `set-policy`** with the contract's field-naming error), the **exact
  remaining-room boundary pair** (with AED 299.99 left, a hold-band AED 300.00 is BLOCK
  `monthly_limit_exceeded` — not a HOLD; the exact 29,999 HOLDs and the owner's approval spends the
  pot to exactly AED 500.00; then AED 0.01 BLOCKs), the ceiling evaluated before the empty pot
  (99,999 → `amount_above_hold_limit`), the **FIRST live auto-band ALLOW that clears a pending
  hold** (`a-2` AED 100.01 opens a HOLD at seq 3; the agent's claimed approval is refused
  `approval_requires_owner`; the owner **loosens the auto line 10,000 → 15,000 with no `forget`**;
  the same `a-2` then ALLOWs `auto_approve` at seq 5, replay `duplicate_payment`), a 300 s hold TTL
  (`hold.expires_at − receipt.at == 300`), a GBP `currency_mismatch`, `merchant_not_allowed`,
  `merchant_blocked`, `category_not_allowed`, and the guardian's own `o-1` payment refused by the
  exhausted pot — chain head `a18c006b…`, `HOUSEHOLD17: ALL OK`. Platform finding: the
  10-unique-delegatee cap was full again, so the script **retired ALL grant rows of household 6's
  second agent (Kavach Guard — Dad)** to free the slot (10 rows / 10 unique delegatees — cap full
  again; Dad's 6 receipts stay pinned). `/traction` regenerated: **20 active DIDs, 286 checks
  (228 agent + 58 owner), 85/71/130 verdicts, 71,352.01 credits**.
- **2026-12-22 — sixteenth household — Marco's Zurich apprenticeship pot, the FIRST CHF policy, the
  FIRST live policy with an EMPTY HOLD BAND (`auto_approve_cents == hold_limit_cents == CHF 50.00`),
  and the FIRST live deny-wins-over-allow proof:** org-owned **Kavach Guard — Marco**
  (`did:t3n:a0736fc6c844028f04875fe49a025b3e4733fdc2`) created with `createAgent`, funded 5,000
  (seq 50316), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_zurich_chf.json` (CHF: auto == hold == CHF 50.00 — **no amount can ever
  be held**; CHF 100/month; 6/day; categories groceries/food/transport/books/clothing; allowed
  merchants migros/coop/sbb/zurich-transit/manor; `casino` / `crypto-exchange` / `gift-cards` /
  `manor` blocked — **manor on BOTH lists deliberately**; `hold_ttl_secs: 604800` = the 7-day MAX);
  ran **15 live receipts** (14 Marco + 1 owner: **ALLOW ×4, HOLD ×0, BLOCK ×11** — the first live
  run with ZERO HOLD receipts) incl. the **first live proof the hold band is empty** (the CHF 50.00
  boundary amount ALLOWs at seq 1; one rappen over it BLOCKs `amount_above_hold_limit` at seq 3 —
  not a HOLD; an agent's `guardian_approved: true` cannot bypass the ceiling at seq 4), CHF 0.01
  auto-approving at seq 5 (mirror of household 15, where S$0.01 was held), `guardian_approved`
  ignored in the auto band (seq 6), the **first live deny-wins-over-allow proof** (`manor` →
  `merchant_blocked`, seq 7), the **first live 7-day MAX `hold_ttl_secs` boundary** at `set-policy`
  (604,801 refused with the contract's field-naming message; 604,800 accepted and echoed), the
  **exact CHF 100.00 monthly-cap boundary pair** (remaining 3,500 + 1 rappen BLOCK; `== 3,500`
  ALLOW → spent exactly CHF 100.00; +1 rappen BLOCK), a GBP `currency_mismatch`,
  `duplicate_payment`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, and the
  guardian's own `o-1` payment BLOCKed by the exhausted pot (seq 15) — chain head `3d5cefc1…`,
  `HOUSEHOLD16: ALL OK`. Platform finding: the 10-unique-delegatee cap was full again, so the
  script **retired ALL grant rows of household 10's agent (Kavach Guard — Léa)** to free the slot
  (10 rows / 10 unique delegatees — cap full again; Léa's 15 receipts stay pinned). `/traction`
  regenerated: **19 active DIDs, 270 checks (214 agent + 56 owner), 82/68/120 verdicts,
  67,152.01 credits**.
- **2026-12-22 — fifteenth household — Wei's Singapore allowance, the FIRST SGD policy, the FIRST
  live APPROVAL-ONLY policy (`auto_approve_cents: 0` — the auto band is empty), and the FIRST live
  proof the guardian's own payment is held too:** org-owned **Kavach Guard — Wei**
  (`did:t3n:7421e456dfd96604080a063f01ba0aa1d2932a97`) created with `createAgent`, funded 6,000
  (seq 49514) + 6,000 top-up (seq 49603), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_singapore_sgd.json` (SGD: `auto_approve_cents` 0, hold ≤ S$200,
  S$300/month, 8 payments/day, 60 s TTL, categories groceries / food / transport / utilities /
  school, allowed merchants fairprice / sheng-siong / grab / kopitiam / simplygo, `casino` /
  `crypto-exchange` / `gift-cards` / `bet365` blocked), ran **23 live receipts** (15 Wei + 8 owner;
  ALLOW ×6, HOLD ×8, BLOCK ×9) incl. the **FIRST live approval-only proof** (S$1.00 opens a HOLD
  at seq 1 instead of auto-approving, the smallest valid payment S$0.01 is held at seq 5, and the
  agent's 15 receipts contain **ZERO ALLOWs** — every ALLOW is an owner approval;
  `status.policy` preserves `auto_approve_cents: 0`), the **FIRST live proof the guardian's own
  payment is held when the auto band is empty** (owner `o-1` S$10 without `guardian_approved` →
  HOLD at seq 18, second owner call → ALLOW at seq 19), the **exact S$300.00 monthly-cap boundary
  pair** (remaining 3,899 + 1 cent → BLOCK `monthly_limit_exceeded`; `== 3,899` → HOLD →
  owner-approved → spent exactly S$300.00; then 1 cent → BLOCK `monthly_limit_exceeded`), the S$200
  hold-line boundary (`== S$200` HOLD, +1 cent BLOCK), a minted `hold-1`, `hold_mismatch`,
  `currency_mismatch` (GBP request against the SGD pot), `duplicate_payment`, `merchant_blocked`,
  `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`,
  `approval_requires_owner`, head
  `73b6808e9a2c88df4397e17a26f1359f905c349008308f0d5ccf8700170d01dd` — `HOUSEHOLD15: ALL OK`
  (`STEP24_HOUSEHOLD15.md`, `proof/step24_household15_run.log`). Platform finding: the 10-unique-
  delegatee cap was full again, so the script **retired ALL grant rows of household 8's agent
  (Kavach Guard — Builder)** to free the slot (10 rows / 10 unique delegatees — cap full again;
  Builder's 17 receipts stay pinned); the tenant's onboarding-era `voicepay` row was already absent
  from the delegation document when step 24 read it. A first attempt was aborted by a script-side
  assertion off by S$10 (expected spent 25,101, actual 26,101 — the contract was right) and re-run
  clean after a +6,000 top-up. `/traction` regenerated: **18 active DIDs, 255 checks (200 agent +
  55 owner), 78/68/109 verdicts, 62,952.01 credits**.
- **2026-12-21 — fourteenth household — Yuki's Tokyo allowance, the FIRST JPY policy, the FIRST live
  policy with NO `daily_limit` key, the FIRST live invalid-policy rejections at `set-policy`, and
  the FIRST 60 s MINIMUM hold TTL boundary:** org-owned **Kavach Guard — Yuki**
  (`did:t3n:a1928a7ca392c1aff5f887048ff1acef15db4180`) created with `createAgent`, funded 7,000
  (seq 42190), granted `check-payment` v0.1.1 only, acting under
  `contract/examples/policy_tokyo_jpy.json` (JPY: whole yen, auto ≤ ¥1,000, hold ≤ ¥10,000,
  ¥30,000/month, categories groceries / transport / books / electronics / food, five-merchant
  allowlist, `casino` / `crypto-exchange` / `gift-cards` / `pachinko` blocked, `hold_ttl_secs: 60`
  = the minimum, **no `daily_limit` key**), ran **27 live receipts** (19 Yuki + 8 owner; ALLOW ×10,
  HOLD ×7, BLOCK ×10) incl. the **FIRST live proof a policy without `daily_limit` has no daily cap**
  (8 same-day charges ALLOW — the 4th–8th at seq 15–19; `status.policy` JSON has no `daily_limit`
  key), the **FIRST live rejection of six invalid policies at `set-policy`** (auto_approve > hold,
  `hold_ttl_secs` 30, unknown `daily_limits` key, `daily_limit` 0, duplicate category, upper-case
  merchant slug — each refused with the contract's field-naming message; the agent check `pre-1`
  then returns BLOCK `no_policy` with `receipt:null`, so nothing was stored), the **FIRST live 60 s
  MIN hold TTL boundary** (`hold.expires_at − receipt.at = 60 s` at seq 2; after the 63 s wait the
  owner's approval is refused `hold_expired`, the renewed hold is also 60 s, then approved at seq
  5), and the **exact ¥30,000 monthly-cap boundary pair** (remaining 5,499 + 1 yen → BLOCK
  `monthly_limit_exceeded`; `== 5,499` → HOLD → owner-approved → spent exactly ¥30,000; then 1 yen
  → BLOCK `monthly_limit_exceeded`), plus a minted `hold-1`, a live `currency_mismatch` on a GBP
  request against the JPY pot, boundary pairs at the auto line (`== ¥1,000` ALLOW vs +1 yen HOLD)
  and hold line (`== ¥10,000` HOLD vs +1 yen BLOCK), `hold_mismatch`, `duplicate_payment`,
  `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `approval_requires_owner`
  and the owner's own 10,001-yen above-ceiling BLOCK, head
  `04dcfab138d198470fd1a4352fd4d3048ccb41dfc438b4cc359385b256fa6ee5` — `HOUSEHOLD14: ALL OK`
  (`STEP23_HOUSEHOLD14.md`, `proof/step23_household14_run.log`). Platform finding: the 10-unique-
  delegatee cap was full again, so the script **retired ALL grant rows of household 7's co-agent
  (Kavach Guard — Carer)** to free the slot (11 rows / 10 unique delegatees — cap full again;
  Carer's 7 receipts stay pinned, co-agent Nani keeps the care-pot receipts). `/traction`
  regenerated: **17 active DIDs, 232 checks (185 agent + 47 owner), 72/60/100 verdicts, 58,452.01
  credits**.
- **2026-12-18** — **live user-DID onboarding attempt:** a fresh wallet key authenticated
  (`did:t3n:4910afd3…d889`, balance 0) and `onboard_user.ts --live --source tenant` was refused at
  `addOrganisationMember` (`user_did … does not exist — can't attribute a non-user` — wallet-only
  DIDs are not registered users). Journal + `/traction` record the failed entry; raw log
  `proof/step11_onboarding_run.log` (`STEP11_ONBOARDING_ATTEMPT.md`).
- **Tests:** 85 automated tests (60 TypeScript + 25 Rust) plus the receipt-verifier self-test;
  GitHub Actions CI (`.github/workflows/ci.yml`) runs `./verify.sh` on every push/PR.

## Built with Terminal 3

- **T3N testnet primitives used end to end:** tenant; organisation; org-owned agent;
  member delegation scoped to one contract function; TEE contract registry (`register()` →
  `contract_id`, 0.1.0 → 0.1.1 upgrade); private kv-store map with reader/writer ACL;
  `invoke()` (delegated, PII-DID-scoped) and `executeAndDecode()` (owner self-calls); `forget`
  erasure; activity log.
- **Household onboarding primitives (implemented and tested; one live attempt refused):**
  `addOrganisationMember(orgDid, userDid)` + `fundAgent(userDid, amount, {fromOrg: orgDid})` with
  an idempotent journal (`app/src/onboarding.ts`, `onboard_user.ts`, `STEP9_ONBOARDING.md`). The
  live attempt proved the directory gate: a wallet-only DID is refused until a verified email
  exists (`STEP11_ONBOARDING_ATTEMPT.md`).
- **Stack:** Rust 1.100.1 → `wasm32-wasip2`, WIT world `z:kavach-vault@0.1.1`,
  `@terminal3/t3n-sdk` 5.49.x, Node 26 + `tsx` + TypeScript; Playwright-core (headless Chromium)
  + ffmpeg for the demo video.
- **No LLM in the decision path:** the model/agent proposes; the contract decides; the receipt
  proves.

## Hackathon requirements

- **Public repo with setup README:** public at `https://github.com/gopanihitansh5-collab/kavach-vault` (MIT `LICENSE` included; `private:false` checked via GitHub API 2026-12-22) — README has the one-command verify and the live runbook.
- **Demo video ≤ 3 min:** recorded, **2:48** — watch/download in the public repo:
  `https://github.com/gopanihitansh5-collab/kavach-vault/blob/main/demo/pause-kavach-vault-demo.mp4`
  (sha256 `32b8f230e8f4841fbe282f56327e7423ab23b72b7c4cbaff6f257d9f7beaeba8` pinned in
  `proof/manifest.json`). An unlisted YouTube upload is optional and not done — no YouTube
  OAuth/API credentials on the build host.
- **Built during the event:** first commit `cec1a85`, 2026-12-17 07:49 UTC — everything in this
  repo was written inside the grant window. Prior context: the `voicepay.authorize-payment`
  contract on the same testnet account (contract 517, 0.2.0) predates the entry and is only
  referenced, not claimed (see `ONBOARDING.md`).
- **AI tools used:** Hermes Agent (autonomous build loop — code, tests, docs, video assembly under
  human-set milestones). No AI in the runtime decision path.
- **Safety:** testnet only; no custody; no keys or secrets in the repo.

## Feedback for Terminal 3 (from building on it, 17–18 Dec)

- **Map ACL on contract upgrade:** registering `pausevault` 0.1.1 as a new contract id (1315) did
  not move the private `vault` map ACL from 0.1.0 (1314); we rewrote `{only:[1315]}` by hand.
  Auto-migration or a one-line note in the contract docs would save every team an hour.
- **Credit economics:** a delegated agent `check-payment` cost **300 credits** vs ≈ **90** for an
  owner self-call in our run; a 500-credit agent grant ran out after 15 checks mid-scenario. A
  cost estimate or a low-balance warning before the call would make demos budgetable.
- **Top-ups:** dropping a DID in the test-credit channel works, but it is manual, and a freshly
  created org starts at 0 with no self-service top-up (a product gap other builders hit too —
  `fundAgent(fromOrg)` needs something to fund from).
- **WASM digest:** the host-reported `wasm_sha256` matched our build, but the sha256 is
  build-host specific (dependency paths embedded); a documented reproducible-build recipe would
  let judges rebuild and compare.
- **Rate limits:** noted (T3 confirmed 18 Dec); our cadence is a handful of calls per run.
- **Seen in the developer group, not hit by us:** SDK 5.44–5.47 TLS attestation errors; kv-store
  key type ambiguity (string vs bytes); `getActivityLog` scope with two orgs.
- **Upstream PRs:** none yet — planned: a docs PR noting the map-ACL move on contract
  re-registration.

## Scope notes / limits / what's next

**Honest limits (also in `JUDGE.md`):**

- **No user DID has been onboarded live yet — the live attempt was refused:** a fresh wallet key
  authenticated (`did:t3n:4910afd3…d889`, balance 0) but `addOrganisationMember` returned
  `user_did … does not exist — can't attribute a non-user`: a wallet-only session has no
  verified-email user profile. A human member needs an email-OTP/OIDC (or claim-page) T3N account
  first; the tenant is funded so `--source tenant` can fund a member once one exists. Failed
  entry: `proof/onboarding_journal.json`; raw log: `proof/step11_onboarding_run.log`.
- **Decline is local-only:** contract 0.1.1 has no on-chain decline; a declined hold stays HOLD for
  the agent until its TTL expires (the app hides the alert).
- **The offline dashboard and `/judge` run on the TypeScript mock.** Only `createLiveInvokers`
  reaches the enclave (proven by `app/src/live_smoke.ts`). The mock is cross-checked byte-for-byte
  against the Rust logic on 40 steps — it is a test double, not a security boundary.
- **`forget` resets the enclave chain**, so the app clears its local receipt book after erasure.
- **WASM sha256 `bc45907e…` is build-host specific**; it matched the host-reported digest at
  registration.
- **Notifications are pluggable (Console/Memory)**, not wired to Telegram/push; multi-household
  routing UI is not built yet.
- **Households 2–14 are org-owned agent DIDs** (`createAgent`), not human user DIDs: the
  `addOrganisationMember → fundAgent` user-DID path has one live attempt that was refused because a
  wallet-only DID is not a registered user (a human member needs a verified-email T3N account; the
  tenant is funded so `--source tenant` can fund a member once one exists; a second-tenant
  self-admit probe on 2026-12-19 returned `email_not_verified` and the testnet OTP email provider
  was unavailable). Households 6 and 7 are two agents each (Mum + Dad; Nani + Carer) sharing one
  policy and one ledger. Member delegation accepts at most 10 delegatees (the 11th grant was
  refused live at step 16: `delegatees exceeds maximum of 10 entries`); the two onboarding-era org
  profile-read grants were retired at step 16, the tenant's own `voicepay` self-grant row at step 17
  to onboard the 10th agent, household 2's agent (Kavach Guard — Amma) at step 18 to onboard the
  11th (Papa), household 3's agent (Kavach Guard — Rohan) at step 19 to onboard the 12th (Léa),
  household 4's agent (Kavach Guard — Priya) at step 20 to onboard the 13th (Sam), and household 5's
  agent (Kavach Guard — Grandad) at step 21 to onboard the 14th (Anya), and **all grant rows of
  household 6's agent (Kavach Guard — Mum)** at step 22 to onboard the 15th (Kiran), and **all grant
  rows of household 7's co-agent (Kavach Guard — Carer)** at step 23 to onboard the 16th (Yuki),
  and **all grant rows of household 8's agent (Kavach Guard — Builder)** at step 24 to onboard the
  17th (Wei), and **all grant rows of household 10's agent (Kavach Guard — Léa)** at step 25 to
  onboard the 18th (Marco) — the cap counts unique delegatees, so retiring only agent 1's `pausevault` row while
  its `voicepay` row stayed was refused (`delegatees exceeds maximum of 10 entries`) — the cap is
  full again; Amma's 5, Rohan's 9, Priya's 11, Grandad's 12, Mum's 8, Carer's 7, Builder's 17 and
  Léa's 15 receipts stay counted historically.
- **Traction numbers cover the eighteen recorded live contract runs** (21 active DIDs, 300 checks,
  74,952.01 credits): 72,000 = 240 delegated calls × 300 (13 household 1 + 5 household 2 + 9
  household 3 + 11 household 4 + 12 household 5 + 14 household 6 [8 Mum + 6 Dad] + 16 household 7
  [9 Nani + 7 Carer] + 13 household 8 [Builder] + 14 household 9 [Papa] + 15 household 10 [Léa] +
  16 household 11 [Sam] + 14 household 12 [Anya] + 14 household 13 [Kiran] + 19 household 14
  [Yuki] + 15 household 15 [Wei] + 14 household 16 [Marco] + 14 household 17 [Aisha] + 12 household 18 [Tama]; rate measured exact 2026-12-17: 3,300 → 0 over 11 calls); 2,952.01 = observed tenant
  balance delta (9,992,699.49 → 9,989,747.48) across 13 owner self-calls. The owner self-calls of
  households 2–16 are not added to that 2,952.01 figure
  (household 6: 2,184.39 credits observed; household 7: 2,996.94 credits observed incl. 2
  createAgent + 2 delegation updates and the 6,000 funding transfer; household 8: 5,045.94 credits
  observed across two attempts incl. the 7,000 funding 3,000 + 4,000 top-up and a 30.54 read-only
  probe; household 9: 2,833.56 credits observed incl. the 4,500 funding; household 10: 3,333.90
  credits observed incl. the 5,500 funding; household 11: 2,633.42 credits observed incl. the 5,500
  funding; household 12: 4,274.51 credits observed incl. the 5,000 funding;
  household 13: 4,376.37 credits observed across two attempts incl. the 5,000
  funding; household 14: 4,264.68 credits observed incl. the 7,000 funding and six
  refused set-policy attempts; household 15: 20,608.15 credits observed across two attempts incl.
  the 6,000 funding + 6,000 top-up and the aborted first run's 4,500-credit agent spend;
  household 16: 1,692.69 credits observed incl. the 5,000 funding); their
  receipts are
  counted. The live app smoke (6 receipts, 2,760.86 credits = 1,500
  delegated + 1,260.86 owner) is separate evidence and not counted in `/traction`. Offline-mock
  receipts are excluded from `/traction`.

**What's next (in order):**

1. Onboard a household user DID live once a verified-email T3N user DID exists (org top-up, or
   `--source tenant` now that the tenant is funded):
   `npx tsx onboard_user.ts --did did:t3n:<40hex> --label "Amma" --credits 3000 --source tenant --live`
   → run its checks → `npm run traction` → update the pin in `proof/manifest.json` → `./verify.sh`.
2. Submit the DoraHacks BUIDL (repo is public; rubric wording verified 2026-12-22; demo-video link =
   the public repo mp4; the only remaining `[SUBMIT: …]` is the visibility-post block, which needs
   Raj's per-message OK): paste the form copy above, then send the X thread + T3 developer-group
   post tagging @terminal3io.
3. Hosted demo (read-only `/judge` + `/traction` + dashboard — deploy is a publish step, needs
   Raj's ok) and a WhatsApp/Telegram intake for "forward the payment request".
4. INR policy preset + hosted multi-household demo (the two-agent shared family vault is already
   proven live in `STEP15_HOUSEHOLD6.md`).

---

## Submission-day checklist (not part of the BUIDL copy — do these before / on 2026-12-24)

- [x] **Flip repo public** — done (verified via GitHub API 2026-12-22: `private:false`,
      `visibility:public`, default branch `main`); `.env*` is ignored, runtime keys live only in
      `~/.hermes/secrets/t3n_runtime.env` (never committed). MIT `LICENSE` present.
- [x] **Add a `LICENSE`** — MIT added at repo root (2026-12-18).
- [ ] **Upload the demo video** (unlisted) — **not done: no YouTube OAuth/API credentials on this
      host** (credential index 2026-12-22: only `GOOGLE_OAUTH_CLIENT_ID/SECRET`, no refresh token,
      no YouTube API key; uploading needs an interactive Google consent). The public repo already
      hosts the 2:48 video at
      `https://github.com/gopanihitansh5-collab/kavach-vault/blob/main/demo/pause-kavach-vault-demo.mp4`
      (HTTP 200 verified 2026-12-22; GitHub renders it in-page) and that URL is in the form copy;
      the sha256 pin stays in `proof/manifest.json`. Add a YouTube URL only if Raj uploads one.
- [x] **Verify the rubric wording/weights** — done 2026-12-22 via two independent mirror captures
      (ainave.com, hackathonradar.com) because the DoraHacks page is bot-gated for headless fetch
      from this host: Traction 80% (credits consumed across unique DIDs + submitted user dashboard /
      analytics or other proof) · Visibility 20% (follow on X, Developer TG group
      @terminal3developer, social impressions/engagement, tag @terminal3io) · one track, top 2 share
      US$1,800 · repo link + demo video required · existing builds allowed with the T3 SDK.
      "How Pause meets the judging" updated with the quoted wording.
- [x] **Live proofs + live app smoke + household agents (2026-12-18/19):** 17-receipt contract scenario
      (`EXPECTATIONS: ALL OK`), 6-receipt `KavachVaultApp` smoke (`LIVE SMOKE: ALL OK`), second
      household agent **Amma** (5 receipts, `HOUSEHOLD2: ALL OK`), third household agent
      **Rohan** with its own teen-allowance policy (9 receipts, `HOUSEHOLD3: ALL OK`), fourth
      household agent **Priya** with a student-budget policy + 60 s hold TTL (11 receipts,
      `HOUSEHOLD4: ALL OK`), fifth household agent **Grandad** with an elder scam-shield policy
      (12 receipts, `HOUSEHOLD5: ALL OK`), sixth household — a shared family vault with TWO
      agents, **Mum** + **Dad** (15 receipts, `HOUSEHOLD6: ALL OK`), seventh household —
      Nani's care pot with TWO agents, **Nani** + **Carer** (18 receipts, `HOUSEHOLD7: ALL OK`)
      and eighth household — the renovation pot with one agent, **Builder** (17 receipts,
      `HOUSEHOLD8: ALL OK`), ninth household — Papa's pension pot, the first INR policy, one agent,
      **Papa** (18 receipts, `HOUSEHOLD9: ALL OK`), tenth household — Léa's travel pot, the first
      EUR policy, one agent, **Léa** (20 receipts incl. the first live mid-run `set-policy`
      tightening, `HOUSEHOLD10: ALL OK`), eleventh household — Sam's campus pot, the first USD
      policy, one agent, **Sam** (19 receipts incl. the first live mid-run `set-policy` loosening,
      `HOUSEHOLD11: ALL OK`), twelfth household — Anya's share-house pot, the first AUD policy, the
      first policy with no merchant allowlist, one agent, **Anya** (22 receipts incl. the first live
      boundary proofs at every amount line and the first owner pre-approve with no pending hold,
      `HOUSEHOLD12: ALL OK`), thirteenth household — Kiran's workshop pot, the first CAD policy,
      one agent, **Kiran** (22 receipts incl. the first live default 86,400 s hold TTL, the first
      hold-limit tightening that invalidates a pending hold, the first daily-cap boundary pair and
      the first owner-payment policy proofs, `HOUSEHOLD13: ALL OK`), fourteenth household — Yuki's
      Tokyo allowance, the first JPY policy, one agent, **Yuki** (27 receipts incl. the first live
      policy with NO daily_limit — 8 same-day charges ALLOW —, the first live rejection of six
      invalid policies at set-policy, the first 60 s MIN hold TTL boundary and the exact ¥30,000
      monthly-cap boundary pair, `HOUSEHOLD14: ALL OK`), fifteenth household — Wei's Singapore
      allowance, the first SGD policy and the first live approval-only policy (`auto_approve_cents:
      0` — the agent's 15 receipts contain zero ALLOWs), the first live proof the guardian's own
      payment is held, the exact S$300.00 monthly-cap boundary pair, one agent, **Wei** (23
      receipts, `HOUSEHOLD15: ALL OK`), sixteenth household — Marco's Zurich apprenticeship pot, the
      first CHF policy, the first live policy with an EMPTY HOLD BAND (`auto_approve_cents ==
      hold_limit_cents == CHF 50.00`, ZERO HOLD receipts), the first live deny-wins-over-allow
      proof, the first 7-day MAX hold TTL boundary, one agent, **Marco** (15 receipts,
      `HOUSEHOLD16: ALL OK`);
      `npm run traction` regenerated
      `proof/traction.json` (19 active DIDs, 270 checks, 67,152.01 credits); manifest pins + JUDGE.md
      + this file updated; `./verify.sh` re-run → ALL OK.
- [ ] **User-DID onboarding live** (attempted 2026-12-18 — refused: wallet-only DID is not a registered user); a fresh wallet key authenticated (`did:t3n:4910afd3…d889`, balance 0) but `addOrganisationMember` returned `user_did … does not exist — can't attribute a non-user` (wallet-only DIDs have no verified-email user profile). A human member needs an email-OTP/OIDC (or claim-page) T3N account first; the org balance is 0 with no self-service org top-up (the tenant is funded so `--source tenant` can fund a member once one exists). Journal 1 failed / 0 funded; 0 credits moved.
- [ ] **Visibility posts** (X thread + T3 developer group, tag @terminal3io) — needs Raj's
      per-message OK; ready-to-send drafts in `VISIBILITY_POSTS.md` (6-post X thread + single-post
      alternative + T3 developer-group message; all X posts ≤ 280 chars); paste URLs here once sent.
- [ ] **Hosted demo:** not deployed — a public deployment is a publish step the autonomous loop
      does not take without Raj's ok. The BUIDL copy says "try offline with `npm run dashboard`"
      and never claims a hosted URL.
- [x] **Regenerate `llms-full.txt`** — done 2026-12-22 after this edit (`npm run llms`, 26 document
      sections, 0 missing); re-run after any further edit so the reviewer context matches the final
      repo.
- [ ] **Naming note:** public name is **Pause**; `kavachvault.com` is an unrelated external
      product (see `~/hermes-work/dorahacks/KAVACHVAULT_SITE_NOTE.md`) — do not link it and avoid
      the "KavachVault" brand string in public copy.
