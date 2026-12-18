# Kavach Vault — private payment guard on Terminal 3

Submission workspace for the **Terminal 3 Build+Scale Agent Micro Grant** (deadline 2026-12-24 21:29 IST).
Private repo until submission; will be made public with the proof pack at entry time.

## Idea (short)
A family-defined payment policy sealed inside a T3N enclave. The AI / voice agent can only ask
"should this payment go through?" and receives `ALLOW | HOLD | BLOCK` + a reason code and a receipt.
The family's rules, trusted payees, limits and panic phrase never leave the vault.

## Status — 2026-12-18
- **Proof pack complete (this run):** `JUDGE.md` (everything-is-real proof table: 12 claims — 4 live
  on testnet, 6 verified offline, 2 pending credits), `proof/manifest.json` with pinned sha256s
  (8 artifacts, now including the demo mp4), `/judge` page + `/api/judge` + read-only `/proof/<name>`
  on the offline demo server, one-command `./verify.sh` (8 checks: 31 TS tests, tsc, 25 Rust tests,
  receipt self-test, 17-receipt demo, 40-step Rust↔TS parity byte-compare, WASM digest, pinned
  artifacts → **VERIFY: ALL OK** in 77.5 s), GitHub Actions CI (`.github/workflows/ci.yml`).
- **Demo video recorded (2:48, ≤3 min):** `demo/pause-kavach-vault-demo.mp4` (1280×720, 30 fps,
  H.264, 15.2 MB, sha256 `32b8f230…`, pinned in `manifest.pinned`) — 16 scenes:
  title → offline dashboard (policy → £42 HOLD → guardian approve → £120 BLOCK → bet365 BLOCK) →
  terminal replay of the real `app/src/demo.ts` + `./verify.sh` output → `/judge` proof table →
  end card. `demo/record.mjs` re-records it from real runs; `demo/README.md` maps every scene to
  its source; `DEMO_SCRIPT.md` is the original shot list. Last verify: `proof/verify_last.{json,log}`,
  snapshot `proof/judge_page.html`.
