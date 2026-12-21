# Judge guide — Pause (Kavach Family Vault)

**Submission:** Terminal 3 Build+Scale Agent Micro Grant · deadline 2026-12-24 21:29 IST
**Repo:** `gopanihitansh5-collab/kavach-vault` (private until submission, then public)
**One-line pitch:** a family payment policy sealed inside a T3N enclave — the AI/voice agent can only
ask `check-payment` and gets `ALLOW | HOLD | BLOCK` + reason codes + a hash-chained receipt; the
rules, trusted payees, limits and safe word never leave the vault.

This file is the "everything is real" proof table: every claim below is tied to a file in this repo
and a command you can run. Nothing is a mock-up dressed as a result — and the one thing that has
**not** been proven live yet is labelled **pending**.

## Verify it in one command

```bash
npm ci && ./verify.sh
```

`./verify.sh` runs, for real: the TypeScript suite (60 tests), `tsc`, the Rust contract's 25 native
tests, the receipt-verifier self-test, the 17-receipt offline demo, a fresh Rust→fixture regeneration
that is byte-compared with the committed 40-step parity fixture, the WASM digest (when locally
built) and the sha256 of every artifact pinned in `proof/manifest.json` (including the demo mp4).
It writes `proof/verify_last.json` + `proof/verify_last.log` and exits non-zero if anything fails.
CI runs the same script on every push (`.github/workflows/ci.yml`).

Judge console (offline, no network, no credits): `npm run dashboard` → `http://127.0.0.1:8787/judge`
→ the live proof pack rendered from `proof/manifest.json`, `proof/verify_last.json` and the raw proof
files (`/proof/<file>`). A rendered snapshot is committed at `proof/judge_page.html`.

### Last recorded run (`proof/verify_last.json`, 2026-12-21 03:01 UTC)

```
✓ ts-tests             60 passed, 0 failed (72.4s)
✓ typecheck            clean (2.7s)
✓ rust-tests           25 passed, 0 failed (5.8s)
✓ receipts-selftest    all assertions passed (canonical body, tamper, gap, genesis) (0.8s)
✓ offline-demo         17 receipts, chain verified, forget deleted 9, DEMO: ALL OK (7s)
✓ rust-ts-parity       40/40 steps byte-identical · fixture sha256 4842b8509560… (0.5s)
✓ wasm-digest          233,156 B · sha256 bc45907ed900… matches recorded build (0s)
✓ pinned-artifacts     39 pinned artifacts match sha256 (0.4s)

VERIFY: ALL OK — 8 checks in 89.92s
```

Environment: node v26.12.1 · npm 11.20.0 · cargo 1.100.1 · rustc 1.100.1 · linux x64.

## "Everything is real" proof table

Machine-readable source of this table: `proof/manifest.json` (same entries, statuses, evidence).
Totals: **27 claims — 19 live on testnet, 7 verified offline, 1 pending.**

