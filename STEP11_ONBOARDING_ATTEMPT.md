# Step 11 — live user-DID onboarding attempt (refused at the directory gate)

Date: 2026-12-18 (UTC). Testnet only. No secrets in this file.

**Status: live attempt made, refused — no household user DID is onboarded yet.** The live path of
`onboard_user.ts --live --source tenant` ran against a new wallet-authenticated DID. The first call
(`addOrganisationMember`) was refused by the directory: a wallet-only sign-in has an authenticated
DID but no registered user profile. The journal records the failed entry; no credits moved.

## What was tried

1. **A new wallet identity.** A fresh Ethereum key authenticated to T3N testnet
   (`handshake` → `authenticate(createEthAuthInput(address))`). The platform assigned a new DID:
   `did:t3n:4910afd3fbe09427b36a6fc50f131f5fc983d889`, balance **0.00** credits. The key is stored
   only in `~/.hermes/secrets/t3n_runtime.env` (`T3N_USER1_API_KEY`, chmod 600), never in the repo.
2. **Dry run** (`onboard_user.ts --did did:t3n:4910afd3…d889 --label "Amma" --credits 3000 --source tenant`)
   printed the exact two-call plan: `addOrganisationMember(orgDid, userDid)` then
   `fundAgent(userDid, 3000000000, { note })` from the admin tenant balance (which holds ~9.98M).
3. **Live run** (`… --live`, same arguments):
   - `addOrganisationMember(orgDid, userDid)` → **✗ RPC_ERROR**:
     `input: user_did 4910afd3fbe09427b36a6fc50f131f5fc983d889 does not exist — can't attribute a non-user`
   - `fundAgent` was not attempted (the run stops on the first failure, `stopOnError: true`).
   - Journal: `proof/onboarding_journal.json` → 1 entry, `status: "failed"`, `member_added: false`,
     `funded: false`, the error text above. 0 credits moved; tenant balance unchanged (~9,980,194).

Raw output: `proof/step11_onboarding_run.log`. Reproduce:
`npx tsx onboard_user.ts --did <registered user DID> --label Amma --credits 3000 --source tenant --live`.

## Why it was refused

`addOrganisationMember` attaches an **already-registered human user** to the organisation. The SDK
says this explicitly, and a user profile in `tee:user/contracts` requires a **verified email**:
`submitUserInput` (`user-upsert`) is gated on `EmailNotVerified` until an OTP email is verified (or
the session came from an email-OTP / OIDC login). A wallet-only session gets an opaque DID from
`authenticate()` but no directory user row — that is exactly the `does not exist — can't attribute a
non-user` refusal here.

So the remaining prerequisite is **not credits** (the admin tenant is funded: `--source tenant` is
ready) but a **human user DID whose email is verified** — i.e. someone signs in at the T3N claim
page or with email-OTP/OIDC, yielding a registered user DID. Then:

```bash
npx tsx onboard_user.ts --did did:t3n:<that user's DID> --label "Amma" --credits 3000 --source tenant --live
```

will attach the member and fund them from the admin tenant balance (or drop `--source tenant` once
the org has a balance, for `fundAgent(fromOrg)`). No code change is needed for that path.

## What this changes in the proof pack

- `proof/onboarding_journal.json` now holds the one real attempt (failed; 0 funded).
- `/traction` renders the attempt as a queued, not-onboarded user row (`onboarding journal: failed —
  …`) and still reports 0 household user DIDs funded, 3 active DIDs, 22 checks, 8,352.01 credits.
- `proof/step11_onboarding_run.log` and `proof/onboarding_journal.json` are pinned in
  `proof/manifest.json`; the pending claim (`live-user-dids-pending`) records the exact refusal.
- `app/tests/traction.test.ts` asserts the failed entry and its error are derived into the model
  and the HTML.

## Honest limits

- A wallet-only DID is an authenticated identity but **not a registered user**; this attempt does
  not count as a user DID onboarded, and its balance remains 0.
- `fundAgent(fromOrg)` is still untested live (org balance 0). `fundAgent` from the tenant balance
  is proven for agents (step 7 / step 10) but its human-member path is what this blocked call was
  meant to prove.