- T3N testnet onboarding is live and proven (see `ONBOARDING.md`):
  - tenant `did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed`
  - org `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — "Kavach Labs"
  - org-owned agent `did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566` — "Kavach Guard" (500 credits)
  - delegation + `invoke()` on existing `voicepay.authorize-payment`:
    `authorized:true, markers_sent:2, markers_unresolved:0, provider_status:200`; activity log confirms
    agent acted for tenant, billed to agent.
- Existing tenant contracts still active: `flight`, `flight-walkthrough`, `voicepay` 0.2.0.
- **KavachVault 0.1.1 is live** as `z:…32ed:pausevault` (contract_id **1315**): custom Rust contract
  (`set-policy` / `check-payment` / `status` / `forget`, SHA-256 receipt chain, no HTTP capability),
  25 native tests, WASM 233,156 B `bc45907e…`; map ACL moved to 1315; agent grant narrowed to
  `check-payment` v0.1.1. Live 15-receipt scenario (ALLOW / HOLD / BLOCK, guardian-approval guard,
  daily cap, `forget`) and offline chain verification: `STEP7_CONTRACT.md` + `proof/step7_contract_run.log`.
- **Kavach Voice app integration built offline** (`app/`, 2026-12-17): `KavachVaultApp` wraps
  `check-payment` → guardian alert on HOLD → owner approval → receipt book + chain verify; HTML
  guardian dashboard + offline demo server; TS mock of the contract checked byte-for-byte against
  the Rust logic on a 40-step parity fixture. 27 TS tests pass, `tsc` clean, demo writes 17
  receipts (head `d48eecd1…`) and `forget` deletes 9. Proof: `STEP8_APP.md`, `proof/step8_*`.
- **Blocked:** testnet credits hit 0 after the step-7 run (tenant + agent); the last live proofs,
  the live app run and the app demo need a top-up — `BLOCKERS.md`. Cost data: delegated call = 300
  credits, owner self-call ≈ 90.

## Files
| File | Purpose |
|---|---|
| `t3.ts` | shared T3nClient helper (testnet trust anchor, handshake, auth) |
| `quickstart.ts` | guide Step 2 — connect + tenant DID + balance |
| `state.ts`, `state2.ts` | tenant state / contracts / orgs inspection |
| `provision.ts` | creates org + org-owned agent, stores IDs/key in `~/.hermes/secrets/t3n_runtime.env`, funds 500 credits |
| `step5.ts` | grants the agent `voicepay:authorize-payment` and invokes it as the agent + prints activity log |
| `contract/` | **KavachVault 0.1.1 Rust crate** (WIT, logic, sha256, tests, example policy) |
| `step7_deploy.ts` | registers `pausevault` 0.1.1, moves the `vault` map ACL to the new contract id |
| `step7_invoke.ts` | paced live scenario: policy, ALLOW/HOLD/BLOCK matrix, owner approvals, `forget`, chain verify |
| `receipts.ts`, `receipts_check.ts` | offline receipt-chain verifier + self-test (`npx tsx receipts_check.ts`) |
| `app/` | **Kavach Voice integration** (app workflow, mock contract, live invokers, guardian dashboard, judge page, demo server; 31 tests) — see `app/README.md` and `JUDGE.md` |
| `app/tests/fixtures/` | 40-step Rust↔TS parity scenario + Rust-generated expected replies |
| `contract/examples/simulate.rs` | Rust simulator reusing `logic.rs` to generate the parity fixture |
| `JUDGE.md` | **Judge guide + "everything is real" proof table** (live / verified / pending credits) |
| `proof/manifest.json` | Machine-readable proof table + pinned sha256 of proof artifacts |
| `verify.sh`, `verify.ts` | One-command verification (`./verify.sh`) → `proof/verify_last.{json,log}` |
| `demo/` | **Demo video** `pause-kavach-vault-demo.mp4` (2:48, sha256 pinned), poster, `recording.json`, `record.mjs` (re-records from real runs), `README.md` (scene → source table) |
| `DEMO_SCRIPT.md` | Original shot list + commands for the ≤3 min demo video |
| `.github/workflows/ci.yml` | GitHub Actions CI — `npm ci` + `./verify.sh` on every push/PR |
| `proof/` | Real proof artifacts: `step7_contract_run.log`, `step8_*`, `verify_last.*`, `judge_page.html` |
| `STEP8_APP.md` | proof record for the app integration (offline, tested; live pending credits) |
| `fund_agent.ts` | `npx tsx fund_agent.ts <credits>` — top the agent up from the tenant balance |
| `STEP6_CONTRACT.md`, `STEP7_CONTRACT.md`, `BLOCKERS.md` | proof records for 0.1.0 / 0.1.1 and the blocker log |
| `ONBOARDING.md` | full record of the first onboarding (IDs, proofs) |
| `docs_*.md` | copies of the docs pages used (quickstart -> invoke) |

## Run
```bash
npm ci && ./verify.sh    # one command: 31 TS tests, tsc, 25 Rust tests, parity, demo, pinned hashes
npm run dashboard        # offline guardian dashboard + judge proof pack → http://127.0.0.1:8787/judge
node demo/record.mjs     # re-record demo/pause-kavach-vault-demo.mp4 from real runs (Node 26 + Chromium + ffmpeg)
set -a; . ~/.hermes/secrets/master.env; set +a
set -a; . ~/.hermes/secrets/t3n_runtime.env; set +a
npx tsx state2.ts      # or quickstart.ts / step5.ts
npx tsx step7_invoke.ts   # full KavachVault scenario (resets with forget first)
```
Secrets never live in this repo. `T3N_API_KEY` is in `~/.hermes/secrets/master.env`;
org/agent IDs + agent key are in `~/.hermes/secrets/t3n_runtime.env` (chmod 600).

## Next
1. Top up testnet credits (see `BLOCKERS.md`), then finish the 0.1.1 live proofs: monthly-limit
   BLOCK, invalid-input error, funded-agent grant-boundary refusal, after-forget check + re-provision.
2. Run the app workflow live through `createLiveInvokers` and point the dashboard at it (~1,650 cr
   for a smoke run; ~4,800 cr for the full 17-receipt story) — `STEP8_APP.md`.
3. User onboarding: org-funded user DIDs (`addOrganisationMember` + `fundAgent(fromOrg)`),
   dashboard of unique DIDs × checks × credits.
4. Submission: make the repo public + DoraHacks BUIDL writeup; visibility posts (per-message approval).