| # | Claim | Status | Evidence | Reproduce |
|---|---|---|---|---|
| 1 | Tenant, org **Kavach Labs** and org-owned agent **Kavach Guard** are live on T3N testnet; the agent acted for the tenant under delegation (`authorized:true, markers_sent:2, markers_unresolved:0, provider_status:200`). | **live** | `ONBOARDING.md` | `npx tsx quickstart.ts` · `npx tsx state2.ts` |
| 2 | **KavachVault 0.1.1** is registered as `pausevault`, **contract_id 1315**; the private `vault` map ACL moved 1314→1315; the agent grant is narrowed to `check-payment` v0.1.1 only. | **live** | `STEP7_CONTRACT.md`, `proof/step7_contract_run.log` | `npx tsx state2.ts`; re-register with `step7_deploy.ts` |
| 3 | Contract is a self-contained Rust→WASM component: **233,156 B**, sha256 `bc45907e…`; host-reported `wasm_sha256` matched the built artifact. Imports only tenant-context, logging, kv-store — **no HTTP**. | **verified** | `STEP7_CONTRACT.md`, `contract/README.md`, `contract/src/lib.rs`, `contract/wit/world.wit` | `cd contract && cargo build --target wasm32-wasip2 --release && sha256sum target/…/kavach_vault.wasm` |
| 4 | **25 native Rust tests**: every reason code, band boundary, hold lifecycle, daily/monthly cap, UTC rollover, caller rule, SHA-256 vectors, chain linkage/tamper. | **verified** | `contract/tests/logic.rs`, `contract/src/logic.rs` | `./verify.sh` (or `cd contract && cargo test`) |
| 5 | **17 live receipts** on contract 1315 (2026-12-18 run): ALLOW/HOLD/BLOCK with expected reasons, agent self-approval refused (`approval_requires_owner`), owner approve → ALLOW, replay → `duplicate_payment`, 6th daily charge → `daily_limit_reached`, `monthly_limit_exceeded` BLOCK; chain verified genesis→head `bc0a854f…` = `status.chain.head`. | **live** | `proof/step7_contract_run.log`, `STEP7_CONTRACT.md`, `receipts.ts` | `npx tsx receipts_check.ts`; replay `npx tsx step7_invoke.ts` (spends credits) |
| 6 | `forget` erased the vault: **9 rows deleted**, `complete:true`; `status` afterwards: `has_policy:false, chain.seq:0`; an agent check then returned **BLOCK `no_policy`** and the owner re-provisioned the policy. | **live** | `proof/step7_contract_run.log`, `STEP7_CONTRACT.md` | `grep -n -A2 forget proof/step7_contract_run.log` |
| 7 | TS mock reproduces the Rust contract **byte-for-byte on a 40-step parity scenario** (all 15 reason codes, 3 verdicts, 3 error kinds, forget, re-seal); fixture generated by `contract/examples/simulate.rs` from the same `logic.rs` compiled into the WASM. | **verified** | `app/tests/fixtures/parity_scenario.json`, `parity_expected.json`, `contract/examples/simulate.rs`, `app/tests/rust_parity.test.ts` | `./verify.sh` (regenerates + byte-compares; runs parity tests) |
| 8 | `KavachVaultApp` workflow works offline end-to-end: check → HOLD alert → owner approve → ALLOW, receipt book with SHA-256 chain verification, **17-receipt** demo (6 ALLOW / 5 HOLD / 6 BLOCK), head `d48eecd1…`, `forget` deleted 9 and cleared local books. | **verified** | `proof/step8_app_demo.log`, `proof/step8_app_state.json`, `proof/step8_dashboard.html`, `STEP8_APP.md`, `app/src/vaultClient.ts` | `node --import tsx app/src/demo.ts` |
| 9 | Offline demo server renders the guardian dashboard **and** this judge proof pack from the same app code and the proof artifacts on disk; `/judge` recomputes sha256 of every artifact at request time. | **verified** | `app/src/demoServer.ts`, `app/src/dashboard.ts`, `app/src/judge.ts`, `app/tests/dashboard_server.test.ts`, `app/tests/judge.test.ts` | `npm run dashboard` → `http://127.0.0.1:8787/judge` |
| 10 | Remaining live contract proofs ran on 2026-12-18: `monthly_limit_exceeded` BLOCK (p-12), invalid-input refusal (HTTP 400 for `amount_cents: 0`), funded-agent grant-boundary refusal (HTTP 403 for agent `set-policy` and `forget`), after-forget agent check → BLOCK `no_policy` + re-provision. | **live** | `proof/step7_contract_run.log`, `STEP7_CONTRACT.md`, `contract/tests/logic.rs` | `npx tsx step7_invoke.ts` (spends credits) |
| 11 | Live app path works end-to-end: `KavachVaultApp` → `createLiveInvokers` → contract 1315 — **6 live receipts** (ALLOW, HOLD, self-approve refused, BLOCK, owner approve → ALLOW, replay BLOCK), guardian alert notified, chain verified head `55ec8546…`, `forget` deleted 5, re-provisioned. `LIVE SMOKE: ALL OK`. | **live** | `proof/step8_live_smoke.log`, `proof/step8_live_smoke_state.json`, `STEP8_APP.md`, `app/src/live_smoke.ts` | `npx tsx app/src/live_smoke.ts` (spends credits) |
| 12 | **Demo video, 2:48** (16 scenes, 1280×720 H.264, sha256 `32b8f230…` pinned in `manifest.pinned`): recorded from real runs — the offline 17-receipt dashboard workflow (hold → guardian approve → two blocks), the real `./verify.sh` summary, the real `app/src/demo.ts` transcript and `/judge`. | **verified** | `demo/pause-kavach-vault-demo.mp4`, `demo/README.md`, `demo/recording.json`, `demo/record.mjs` | watch the mp4 · `node demo/record.mjs` to re-record |
| 13 | **Household onboarding + traction dashboard:** `addOrganisationMember → fundAgent(fromOrg)` plan/execution with an idempotent journal (funded DIDs skipped, failures resume), and `/traction` derives unique DIDs × checks × credits from the real run logs — **17 active DIDs, 232 checks (185 agent + 47 owner), 72/60/100 verdicts, 58,452.01 credits**; the journal holds the one live attempt (failed at the directory gate) and the page renders it as a queued, not-onboarded row; deterministic snapshot `proof/traction.json` pinned (`6ea9741a…`). | **verified** | `app/src/onboarding.ts`, `app/src/traction.ts`, `app/tests/onboarding.test.ts`, `app/tests/traction.test.ts`, `proof/traction.json`, `proof/onboarding_journal.json`, `STEP9_ONBOARDING.md` | `node --import tsx --test app/tests/onboarding.test.ts app/tests/traction.test.ts` · `npm run traction` · `npm run dashboard` → `/traction` |
| 14 | **Org-funded user DIDs — live onboarding attempted and refused at the directory gate:** a fresh wallet key authenticated (DID `did:t3n:4910afd3…d889`, balance 0) but `addOrganisationMember` returned `user_did … does not exist — can't attribute a non-user` — a wallet-only session has no verified-email user profile. The org balance is still 0; a human member needs an email-OTP/OIDC (or claim-page) account first, then `onboard_user.ts --live --source tenant` is ready. | **pending** | `proof/step11_onboarding_run.log`, `proof/onboarding_journal.json`, `STEP11_ONBOARDING_ATTEMPT.md`, `BLOCKERS.md`, `STEP9_ONBOARDING.md`, `onboard_user.ts` | `npx tsx onboard_user.ts --did <registered user DID> --label Amma --credits 3000 --source tenant --live` |
| 15 | **Second household agent DID live:** org-owned **Kavach Guard — Amma** (`did:t3n:7782ef2d…fc07`) created with `createAgent`, funded 3,000 (+2,000), granted `check-payment` v0.1.1 only, ran **5 live receipts** (ALLOW, HOLD, BLOCK `merchant_blocked`, BLOCK `amount_above_hold_limit`, self-approve refused) — chain verified head `f28e00b6…`; `HOUSEHOLD2: ALL OK`. | **live** | `proof/step10_household2_run.log`, `proof/step10_household2_state.json`, `STEP10_HOUSEHOLD2.md`, `step10_household2.ts` | `npx tsx step10_household2.ts` (reuses agent 2; spends credits) |
| 16 | **Third household agent DID live, own teen-allowance policy:** org-owned **Kavach Guard — Rohan** (`did:t3n:ec13a5f0…2e99`) created with `createAgent`, funded 3,500, granted `check-payment` v0.1.1 only, policy `policy_teen.json` (auto ≤ £5, hold ≤ £15, £40/month, 3 txns/day, vape-shop blocked), ran **9 live receipts** — ALLOW ×3, HOLD ×2 (`approval_requires_owner`), BLOCK `merchant_blocked`, `amount_above_hold_limit`, `category_not_allowed`, `daily_limit_reached`; chain verified head `8bd94d45…`; `HOUSEHOLD3: ALL OK`. | **live** | `proof/step12_household3_run.log`, `proof/step12_household3_state.json`, `STEP12_HOUSEHOLD3.md`, `step12_household3.ts`, `contract/examples/policy_teen.json` | `npx tsx step12_household3.ts` (reuses agent 3; spends credits) |
| 17 | **Fourth household agent DID live, own student-budget policy with a 60 s hold TTL:** org-owned **Kavach Guard — Priya** (`did:t3n:71182db3…1228`) created with `createAgent`, funded 3,500 (seq 36063), granted `check-payment` v0.1.1 only, policy `policy_student.json` (auto ≤ £10, hold ≤ £40, £120/month, 3 txns/day, merchant allowlist, 60 s TTL), ran **11 live receipts** — ALLOW ×3, HOLD ×3 (incl. `approval_requires_owner` and the `hold_expired` renewal after the real 60 s TTL), BLOCK ×5 (`hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`, `merchant_blocked`, `daily_limit_reached`) — the **first live proofs** of `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch` and `hold_expired`; chain verified head `1d6fba96…`; `HOUSEHOLD4: ALL OK`. | **live** | `proof/step13_household4_run.log`, `proof/step13_household4_state.json`, `STEP13_HOUSEHOLD4.md`, `step13_household4.ts`, `contract/examples/policy_student.json` | `npx tsx step13_household4.ts` (reuses agent 4; spends credits; 60 s TTL pause) |
| 18 | **Fifth household agent DID live, own elder scam-shield policy:** org-owned **Kavach Guard — Grandad** (`did:t3n:8e80c680…a533`) created with `createAgent`, funded 3,500 (seq 36544), granted `check-payment` v0.1.1 only, policy `policy_senior.json` (auto ≤ £8, hold ≤ £50, £200/month, 4 txns/day, six-merchant allowlist, four scam merchants blocked), ran **12 live receipts** — ALLOW ×4, HOLD ×2 (`guardian_approval_required`, `approval_requires_owner`), BLOCK ×6 (`merchant_blocked` for `gift-cards` and `tech-support`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `daily_limit_reached`); chain verified head `aac247a0…`; `HOUSEHOLD5: ALL OK`. | **live** | `proof/step14_household5_run.log`, `proof/step14_household5_state.json`, `STEP14_HOUSEHOLD5.md`, `step14_household5.ts`, `contract/examples/policy_senior.json` | `npx tsx step14_household5.ts` (reuses agent 5; spends credits) |
| 19 | **Sixth household — one shared family vault, TWO agents:** org-owned **Kavach Guard — Mum** (`did:t3n:ee73dce0…b5265`) and **Kavach Guard — Dad** (`did:t3n:3f204786…73c73b`) created with `createAgent`, each funded 3,000 (seq 36992, 36993), each granted `check-payment` v0.1.1 only, both acting under ONE policy (`policy_family.json`: auto ≤ £12, hold ≤ £50, £120/month, 8 payments/day, six-merchant allowlist, `bet365` / `casino` / `crypto-exchange` blocked) and ONE ledger; ran **15 live receipts** — ALLOW ×8, HOLD ×2 (incl. `approval_requires_owner`: a sibling agent cannot approve), BLOCK ×5 (`duplicate_payment`, `merchant_blocked`, `amount_above_hold_limit`, `daily_limit_reached` and `monthly_limit_exceeded` both enforced across the two agents); chain verified head `8022bf13…`; `HOUSEHOLD6: ALL OK`. | **live** | `proof/step15_household6_run.log`, `proof/step15_household6_state.json`, `STEP15_HOUSEHOLD6.md`, `step15_household6.ts`, `contract/examples/policy_family.json` | `npx tsx step15_household6.ts` (reuses agents 6 + 7; spends credits) |
| 20 | **Seventh household — Nani's care pot, TWO agents, 60 s hold TTL:** org-owned **Kavach Guard — Nani** (`did:t3n:2501f4c6…b39d0b`) and **Kavach Guard — Carer** (`did:t3n:c273dd4c…efe403`) created with `createAgent`, each funded 3,000 (seq 37965, 37966), each granted `check-payment` v0.1.1 only, both acting under ONE care policy (`policy_care.json`: auto ≤ £10, hold ≤ £45, £90/month, 6 payments/day, six-merchant allowlist, `gift-cards` / `crypto-exchange` / `bet365` blocked, 60 s hold TTL) and ONE ledger; ran **18 live receipts** — ALLOW ×6, HOLD ×4, BLOCK ×8 — incl. the **first live auto-minted hold id** (`hold-1`, requested with no `payment_id`; delegated self-approve refused; owner-approved), a real **`hold_expired` renewal + owner approval** after the 60 s TTL, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, and `daily_limit_reached` + `monthly_limit_exceeded` enforced across both agents; chain verified head `bc54b978…`; `HOUSEHOLD7: ALL OK`. Live platform finding: member delegation caps at **10 delegatees** (the 11th grant was refused; the two onboarding-era org profile-read grants were retired to onboard Carer). | **live** | `proof/step16_household7_run.log`, `proof/step16_household7_state.json`, `STEP16_HOUSEHOLD7.md`, `step16_household7.ts`, `contract/examples/policy_care.json` | `npx tsx step16_household7.ts` (reuses agents 8 + 9; spends credits; 60 s TTL pause) |
| 21 | **Eighth household — the renovation pot, ONE agent, 60 s hold TTL:** org-owned **Kavach Guard — Builder** (`did:t3n:8ab52074…0952`) created with `createAgent`, funded 3,000 (seq 38389) + 4,000 top-up (seq 38411), granted `check-payment` v0.1.1 only, acting under `policy_renovation.json` (auto ≤ £50, hold ≤ £500, £1,000/month, 4 payments/day, six-merchant allowlist, `crypto-exchange` / `gift-cards` blocked, 60 s hold TTL); ran **17 live receipts** — ALLOW ×4, HOLD ×5, BLOCK ×8 — incl. the **first live proof that an expired hold cannot be approved even by the owner** (the owner's post-TTL approval is refused with `hold_expired` and the hold is renewed, then approved inside the fresh TTL), a minted hold id (`hold-1`), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `0c8a58c7…`; `HOUSEHOLD8: ALL OK`. Platform finding: onboarded by **retiring the tenant's onboarding-era `voicepay` self-grant row** to free a delegatee slot at the 10-delegatee cap (cap full again). | **live** | `proof/step17_household8_run.log`, `proof/step17_household8_state.json`, `STEP17_HOUSEHOLD8.md`, `step17_household8.ts`, `contract/examples/policy_renovation.json` | `npx tsx step17_household8.ts` (reuses agent 10; spends credits; 60 s TTL pause) |
| 22 | **Ninth household — Papa's pension pot, ONE agent, the FIRST INR policy, 60 s hold TTL:** org-owned **Kavach Guard — Papa** (`did:t3n:1ee5f349…1ccd`) created with `createAgent`, funded 4,500 (seq 39014), granted `check-payment` v0.1.1 only, acting under `policy_inr_pot.json` (INR: auto ≤ ₹500, hold ≤ ₹5,000, ₹15,000/month, 4 payments/day, six-merchant allowlist, `zerodha` / `dream11` / `crypto-exchange` / `gift-cards` blocked, 60 s hold TTL); ran **18 live receipts** — ALLOW ×4, HOLD ×5, BLOCK ×9 — incl. a live **`currency_mismatch`** (GBP request against the INR pot), an expired-hold owner approval refused (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `aa874db0…`; `HOUSEHOLD9: ALL OK`. Platform finding: onboarded by **retiring household 2's agent (Kavach Guard — Amma)** to free a delegatee slot at the 10-delegatee cap (cap full again; Amma's 5 receipts stay pinned). | **live** | `proof/step18_household9_run.log`, `proof/step18_household9_state.json`, `STEP18_HOUSEHOLD9.md`, `step18_household9.ts`, `contract/examples/policy_inr_pot.json` | `npx tsx step18_household9.ts` (reuses agent 11; spends credits; 60 s TTL pause) |
| 23 | **Tenth household — Léa's travel pot, ONE agent, the FIRST EUR policy, and the FIRST live mid-run `set-policy` tightening:** org-owned **Kavach Guard — Léa** (`did:t3n:d9313dd6…4893`) created with `createAgent`, funded 5,500 (seq 39473), granted `check-payment` v0.1.1 only, acting under `policy_travel_eur.json` (EUR: auto ≤ €30, hold ≤ €300, €1,200/month, 5 payments/day, six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `atm-cash` blocked, 60 s hold TTL); ran **20 live receipts** — ALLOW ×5, HOLD ×6, BLOCK ×9 — incl. a live **`currency_mismatch`** (GBP request against the EUR pot), the **FIRST live mid-run `set-policy` tightening** (after 14 receipts the owner lowers auto ≤ €30 → ≤ €10 with NO `forget`: the same €18 cafe charge that auto-approved at seq 1 opens a HOLD at seq 15 while the ledger — spent 60,800 — and the chain continue untouched), an expired-hold owner approval refused (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `054eba66…`; `HOUSEHOLD10: ALL OK`. Platform finding: onboarded by **retiring household 3's agent (Kavach Guard — Rohan)** to free a delegatee slot at the 10-delegatee cap (cap full again; Rohan's 9 receipts stay pinned). | **live** | `proof/step19_household10_run.log`, `proof/step19_household10_state.json`, `STEP19_HOUSEHOLD10.md`, `step19_household10.ts`, `contract/examples/policy_travel_eur.json`, `contract/examples/policy_travel_eur_tight.json` | `npx tsx step19_household10.ts` (reuses agent 12; spends credits; 60 s TTL pause) |
| 24 | **Eleventh household — Sam's campus pot, ONE agent, the FIRST USD policy, and the FIRST live mid-run `set-policy` loosening:** org-owned **Kavach Guard — Sam** (`did:t3n:839b6023…126b`) created with `createAgent`, funded 5,500 (seq 39898), granted `check-payment` v0.1.1 only, acting under `policy_campus_usd.json` (USD: auto ≤ $25, hold ≤ $250, $600/month, 5 payments/day, six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `betting` blocked, 60 s hold TTL); ran **19 live receipts** — ALLOW ×3, HOLD ×4, BLOCK ×9 — incl. a live **`currency_mismatch`** (GBP request against the USD pot), the **FIRST live mid-run `set-policy` loosening** (the owner first tightens auto ≤ $25 → ≤ $10, the $18 canteen charge opens a HOLD at seq 15; the owner then loosens auto ≤ $10 → ≤ $40 with NO `forget` and the same $18 charge auto-approves at seq 16 while the ledger and the chain continue untouched), an expired-hold owner approval refused (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded`; chain verified head `f5822e5b…`; `HOUSEHOLD11: ALL OK`. Platform finding: onboarded by **retiring household 4's agent (Kavach Guard — Priya)** to free a delegatee slot at the 10-delegatee cap (cap full again; Priya's 11 receipts stay pinned). | **live** | `proof/step20_household11_run.log`, `proof/step20_household11_state.json`, `STEP20_HOUSEHOLD11.md`, `step20_household11.ts`, `contract/examples/policy_campus_usd.json`, `contract/examples/policy_campus_usd_tight.json`, `contract/examples/policy_campus_usd_loose.json` | `npx tsx step20_household11.ts` (reuses agent 13; spends credits; 60 s TTL pause) |
| 25 | **Twelfth household — Anya's share-house pot, ONE agent, the FIRST AUD policy, the FIRST policy with NO merchant allowlist (open payee list), and the FIRST live boundary proofs at every amount line:** org-owned **Kavach Guard — Anya** (`did:t3n:6238c6c6…28e6`) created with `createAgent`, funded 5,000 (seq 40396), granted `check-payment` v0.1.1 only, acting under `policy_sharehouse_aud.json` (AUD: auto ≤ A$20, hold ≤ A$200, A$500/month, 10 payments/day, categories rent / groceries / transport / utilities / food, `casino` / `crypto-exchange` / `gift-cards` blocked, **no `allowed_merchants` key**, 60 s hold TTL); ran **22 live receipts** — ALLOW ×8, HOLD ×7, BLOCK ×7 — incl. **boundary pairs** (amount == auto A$20.00 → ALLOW vs +1 cent → HOLD; amount == hold line A$200.00 → HOLD vs +1 cent → BLOCK `amount_above_hold_limit`; spent 48,000 + 2,000 == the A$500.00 monthly cap → ALLOW vs +1 cent → BLOCK `monthly_limit_exceeded`), a never-listed merchant (`opal-card`) accepted while `casino` is still blocked (open payee list), the **FIRST live proof that an owner `guardian_approved` request for an unknown payment creates a HOLD instead of executing** (seq 15, then approved at seq 16), a live **`currency_mismatch`** (GBP request against the AUD pot), an expired-hold owner approval refused (`hold_expired`, hold renewed), a minted hold id (`hold-1`), `hold_mismatch`, `duplicate_payment`, `category_not_allowed` and `approval_requires_owner`; chain verified head `067ca36b…`; `HOUSEHOLD12: ALL OK`. Platform finding: onboarded by **retiring household 5's agent (Kavach Guard — Grandad)** to free a delegatee slot at the 10-delegatee cap (cap full again; Grandad's 12 receipts stay pinned). | **live** | `proof/step21_household12_run.log`, `proof/step21_household12_state.json`, `STEP21_HOUSEHOLD12.md`, `step21_household12.ts`, `contract/examples/policy_sharehouse_aud.json` | `npx tsx step21_household12.ts` (reuses agent 14; spends credits; 60 s TTL pause) |
| 26 | **Thirteenth household — Kiran's workshop pot, ONE agent, the FIRST CAD policy, the FIRST live default hold TTL (86,400 s), the FIRST hold-limit tightening that invalidates a pending hold, and the FIRST daily-cap boundary pair:** org-owned **Kavach Guard — Kiran** (`did:t3n:d8e09ab9…e007b`) created with `createAgent`, funded 5,000 (seq 41794), granted `check-payment` v0.1.1 only, acting under `policy_workshop_cad.json` (CAD: auto ≤ C$30, hold ≤ C$150, C$400/month, 5 payments/day, categories timber / hardware / tools / delivery / paint, allowed merchants canadian-tire / home-depot / rona / home-hardware / post-canada, `casino` / `crypto-exchange` / `gift-cards` blocked, **no `hold_ttl_secs` key → contract default 86,400 s**); ran **22 live receipts** — ALLOW ×5, HOLD ×5, BLOCK ×12 — incl. the **first live exercise of the default hold TTL** (`hold.expires_at − receipt.at = 86,400 s` at seq 2), the **FIRST live mid-run `set-policy` hold-limit tightening that invalidates an ALREADY-PENDING hold** (hold_limit C$150 → C$100, no `forget`: owner approval of `k-3` refused `amount_above_hold_limit` and the hold is NOT consumed; restore C$100 → C$150, no `forget`: the SAME hold approves at seq 8, then replay → `duplicate_payment`), the **FIRST live explicit daily-cap boundary pair** (the 5th charge of the day, the owner's own C$15 payment, ALLOWs at seq 19; the next check BLOCKs `daily_limit_reached` at seq 21), the **FIRST live proof the daily cap also refuses an owner approval of a pending hold** (seq 20, hold not consumed), and the **FIRST live proof the guardian's own payment obeys the same policy** (owner auto-band ALLOW seq 19; owner C$150.01 BLOCK `amount_above_hold_limit` seq 22 — the ceiling is checked before the daily cap and binds the guardian); boundary pairs at the auto line (`== C$30` ALLOW vs +1 cent HOLD) and hold line (`== C$150` HOLD vs +1 cent BLOCK), a live `currency_mismatch` (GBP request against the CAD pot), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed` and `approval_requires_owner`; chain verified head `3f31b271…`; `HOUSEHOLD13: ALL OK`. Platform finding: the 10-delegatee cap counts **unique grantees**, so opting to retire only agent 1's `pausevault` row (keeping its `voicepay` row) did **not** free a slot — the first delegation update was refused `delegatees exceeds maximum of 10 entries`; **retiring ALL grant rows of household 6's agent (Kavach Guard — Mum)** freed the slot (cap full again; Mum's 8 receipts stay pinned). | **live** | `proof/step22_household13_run.log`, `proof/step22_household13_state.json`, `STEP22_HOUSEHOLD13.md`, `step22_household13.ts`, `contract/examples/policy_workshop_cad.json`, `contract/examples/policy_workshop_cad_tight.json` | `npx tsx step22_household13.ts` (reuses agent 15; spends credits) |
| 27 | **Fourteenth household — Yuki's Tokyo allowance, the FIRST JPY policy, the FIRST live policy with NO `daily_limit` key, the FIRST live invalid-policy rejections at `set-policy`, and the FIRST 60 s MINIMUM hold TTL boundary:** org-owned **Kavach Guard — Yuki** (`did:t3n:a1928a7c…4180`) created with `createAgent`, funded 7,000 (seq 42190), granted `check-payment` v0.1.1 only, acting under `policy_tokyo_jpy.json` (JPY: whole yen, auto ≤ ¥1,000, hold ≤ ¥10,000, ¥30,000/month, categories groceries / transport / books / electronics / food, five-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `pachinko` blocked, `hold_ttl_secs: 60` = the minimum, **no `daily_limit` key**); ran **27 live receipts** — ALLOW ×10, HOLD ×7, BLOCK ×10 — incl. the **first live proof a policy without `daily_limit` has no daily cap** (8 same-day charges ALLOW, 4th–8th at seq 15–19; `status.policy` JSON lacks `daily_limit`), the **FIRST live rejection of six invalid policies at `set-policy`** (auto > hold, `hold_ttl_secs` 30, unknown `daily_limits` key, `daily_limit` 0, duplicate category, upper-case merchant slug — each refused with the contract's field-naming message; an agent check then returns BLOCK `no_policy`, `receipt:null`, so nothing was stored), the **first live 60 s MIN hold TTL boundary** (`hold.expires_at − receipt.at = 60 s`; the owner's post-TTL approval refused `hold_expired`, renewed hold also 60 s, then approved), and the **exact ¥30,000 monthly-cap boundary pair** (remaining +1 yen BLOCK, `== remaining` HOLD → owner-approved → spent exactly ¥30,000, +1 yen BLOCK); boundary pairs at the auto line (`== ¥1,000` ALLOW, +1 yen HOLD) and hold line (`== ¥10,000` HOLD, +1 yen BLOCK), a live `currency_mismatch` (GBP vs JPY), a minted `hold-1`, `hold_mismatch`, `duplicate_payment`, `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `approval_requires_owner`, owner above-ceiling BLOCK; chain verified head `04dcfab1…`; `HOUSEHOLD14: ALL OK`. Onboarded by retiring ALL grant rows of household 7's co-agent (Kavach Guard — Carer) at the 10-unique-delegatee cap. | **live** | `proof/step23_household14_run.log`, `proof/step23_household14_state.json`, `STEP23_HOUSEHOLD14.md`, `step23_household14.ts`, `contract/examples/policy_tokyo_jpy.json` | `npx tsx step23_household14.ts` (reuses agent 16; spends credits; 63 s TTL pause) |

## What is on T3N testnet right now

| Thing | Value |
|---|---|
| Tenant | `did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed` |
| Organisation | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — Kavach Labs |
| Org-owned agent | `did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566` — Kavach Guard |
| Second household agent | `did:t3n:7782ef2dba37ae207788ec3543c7f797831dfc07` — Kavach Guard — Amma (created 2026-12-18) |
| Third household agent | `did:t3n:ec13a5f04fb1d59a478dac8c66c6076560922e99` — Kavach Guard — Rohan (teen-allowance policy, created 2026-12-18) |
| Fourth household agent | `did:t3n:71182db34847ecaf1da59a464a49d6cb508e1228` — Kavach Guard — Priya (student-budget policy, 60 s hold TTL, created 2026-12-19) |
| Fifth household agent | `did:t3n:8e80c680944d7e674bf6bb9994982d524e39a533` — Kavach Guard — Grandad (elder scam-shield policy, created 2026-12-19) |
| Sixth household agent | `did:t3n:ee73dce031cb8009095b8cf0fcef6264fcdb5265` — Kavach Guard — Mum (shared family vault, created 2026-12-19) |
| Seventh household agent | `did:t3n:3f204786506cf693febbd95a93ac68881173c73b` — Kavach Guard — Dad (shares one policy + one ledger with Mum, created 2026-12-19) |
| Eighth household agent | `did:t3n:2501f4c6977de6bdc7754a342a44bb9ddcb39d0b` — Kavach Guard — Nani (care pot, created 2026-12-19) |
| Ninth household agent | `did:t3n:c273dd4cde2d9d7e33354ba0df334f7d81efe403` — Kavach Guard — Carer (shares one care policy + one ledger with Nani, created 2026-12-19) |
| Tenth household agent | `did:t3n:8ab5207492f5f1427bcaf0ea578986a0c2ad0952` — Kavach Guard — Builder (renovation pot, 60 s hold TTL, created 2026-12-19) |
| Eleventh household agent | `did:t3n:1ee5f349ed3312681cc4ed644300c1b4163f1ccd` — Kavach Guard — Papa (INR pension pot, the first INR policy, 60 s hold TTL, created 2026-12-20) |
| Twelfth household agent | `did:t3n:d9313dd667674515d5bca98f0029c061b56f4893` — Kavach Guard — Léa (EUR travel pot, the first EUR policy, 60 s hold TTL, created 2026-12-20) |
| Thirteenth household agent | `did:t3n:839b60239fda1d3e6cd2f8b28bbd91bc95ac126b` — Kavach Guard — Sam (USD campus pot, the first USD policy, first live set-policy loosening, 60 s hold TTL, created 2026-12-20) |
| Fourteenth household agent | `did:t3n:6238c6c64729ed0277f35ef2b8de91874a6228e6` — Kavach Guard — Anya (AUD share-house pot, the first AUD policy, first policy with NO merchant allowlist, first live boundary proofs, 60 s hold TTL, created 2026-12-20) |
| Fifteenth household agent | `did:t3n:d8e09ab9026e2440bd0e48b45793ca8f808e007b` — Kavach Guard — Kiran (CAD workshop pot, the first CAD policy, first live default 86,400 s hold TTL, first pending-hold invalidation by a hold-limit tightening, first daily-cap boundary pair, created 2026-12-20) |
| Sixteenth household agent | `did:t3n:a1928a7ca392c1aff5f887048ff1acef15db4180` — Kavach Guard — Yuki (JPY Tokyo allowance, the first JPY policy, first live policy with NO `daily_limit`, first live invalid-policy rejections at `set-policy`, first 60 s MIN hold TTL boundary, created 2026-12-21) |
| Wallet-authenticated user DID | `did:t3n:4910afd3fbe09427b36a6fc50f131f5fc983d889` — new wallet key, balance 0; **not a registered user** (no verified email), so `addOrganisationMember` refused (`proof/step11_onboarding_run.log`) |
| Contract | `z:…32ed:pausevault` **0.1.1**, `contract_id` **1315** (0.1.0 / 1314 still registered, no map access) |
| Private map | `z:…32ed:vault`, readers/writers `{only:[1315]}` |
| Delegation | agents 1, 7, 8, 10–14 + Yuki → `pausevault::check-payment` v0.1.1 only; agent 1 → `voicepay::authorize-payment` v0.2.0 kept; **10 unique delegatees (platform max, full again)** — the org → user/contracts profile-read rows were retired at step 16 (11th delegatee refused: `delegatees exceeds maximum of 10 entries`), the tenant's own `voicepay` self-grant row was retired at step 17 to onboard the Builder, household 2's agent (Kavach Guard — Amma) was retired at step 18 to onboard Papa, household 3's agent (Kavach Guard — Rohan) was retired at step 19 to onboard Léa, household 4's agent (Kavach Guard — Priya) was retired at step 20 to onboard Sam, household 5's agent (Kavach Guard — Grandad) was retired at step 21 to onboard Anya, **all grant rows of household 6's agent (Kavach Guard — Mum) were retired at step 22** to onboard Kiran, and **all grant rows of household 7's co-agent (Kavach Guard — Carer) were retired at step 23** to onboard Yuki (the cap counts unique grantees — retiring only agent 1's pausevault row while its voicepay row stayed did not free a slot; Amma's 5, Rohan's 9, Priya's 11, Grandad's 12, Mum's 8 and Carer's 7 receipts stay pinned) |
| Live receipts | step-7 run: 17, seq 1–17, head `bc0a854f0b0d132e3150746ebcf32a41054ca9d4bdf2aca0e035e7709aa6490b`; live app smoke: 6, head `55ec8546a002fbfd6bf65273b06fa881ec865ecf66151c36cfc681b7f8325105`; household 2: 5, head `f28e00b6f95b7cf294a86efbf8b99432a020875abcbce149f9aae13480d888fb`; household 3: 9, head `8bd94d45a44c613b7a3fd238f66f758a9e7d9083527302954981b2d842d55960`; household 4: 11, head `1d6fba9600d7008806c6f8fb0748370c7d490369cc3aebe35b900da5c84da692`; household 5: 12, head `aac247a08b81ba7b063ec0a464516a1e5f4a5fb76d3dd483d3b0f3d190a2d528`; household 6: 15 (Mum 8 + Dad 6 + 1 owner), head `8022bf13c363133ab073018ff3c65a55adb61cba5fd80372c1c0919fa1b7b9af`; household 7: 18 (Nani 9 + Carer 7 + 2 owner), head `bc54b978b4e2da714ae49b520549706b73e8e052156667f8e93fe98b5986d312`; household 8: 17 (Builder 13 + 4 owner), head `0c8a58c77220dbcb83d3717ba49569ce3f2257addf278dd81f18d9db9f67878c`; household 9: 18 (Papa 14 + 4 owner), head `aa874db00694622bdf7ddc7435502b71b99fad318944b9d45ef33c70586739d7`; household 10: 20 (Léa 15 + 5 owner), head `054eba6631d4457f5b58ba3947f49c094694a16bd27aa5187dcf628acb7dccc9`; household 11: 19 (Sam 16 + 3 owner), head `f5822e5b9835e5bedd5b902f1d2ee2ad7f564641197a172a0db3c3e0bf19bfff`; household 12: 22 (Anya 14 + 8 owner), head `067ca36b7329207c6ca7dcb7e7e1c7643e925622664d1c741e5b5a3475b2356d`; household 13: 22 (Kiran 14 + 8 owner), head `3f31b271aebf72624d86dc25e26098904d7a3cfa172d0a2cc3ffe993518f8a38`; household 14: 27 (Yuki 19 + 8 owner), head `04dcfab138d198470fd1a4352fd4d3048ccb41dfc438b4cc359385b256fa6ee5` |
| Erasure | `forget` → `{deleted: 9, complete: true}` (step-7 run) · `{deleted: 5, complete: true}` (app smoke) · `{deleted: 6, complete: true}` (household 2 reset) · `{deleted: 5, complete: true}` (household 3 reset) · `{deleted: 7, complete: true}` (household 4 reset) · `{deleted: 7, complete: true}` (household 5 reset) · `{deleted: 8, complete: true}` (household 6 reset) · `{deleted: 11, complete: true}` (household 7 reset) · `{deleted: 7, complete: true}` (household 8 reset) · `{deleted: 7, complete: true}` (household 9 reset) · `{deleted: 7, complete: true}` (household 10 reset) · `{deleted: 8, complete: true}` (household 11 reset) · `{deleted: 9, complete: true}` (household 12 reset) · `{deleted: 11, complete: true}` (household 13 reset) · `{deleted: 9, complete: true}` (household 14 reset); vault currently has the JPY Tokyo-allowance policy (no `daily_limit`; `hold_ttl_secs` 60; auto ≤ ¥1,000) + chain seq 27 (no pending hold) |
| Balance | tenant ≈ **9,883,244 credits** · agent 1 funded 7,000 + 2,000 · agent 2 funded 3,000 + 2,000 · agent 3 funded 3,500 · agent 4 funded 3,500 · agent 5 funded 3,500 · Mum 3,000 · Dad 3,000 · Nani 3,000 · Carer 3,000 · Builder 3,000 + 4,000 top-up · Papa 4,500 · Léa 5,500 · Sam 5,500 · Anya 5,000 · Kiran 5,000 · Yuki 7,000 · org 0 |

Cost learning from the live runs: delegated agent `check-payment` = **300 credits/call** (measured
exactly 2026-12-17: 3,300 → 0 over 11 calls); owner self-call ≈ 90 credits for `status`, more for
`check-payment` approvals. 2026-12-18 step-7 run: **6,852.01 credits** (3,900 delegated + 2,952.01
owner); live app smoke: **2,760.86 credits** (1,500 delegated + 1,260.86 owner); household 2 run:
**1,500 credits** (5 delegated checks); household 3 run: **2,700 credits** (9 delegated checks);
household 4 run: **3,300 credits** (11 delegated checks); household 5 run: **3,600 credits**
(12 delegated checks); household 6 run: **4,200 credits** (14 delegated checks across two agents;
the owner's 2,184.39 credits of reset/approval/status/grant calls are observed in the balance path
and, like households 2–5, not added to the recorded owner figure); household 7 run: **4,800 credits**
(16 delegated checks across two agents; the owner/admin calls — 2 createAgent + 2 delegation updates
+ forget / set-policy / 2 approvals / status, 2,996.94 credits including the 6,000 funding transfer,
observed in the balance path 9,958,533.45 → 9,949,536.51 — are likewise not added). Household 8 run:
**3,900 credits** (13 delegated checks on the Builder agent; the owner/admin calls — pre-run read-only
probe, createAgent, delegation update retiring the tenant's voicepay self-grant row, forget /
set-policy / 4 owner checks / status, 5,045.94 credits including the 7,000 funding 3,000 + 4,000
top-up, observed in the balance path 9,949,505.97 → 9,937,460.02 — are likewise not added). Household 9
run: **4,200 credits** (14 delegated checks on the Papa agent; the owner/admin calls — createAgent,
the delegation update retiring Amma's row, forget / set-policy / 4 owner checks / status, 2,833.56
credits including the 4,500 funding, observed in the balance path 9,937,460.02 → 9,930,126.47 — are
likewise not added). Household 10 run: **4,500 credits** (15 delegated checks on the Léa agent; the
owner/admin calls — createAgent, the delegation update retiring Rohan's row, forget, 2 × set-policy
(base + tightened), 5 owner checks, status, 3,333.90 credits including the 5,500 funding, observed in
the balance path 9,930,126.47 → 9,921,292.57 — are likewise not added). Household 11 run: **4,800
credits** (16 delegated checks on the Sam agent; the owner/admin calls — createAgent, the delegation
update retiring Priya's row, forget, 3 × set-policy (base + tightened + loosened), 3 owner checks,
status, 2,633.42 credits including the 5,500 funding, observed in the balance path 9,921,292.57 →
9,913,159.14 — are likewise not added). Household 12 run: **4,200 credits** (14 delegated checks on
the Anya agent; the owner/admin calls — createAgent, the delegation update retiring Grandad's row,
forget, set-policy, 8 owner checks, status, 4,274.51 credits including the 5,000 funding, observed in
the balance path 9,913,159.14 → 9,903,884.63 — are likewise not added). Household 13 run: **4,200
credits** (14 delegated checks on the Kiran agent; the owner/admin calls — createAgent, a refused
delegation update retiring only agent 1's pausevault row, the successful delegation update retiring
Mum's rows, forget, 2 × set-policy (base + tight + restore = 3 calls), 8 owner checks, status,
4,376.37 credits including the 5,000 funding across two attempts, observed in the balance path
9,903,884.63 → 9,894,508.26 — are likewise not added). Household 14 run: **5,700 credits**
(19 delegated receipts on the Yuki agent; the owner/admin calls — createAgent, the delegation
update retiring Carer's rows, forget, six refused invalid set-policy calls, one valid set-policy,
two refused invalid payment calls, the no_policy probe, 8 owner checks, status — 4,264.68 credits
including the 7,000 funding, observed in the balance path 9,894,508.26 → 9,883,243.58 — are
likewise not added). `/traction` counts the fourteen contract runs: **58,452.01 credits** across
17 active DIDs.

## Architecture — what runs where

```
guardian (owner DID)                          voice / payment agent (delegated)
  │ set-policy, status, forget,                 │ check-payment (only function it may call)
  │ check-payment + guardian_approved:true      │
  ▼                                             ▼
┌──────────────────────────────────────────────────────────────────────────┐
│ T3N enclave — contract z:…32ed:pausevault 0.1.1 (Rust → WASM, id 1315)   │
│  pure logic in logic.rs · SHA-256 receipt chain (in-crate) · private     │
│  kv-store map z:…:vault · NO HTTP capability                             │
│  replies: {verdict, reasons[], payment_id, hold, receipt{seq,prev,head}} │
└──────────────────────────────────────────────────────────────────────────┘
        ▲ live: createLiveInvokers()                     ▲ offline: MockVaultWorld
        │ (proven live: live_smoke.ts)                  │ (40-step Rust parity fixture)
        └─────────────── KavachVaultApp ────────────────┘
                 checkPayment · approveHold · alerts · receipt book · verify()
                          │
            guardian dashboard `/` · traction `/traction` · judge pack `/judge` (demoServer.ts)
```

- **Contract (enclave):** `contract/` — Rust crate `kavach-vault` 0.1.1, WIT world
  `z:kavach-vault@0.1.1`. `set-policy` / `check-payment` / `status` / `forget`.
- **App:** `app/src/vaultClient.ts` (`KavachVaultApp`) is backend-agnostic; `invokers.ts` is the live
  path, `mockVault.ts` the offline test double.
- **Parity:** `app/tests/rust_parity.test.ts` proves the mock equals the Rust logic on 40 steps;
  `./verify.sh` regenerates the expected fixture from Rust and byte-compares it.
- **Proof pack:** `proof/manifest.json` (claims + pinned sha256), `./verify.sh`, `app/src/judge.ts`,
  `/judge`, `/proof/<file>`.

## Files a judge should open first

| File | Why |
|---|---|
| `proof/judge_page.html` | Rendered judge console snapshot (open in any browser) |
| `demo/pause-kavach-vault-demo.mp4` · `demo/README.md` | The 2:48 demo video + scene-by-scene sources |
| `proof/manifest.json` | Machine-readable proof table + pinned hashes |
| `proof/verify_last.json` · `proof/verify_last.log` | The last real `./verify.sh` run (checks, versions, transcript) |
| `STEP7_CONTRACT.md` · `proof/step7_contract_run.log` | Live testnet deployment + 17-receipt scenario |
| `STEP8_APP.md` · `proof/step8_app_demo.log` · `proof/step8_live_smoke.log` | Offline app workflow (17 receipts), the live app smoke (6 receipts), limits |
| `STEP9_ONBOARDING.md` · `proof/traction.json` | Org-funded user-DID onboarding + traction dashboard (unique DIDs × checks × credits) |
| `STEP11_ONBOARDING_ATTEMPT.md` · `proof/step11_onboarding_run.log` | Live user-DID onboarding attempt: refused at `addOrganisationMember` because a wallet-only DID is not a registered user; journal + `/traction` show the failed entry |
| `STEP10_HOUSEHOLD2.md` · `proof/step10_household2_run.log` | Second household agent DID (Kavach Guard — Amma): 5 live receipts, HOUSEHOLD2: ALL OK |
| `STEP12_HOUSEHOLD3.md` · `proof/step12_household3_run.log` | Third household agent DID (Kavach Guard — Rohan, teen-allowance policy): 9 live receipts incl. `category_not_allowed` + `daily_limit_reached`, HOUSEHOLD3: ALL OK |
| `STEP13_HOUSEHOLD4.md` · `proof/step13_household4_run.log` | Fourth household agent DID (Kavach Guard — Priya, student budget, 60 s hold TTL): 11 live receipts incl. `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`, `hold_expired`, HOUSEHOLD4: ALL OK |
| `STEP14_HOUSEHOLD5.md` · `proof/step14_household5_run.log` | Fifth household agent DID (Kavach Guard — Grandad, elder scam-shield): 12 live receipts incl. two `merchant_blocked` scam rails, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `daily_limit_reached`, HOUSEHOLD5: ALL OK |
| `STEP15_HOUSEHOLD6.md` · `proof/step15_household6_run.log` | Sixth household — one shared family vault, TWO agents (Kavach Guard — Mum + Kavach Guard — Dad): 15 live receipts, ALLOW/HOLD/BLOCK + shared daily cap and monthly budget enforced across both agents, HOUSEHOLD6: ALL OK |
| `STEP16_HOUSEHOLD7.md` · `proof/step16_household7_run.log` | Seventh household — Nani's care pot, TWO agents (Kavach Guard — Nani + Kavach Guard — Carer, 60 s hold TTL): 18 live receipts incl. the first live minted hold id `hold-1`, `hold_expired` renewal + owner approval, shared daily/monthly caps, HOUSEHOLD7: ALL OK |
| `STEP17_HOUSEHOLD8.md` · `proof/step17_household8_run.log` | Eighth household — the renovation pot, ONE agent (Kavach Guard — Builder, 60 s hold TTL): 17 live receipts incl. the first live proof that an expired hold cannot be approved even by the owner, a minted hold id, allowlist/category/hold-limit blocks, daily + monthly caps; onboarded by retiring the tenant's voicepay self-grant slot at the 10-delegatee cap; HOUSEHOLD8: ALL OK |
| `STEP18_HOUSEHOLD9.md` · `proof/step18_household9_run.log` | Ninth household — Papa's pension pot, ONE agent (Kavach Guard — Papa, the first INR policy, 60 s hold TTL): 18 live receipts incl. a live `currency_mismatch` (GBP request against the INR pot), an expired-hold owner approval refused, a minted `hold-1`, allowlist/category/hold-limit blocks, daily + monthly caps; onboarded by retiring household 2's Amma grant at the 10-delegatee cap; HOUSEHOLD9: ALL OK |
| `STEP19_HOUSEHOLD10.md` · `proof/step19_household10_run.log` | Tenth household — Léa's travel pot, ONE agent (Kavach Guard — Léa, the first EUR policy, 60 s hold TTL): 20 live receipts incl. a live `currency_mismatch` (GBP request against the EUR pot), the FIRST live mid-run `set-policy` tightening (auto ≤ €30 → ≤ €10 with no forget — the €18 charge that was ALLOW at seq 1 HOLDs at seq 15 while ledger + chain continue), an expired-hold owner approval refused, a minted `hold-1`, allowlist/category/hold-limit blocks, daily + monthly caps; onboarded by retiring household 3's Rohan grant at the 10-delegatee cap; HOUSEHOLD10: ALL OK |
| `STEP20_HOUSEHOLD11.md` · `proof/step20_household11_run.log` | Eleventh household — Sam's campus pot, ONE agent (Kavach Guard — Sam, the first USD policy, 60 s hold TTL): 19 live receipts incl. a live `currency_mismatch` (GBP request against the USD pot), the FIRST live mid-run `set-policy` loosening (tightened auto ≤ $25 → ≤ $10 so the $18 charge HOLDs at seq 15, then loosened auto ≤ $10 → ≤ $40 with no forget so the same $18 charge ALLOWs at seq 16 while ledger + chain continue), an expired-hold owner approval refused, a minted `hold-1`, allowlist/category/hold-limit blocks, daily + monthly caps; onboarded by retiring household 4's Priya grant at the 10-delegatee cap; HOUSEHOLD11: ALL OK |
| `STEP21_HOUSEHOLD12.md` · `proof/step21_household12_run.log` | Twelfth household — Anya's share-house pot, ONE agent (Kavach Guard — Anya, the first AUD policy, first policy with NO merchant allowlist, 60 s hold TTL): 22 live receipts incl. the FIRST live boundary proofs at every amount line (== auto ALLOW, auto+1 HOLD, == hold line HOLD, hold+1 BLOCK, spent + amount == monthly cap ALLOW, +1 cent BLOCK), the first owner pre-approve with no pending hold (HOLD created, not executed), a live `currency_mismatch` (GBP vs AUD), an expired-hold owner approval refused, a minted `hold-1`, duplicate_payment, merchant_blocked, category_not_allowed; onboarded by retiring household 5's Grandad grant at the 10-delegatee cap; HOUSEHOLD12: ALL OK |
| `STEP22_HOUSEHOLD13.md` · `proof/step22_household13_run.log` | Thirteenth household — Kiran's workshop pot, ONE agent (Kavach Guard — Kiran, the first CAD policy, first live DEFAULT 86,400 s hold TTL): 22 live receipts incl. the FIRST live default hold TTL (`hold.expires_at − receipt.at = 86,400 s`), the FIRST live hold-limit tightening that invalidates an already-pending hold (owner approval refused `amount_above_hold_limit`, hold survives, restored limit approves the same hold), the FIRST explicit daily-cap boundary pair (5th charge ALLOW, next check BLOCK `daily_limit_reached`), the first proof the daily cap refuses an owner approval of a pending hold (hold not consumed) and that the guardian's own payment obeys the same policy; onboarded by retiring ALL grant rows of household 6's Mum agent (the cap counts unique delegatees — a partial-row retirement of agent 1 was refused); HOUSEHOLD13: ALL OK |
| `STEP23_HOUSEHOLD14.md` · `proof/step23_household14_run.log` | Fourteenth household — Yuki's Tokyo allowance, ONE agent (Kavach Guard — Yuki, the first JPY policy, first live policy with NO `daily_limit` key, first live invalid-policy rejections at `set-policy`, first 60 s MIN hold TTL boundary): 27 live receipts incl. 8 same-day ALLOW charges (no daily cap), six malformed policies refused with field-naming contract errors + BLOCK `no_policy` (`receipt:null`, nothing stored), the 60 s expiry + renewal boundary and the exact ¥30,000 monthly-cap boundary pair; onboarded by retiring ALL grant rows of household 7's co-agent Carer (the cap counts unique delegatees); HOUSEHOLD14: ALL OK |
| `ONBOARDING.md` | First T3N onboarding: DIDs, delegation, funded agent, `invoke()` proof |
| `contract/src/logic.rs` · `contract/tests/logic.rs` | The decision rules and their 25 tests |
| `app/README.md` | How the app layer maps to contract 0.1.1 |

## CI

`.github/workflows/ci.yml` — on every push/PR: checkout, Node 22, Rust 1.100.1 (with
`wasm32-wasip2`), `npm ci`, `./verify.sh`, upload `proof/verify_last.{json,log}` as an artifact.
No secrets are needed: the suite is fully offline.

## Honest limits

- **No household user DID is onboarded live yet — the live attempt was refused:** on 2026-12-18 a
  new wallet key authenticated (`did:t3n:4910afd3…d889`, balance 0) and
  `onboard_user.ts --live --source tenant` called `addOrganisationMember(orgDid, userDid)`, which
  returned `user_did … does not exist — can't attribute a non-user`: a wallet-only session has no
  verified-email user profile. A human member needs an email-OTP/OIDC (or claim-page) T3N account
  first; then the onboarding CLI (`--source tenant`, or `fromOrg` after an org top-up) is ready.
  The failed entry is in `proof/onboarding_journal.json`; raw log in `proof/step11_onboarding_run.log`.
- **Decline is local-only** — contract 0.1.1 has no on-chain decline; a declined hold stays HOLD for
  the agent until it expires (the app hides the alert).
- **The offline dashboard and `/judge` run on the TS mock.** Only the live invoker path reaches the
  enclave; the mock is checked against the Rust logic but is not a security boundary.
- **`forget` resets the enclave chain**, so the app clears its local receipt book after erasure.
- **WASM digest `bc45907e…` is build-host specific** (dependency paths are embedded): it matched the
  host-reported digest at registration; a rebuild elsewhere hashes differently.
- **Notifications are pluggable (Console/Memory)**, not wired to Telegram/push; multi-household routing UI is not built yet.
- **Households 2–14 are org-owned agent DIDs** (`createAgent`), not human user DIDs: the
  `addOrganisationMember → fundAgent` onboarding path in `onboard_user.ts` has one live attempt
  that was refused because a wallet-only DID is not a registered user (a human member needs a
  verified-email T3N account; the tenant is funded so `--source tenant` can fund a member once one
  exists; a second-tenant self-admit probe on 2026-12-19 returned `email_not_verified` and the
  testnet OTP email provider was unavailable). Households 6 and 7 are two agents each (Mum + Dad;
  Nani + Carer) sharing one policy and one ledger. The member-delegation document accepts at most
  **10 delegatees** — the 11th grant was refused live at step 16 (`delegatees exceeds maximum of 10
  entries`); the two onboarding-era org profile-read grants were retired at step 16, the tenant's own
  `voicepay` self-grant row was retired at step 17 to onboard the Builder, household 2's agent
  (Kavach Guard — Amma) was retired at step 18 to onboard the 11th agent (Papa), household 3's
  agent (Kavach Guard — Rohan) was retired at step 19 to onboard the 12th (Léa), and household 4's
  agent (Kavach Guard — Priya) was retired at step 20 to onboard the 13th (Sam), and household 5's
  agent (Kavach Guard — Grandad) was retired at step 21 to onboard the 14th (Anya), and **all grant
  rows of household 6's agent (Kavach Guard — Mum)** were retired at step 22 to onboard the 15th
  (Kiran), and **all grant rows of household 7's co-agent (Kavach Guard — Carer)** were retired at
  step 23 to onboard the 16th (Yuki) — the cap counts unique delegatees, so retiring only agent 1's
  `pausevault` row while its `voicepay` row stayed was refused (`delegatees exceeds maximum of 10
  entries`) — so the cap is full again: a further household needs a second owner identity or another
  existing agent's `pausevault` grant rows retired. Amma's 5, Rohan's 9, Priya's 11, Grandad's 12,
  Mum's 8 and Carer's 7 receipts stay counted in the traction totals.
- **Traction numbers cover the fourteen recorded live contract runs** (232 checks, 17 active DIDs,
  58,452.01 credits): 55,500 = 185 delegated calls × 300 (13 household 1 + 5 household 2 + 9
  household 3 + 11 household 4 + 12 household 5 + 14 household 6 [8 Mum + 6 Dad] + 16 household 7
  [9 Nani + 7 Carer] + 13 household 8 [Builder] + 14 household 9 [Papa] + 15 household 10
  [Léa] + 16 household 11 [Sam] + 14 household 12 [Anya] + 14 household 13 [Kiran] + 19
  household 14 [Yuki];
  rate measured exactly on 2026-12-17 when 3,300 → 0 over 11
  calls); 2,952.01 = observed
  tenant balance delta (9,992,699.49 → 9,989,747.48) across 13 owner self-calls. The owner self-calls
  of households 2–14 are not added to that 2,952.01 figure (household 6: 2,184.39 credits observed;
  household 7: 2,996.94 credits observed incl. 2 createAgent + 2 delegation updates and the 6,000
  funding transfer; household 8: 5,045.94 credits observed across two attempts incl. the 7,000
  funding 3,000 + 4,000 top-up and a 30.54 read-only probe; household 9: 2,833.56 credits observed
  incl. the 4,500 funding; household 10: 3,333.90 credits observed incl. the 5,500 funding;
  household 11: 2,633.42 credits observed incl. the 5,500 funding;
  household 12: 4,274.51 credits observed incl. the 5,000 funding;
  household 13: 4,376.37 credits observed across two attempts incl. the 5,000 funding;
  household 14: 4,264.68 credits observed incl. the 7,000 funding and six refused set-policy
  attempts); their
  receipts are counted. The onboarding journal holds 1 failed live attempt and 0
  funded user DIDs. The live app smoke (6 receipts, 2,760.86 credits = 1,500 delegated + 1,260.86
  owner) is separate evidence in `proof/step8_live_smoke.log` and is not counted in `/traction`.
  Offline-mock receipts are excluded.

## Demo video (≤ 3 min)

**Recorded:** `demo/pause-kavach-vault-demo.mp4` — 2:48, 1280×720, 30 fps, H.264, 15.2 MB,
sha256 `32b8f230e8f4841fbe282f56327e7423ab23b72b7c4cbaff6f257d9f7beaeba8` (pinned in
`proof/manifest.json`). `demo/README.md` maps every scene to its source; `demo/record.mjs`
re-records it from real runs; `DEMO_SCRIPT.md` is the original shot list.
