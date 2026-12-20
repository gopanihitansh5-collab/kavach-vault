# T3N onboarding record — 2026-12-17

Guide followed: T3.txt onboarding prompt + docs.terminal3.io (ADK quickstart, create-organisation,
member-delegation, invoke-contract, get-activity-log). Testnet only. All keys live outside this repo
(`~/.hermes/secrets/master.env` for `T3N_API_KEY`, `~/.hermes/secrets/t3n_runtime.env` chmod 600 for
the org/agent IDs and the agent key).

## Identities
| Thing | Value |
|---|---|
| Tenant DID | `did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed` (label `testnet-dev`, active) |
| Tenant ETH address (this key) | `0x719dc23c798d634f07fddecfb093edb3c820d94a` |
| Organisation | `did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5` — "Kavach Labs" |
| Org-owned agent | `did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566` — "Kavach Guard" (keyId `12f7cc6ae814262f`) |
| Agent funding | 500 credits from own balance (ledger seq 31133) |
| Second household agent | `did:t3n:7782ef2d…fc07` — "Kavach Guard — Amma" (org-owned, created 2026-12-18; step 10) |
| Third household agent | `did:t3n:ec13a5f04fb1d59a478dac8c66c6076560922e99` — "Kavach Guard — Rohan" (org-owned, teen-allowance policy `contract/examples/policy_teen.json`, created 2026-12-18; step 12) |
| Fourth household agent | `did:t3n:71182db34847ecaf1da59a464a49d6cb508e1228` — "Kavach Guard — Priya" (org-owned, student-budget policy `contract/examples/policy_student.json` with 60 s hold TTL, created 2026-12-19; step 13) |
| Fifth household agent | `did:t3n:8e80c680944d7e674bf6bb9994982d524e39a533` — "Kavach Guard — Grandad" (org-owned, elder scam-shield policy `contract/examples/policy_senior.json`, created 2026-12-19; step 14) |
| Sixth household agent | `did:t3n:ee73dce031cb8009095b8cf0fcef6264fcdb5265` — "Kavach Guard — Mum" (org-owned, shared family vault `contract/examples/policy_family.json`, created 2026-12-19; step 15) |
| Seventh household agent | `did:t3n:3f204786506cf693febbd95a93ac68881173c73b` — "Kavach Guard — Dad" (org-owned, shares the one policy + one ledger with Mum, created 2026-12-19; step 15) |
| Eighth household agent | `did:t3n:2501f4c6977de6bdc7754a342a44bb9ddcb39d0b` — "Kavach Guard — Nani" (org-owned, care pot `contract/examples/policy_care.json` with 60 s hold TTL, created 2026-12-19; step 16) |
| Ninth household agent | `did:t3n:c273dd4cde2d9d7e33354ba0df334f7d81efe403` — "Kavach Guard — Carer" (org-owned, shares the one care policy + one ledger with Nani, created 2026-12-19; step 16) |
| Tenth household agent | `did:t3n:8ab5207492f5f1427bcaf0ea578986a0c2ad0952` — "Kavach Guard — Builder" (org-owned, renovation pot `contract/examples/policy_renovation.json` with 60 s hold TTL, created 2026-12-19; step 17) |
| Eleventh household agent | `did:t3n:1ee5f349ed3312681cc4ed644300c1b4163f1ccd` — "Kavach Guard — Papa" (org-owned, the first INR policy `contract/examples/policy_inr_pot.json` with 60 s hold TTL, created 2026-12-20; step 18; onboarded by retiring household 2's Amma grant at the 10-delegatee cap) |
| Twelfth household agent | `did:t3n:d9313dd667674515d5bca98f0029c061b56f4893` — "Kavach Guard — Léa" (org-owned, the first EUR policy `contract/examples/policy_travel_eur.json` with 60 s hold TTL, created 2026-12-20; step 19; first live mid-run `set-policy` tightening; onboarded by retiring household 3's Rohan grant at the 10-delegatee cap) |
| Wallet-authenticated user DID | `did:t3n:4910afd3fbe09427b36a6fc50f131f5fc983d889` — fresh wallet key (2026-12-18), balance 0; authenticated but **not a registered user** (no verified email), so `addOrganisationMember` refused (step 11) |
| Tenant balance | 12,257.767445 → 11,216.689637 credits after provisioning + one paid call |

## Existing tenant contracts still registered (from August work)
`z:6ec29eeb…32ed:flight` 0.4.1 (active), `z:…:flight-walkthrough` 0.4.1 (active),
`z:…:voicepay` 0.2.0 (active) — the payment-authorization contract that templates `{{profile.*}}` into
an outbound HTTP request and proves host-side resolution.

## What was proven end-to-end today
1. `quickstart.ts` — `resolveTrustAnchor("testnet")` + handshake + authenticate → tenant DID.
2. `TenantClient.tenant.me()` → active, quotas read.
3. `createOrganisation("Kavach Labs")` → org DID; `myOrgs()` lists it.
4. `createAgent(orgDid, "Kavach Guard")` → agent DID + one-time key (stored).
5. `fundAgent(agentDid, toBaseUnits(500))` → ledger seq 31133.
6. `submitUserInput({profile:{first_name,last_name}})` → profile written (user-upsert).
7. `updateMemberDelegation(fanOutGrant({grantee: agentDid, contract_id: …:voicepay, allowed_hosts:
   ["postman-echo.com"], version_req: "0.2.0"}, ["authorize-payment"]))` → grant accepted.
8. `invoke({apiKey: agentKey, request:{contract_id: …:voicepay, function_name: "authorize-payment",
   pii_did: tenantDid, input:{amount_cents:4250, currency:"GBP", idempotency_key:"kavach-step5-1",
   endpoint:"https://postman-echo.com/post"}}})` →
   `{"authorized":true,"markers_sent":2,"markers_unresolved":0,"fields":["first_name","last_name"],
     "provider_status":200}` — the agent never saw a value; the enclave resolved both markers.
9. `getActivityLog({limit:8})` shows `agent did:t3n:…b566 for did:t3n:…32ed authorize-payment success`
   (seq 460294), billed to the agent.

## Pending
- Step 3 of the guide (register our own TEE contract): **done** — `KavachVault` 0.1.1 registered as
  `pausevault` (contract_id 1315); see `STEP7_CONTRACT.md`.
- Build the Kavach Family Vault contract: **done** — `set-policy` / `check-payment` / `status` /
  `forget` over a private per-user map, wired to Kavach Voice (`STEP8_APP.md`).
- Live human user-DID onboarding: **attempted and refused** (2026-12-18) — a wallet-only DID
  (`did:t3n:4910afd3…d889`) is not a registered user; a verified-email T3N account is needed first.
  See `STEP11_ONBOARDING_ATTEMPT.md`.
