# Kavach Vault — private payment guard on Terminal 3

Submission workspace for the **Terminal 3 Build+Scale Agent Micro Grant** (deadline 2026-12-24 21:29 IST).
Private repo until submission; will be made public with the proof pack at entry time.

## Idea (short)
A family-defined payment policy sealed inside a T3N enclave. The AI / voice agent can only ask
"should this payment go through?" and receives `ALLOW | HOLD | BLOCK` + a reason code and a receipt.
The family's rules, trusted payees, limits and panic phrase never leave the vault.

## Status — 2026-12-17
- T3N testnet onboarding is live and proven (see `ONBOARDING.md`):
  - tenant `did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed`
  - org `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — "Kavach Labs"
  - org-owned agent `did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566` — "Kavach Guard" (500 credits)
  - delegation + `invoke()` on existing `voicepay.authorize-payment`:
    `authorized:true, markers_sent:2, markers_unresolved:0, provider_status:200`; activity log confirms
    agent acted for tenant, billed to agent.
- Existing tenant contracts still active: `flight`, `flight-walkthrough`, `voicepay` 0.2.0.
- **Not yet built:** the custom `KavachVault` TEE contract (blocked on Rust toolchain approval —
  `rustup` install was gated; alternatives: approved rustup or GitHub Actions wasm build).

## Files
| File | Purpose |
|---|---|
| `t3.ts` | shared T3nClient helper (testnet trust anchor, handshake, auth) |
| `quickstart.ts` | guide Step 2 — connect + tenant DID + balance |
| `state.ts`, `state2.ts` | tenant state / contracts / orgs inspection |
| `provision.ts` | creates org + org-owned agent, stores IDs/key in `~/.hermes/secrets/t3n_runtime.env`, funds 500 credits |
| `step5.ts` | grants the agent `voicepay:authorize-payment` and invokes it as the agent + prints activity log |
| `ONBOARDING.md` | full record of what was proven, IDs, pending steps |
| `docs_*.md` | copies of the docs pages used (quickstart -> invoke) |

## Run
```bash
set -a; . ~/.hermes/secrets/master.env; set +a
set -a; . ~/.hermes/secrets/t3n_runtime.env; set +a
npx tsx state2.ts      # or quickstart.ts / step5.ts
```
Secrets never live in this repo. `T3N_API_KEY` is in `~/.hermes/secrets/master.env`;
org/agent IDs + agent key are in `~/.hermes/secrets/t3n_runtime.env` (chmod 600).

## Next
1. Build + register `KavachVault` (functions: `set-policy`, `check-payment`, `forget`) over a
   per-user private map, granting the agent only `check-payment`.
2. Wire Kavach Voice: payment check → TEE verdict → guardian alert → hash-chained audit.
3. User onboarding: org-funded user DIDs (`addOrganisationMember` + `fundAgent(fromOrg)`),
   dashboard of unique DIDs × checks × credits.
4. Proof pack: tests + CI, proof table, `/judge` page, ≤3 min demo video, honest limits.
