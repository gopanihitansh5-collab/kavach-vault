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
- Step 3 of the guide (register our own TEE contract): the Rust toolchain is not installed on this box
  and the `rustup` install command was blocked by the terminal approval gate (no user response).
  Next: either user approves installing Rust (`rustup target add wasm32-wasip2`) or compile the
  contract in GitHub Actions and download the `.wasm` artifact.
- Build the Kavach Family Vault contract: `set-policy` / `check-payment` / `forget` over a private
  per-user map (modeled on Terminal-3/agent-vault-starter, Apache-2.0) and wire it to Kavach Voice.
