# Step 9 — household onboarding (org-funded user DIDs) + traction dashboard

Date: 2026-12-18 (UTC). **Status: module + dashboard built and tested; the live onboarding path was
exercised once and refused at the directory gate.** The org balance is 0 and the tenant is funded
(~9.98M credits, so `--source tenant` is ready). A fresh wallet key authenticated OK
(`did:t3n:4910afd3…d889`) but `addOrganisationMember` refused with `user_did … does not exist —
can't attribute a non-user`: a wallet-only sign-in is not a registered user (no verified email).
See `STEP11_ONBOARDING_ATTEMPT.md` and `BLOCKERS.md`. The traction numbers below are derived from
the recorded 2026-12-18 step-7 + step-10 runs; the onboarding journal holds the 1 failed attempt
and 0 funded user DIDs.

The grant scores **traction (80%) = T3 credits consumed across unique DIDs + dashboard proof**.
Before this step only two DIDs had consumed credits (the tenant as guardian owner, the org-owned
agent as the delegated caller). This step adds the flow that turns a household member into a funded
user DID under the **Kavach Labs** organisation and a dashboard that reports unique DIDs × checks ×
credits from real artifacts.

## What was built

| Piece | File | What it does |
|---|---|---|
| Onboarding module | `app/src/onboarding.ts` | `planOnboarding` / `runOnboarding`: the exact two org-admin calls per user DID, validation, base-unit conversion, idempotent journal, failure resume, tenant-balance fallback |
| Onboarding CLI | `onboard_user.ts` | `npx tsx onboard_user.ts --did … --label … --credits 3000` — **dry run by default**; `--live` executes against the authenticated T3nClient |
| Traction model | `app/src/traction.ts` | Parses `proof/step7_contract_run.log`, derives the DID ledger (`unique DIDs × checks × verdicts × credits`), renders `/traction`; deterministic artifact builder |
| Traction artifact | `proof/traction.json` | Pinned snapshot (9th pinned artifact) of the derived metrics; rebuild with `npm run traction` |
| Onboarding journal | `proof/onboarding_journal.json` | Per-user-DID record (`pending → member-added → funded`, ledger seq, error); holds the one live attempt (failed at `addOrganisationMember`, 0 funded) |
| Demo server | `app/src/demoServer.ts` | New routes `GET /traction`, `GET /api/traction`; links from `/` and `/judge` |
| Tests | `app/tests/onboarding.test.ts`, `app/tests/traction.test.ts` | 16 new tests (9 onboarding + 7 traction) — see below |

## The flow (per household member)

```
guardian household member (new user DID did:t3n:<40 hex>)
        │  admin = tenant session, admin of Kavach Labs org
        ▼
1. t3n.addOrganisationMember(orgDid, userDid)                       org-admin gated
2. t3n.fundAgent(userDid, toBaseUnits(credits), { fromOrg: orgDid })  funds from the org balance
        │            (fallback: omit fromOrg → funded from the admin tenant balance)
        ▼
proof/onboarding_journal.json  { status: funded, seq_no, credits, funded_at }
```

- **Validation** — `did:t3n:<40 hex>` (or bare 40 hex, normalised to the wire form), positive whole
  credits ≤ 1,000,000, org DID validated. A bad request in a batch rejects the whole batch **before
  any call**.
- **Base units** — T3N tokens have 6 decimals (`TOKEN_DECIMALS = 6`, `BASE_UNITS_PER_TOKEN = 1e6`);
  the plan uses the SDK's `toBaseUnits()` so 3,000 credits → `3000000000` base units.
- **Idempotent** — a DID already `funded` in the journal is skipped on re-run (no calls, journal
  untouched). A failure after the member add keeps `member_added: true`, so a re-run resumes at
  `fundAgent` only. An "already a member" error is tolerated and the run continues to funding.
- **Failure shape** — client errors are recorded on the journal entry (`status: failed`, `error`)
  and returned in `failed`; `stopOnError` (default true) stops the batch so a 0-balance source does
  not spam calls; `--continue`-style behaviour is available via `stopOnError: false`.
- **No secrets** — the CLI reads `T3N_ORG_DID` from `~/.hermes/secrets/t3n_runtime.env` (falling
  back to the recorded org DID); keys stay in the vault, the journal holds only DIDs/labels/ledger
  seqs.

Why two funding sources: T3's developer group describes the org-funded flow
(`addOrganisationMember` → `fundAgent(userDid, amount, {fromOrg: orgDid})`), but a newly created
org starts at 0 and only a cluster operator can top an org up. The SDK documents that
`fundAgent` is authorised by **organisation membership** (a human member is a valid recipient), so
`--source tenant` (no `fromOrg`) funds the user DID from the admin tenant balance once the membership
edge exists — useful if the tenant is topped up before the org.

## Dry-run output (real, 2026-12-18)

```text
$ npx tsx onboard_user.ts --did did:t3n:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa --label "Amma" --credits 3000
Pause household onboarding — DRY RUN
org:     did:t3n:ae0f49e2…adc5 (did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5)
journal: proof/onboarding_journal.json — 0 entry(ies), 0 funded, 0 credits
source:  organisation balance (fundAgent fromOrg) — no network calls

did:t3n:aaaaaaaa…aaaa (Amma, 3000 credits):
  1. addOrganisationMember(did:t3n:ae0f49e2…adc5, did:t3n:aaaaaaaa…aaaa)
  2. fundAgent(did:t3n:aaaaaaaa…aaaa, 3000000000 base units, { note: "Kavach household onboarding credit", fromOrg: did:t3n:ae0f49e2…adc5 })

Dry run complete — 0 network calls, 0 credits spent. Re-run with --live after a top-up (BLOCKERS.md).
```

Multi-DID batches, `--source tenant`, and invalid-DID rejection (`error [invalid_did]`) were also
exercised; `--live` was **not** run (credits = 0).

## Traction dashboard (`/traction`, `/api/traction`)

`npm run dashboard` → `http://127.0.0.1:8787/traction`. Every number is recomputed at request time
from `proof/step7_contract_run.log`, `proof/step10_household2_run.log`,
`proof/step12_household3_run.log`, `proof/step13_household4_run.log`,
`proof/step14_household5_run.log`, `proof/step15_household6_run.log`,
`proof/step16_household7_run.log`, `proof/step17_household8_run.log`, `proof/onboarding_journal.json` and the cost table in
`STEP7_CONTRACT.md`; the page makes no live calls and counts no offline-mock receipts.
(Refreshed after step 19; the step-9 snapshot had 3 active DIDs / 22 checks / 8,352.01 credits.)

| Metric | Value | How it is derived |
|---|---|---|
| Unique DIDs with activity | **13** (14 provisioned incl. the org) | receipts by caller: tenant DID (owner self-calls) + agent 1 (household 1) + agent 2 (household 2) + agent 3 (household 3) + agent 4 (household 4) + agent 5 (household 5) + agent 6 (household 6, Mum) + agent 7 (household 6, Dad) + agent 8 (household 7, Nani) + agent 9 (household 7, Carer) + agent 10 (household 8, Builder) + agent 11 (household 9, Papa) + agent 12 (household 10, Léa) |
| Household user DIDs funded | **0** (org balance 0) | `proof/onboarding_journal.json` |
| Payment checks | **142** | 17 receipt lines in `proof/step7_contract_run.log` + 5 in `proof/step10_household2_run.log` + 9 in `proof/step12_household3_run.log` + 11 in `proof/step13_household4_run.log` + 12 in `proof/step14_household5_run.log` + 15 in `proof/step15_household6_run.log` (8 Mum + 6 Dad + 1 owner) + 18 in `proof/step16_household7_run.log` (9 Nani + 7 Carer + 2 owner) + 17 in `proof/step17_household8_run.log` (13 Builder + 4 owner) + 18 in `proof/step18_household9_run.log` (14 Papa + 4 owner) + 20 in `proof/step19_household10_run.log` (15 Léa + 5 owner) |
| — delegated agent | **122** | 13 household 1 (seq 1–6, 8–10, 12, 14, 15, 17) + 5 household 2 (seq 1–5) + 9 household 3 (seq 1–9) + 11 household 4 (seq 1–11) + 12 household 5 (seq 1–12) + 14 household 6 (8 Mum: seq 1, 3, 6, 8, 9, 11, 13, 15; 6 Dad: seq 2, 4, 7, 10, 12, 14) + 16 household 7 (9 Nani: seq 1, 3, 5, 7, 10, 12, 13, 16, 18; 7 Carer: seq 2, 6, 8, 9, 11, 15, 17) + 13 household 8 (Builder: seq 1–8, 11, 12, 14, 16, 17) + 14 household 9 (Papa: seq 1–9, 12, 13, 15, 17, 18) + 15 household 10 (Léa: seq 1–9, 12, 13, 15, 17, 19, 20) |
| — owner approvals | **20** | `owner approve …` lines (seq 7, 11, 13, 16) + the household-6 shared-vault approval (seq 5) + the household-7 care-pot approvals (seq 4, 14) + the household-8 renovation-pot calls (seq 9 refused after TTL, 10, 13, 15) + the household-9 pension-pot calls (seq 10 refused after TTL, 11, 14, 16) + the household-10 travel-pot calls (seq 10 refused after TTL, 11, 14, 16, 18) |
| Verdicts | **ALLOW 44 · HOLD 36 · BLOCK 62** | aggregated from the same lines (household 1 agent 2/5/6, owner 4/0/0; household 2 agent 1/2/2; household 3 agent 3/2/4; household 4 agent 3/3/5; household 5 agent 4/2/6; household 6 Mum 4/1/3, Dad 3/1/2, owner 1/0/0; household 7 Nani 2/3/4, Carer 2/1/4, owner 2/0/0; household 8 Builder 1/4/8, owner 3/1/0; household 9 Papa 1/4/9, owner 3/1/0; household 10 Léa 1/5/9, owner 4/1/0) |
| Credits consumed | **39,552.01** | delegated **36,600** = 122 × 300 (rate measured exact 2026-12-17: 3,300 → 0 over 11 calls) + owner **2,952.01** = tenant balance delta 9,992,699.49 → 9,989,747.48 across 13 self-calls |

`proof/traction.json` is the deterministic snapshot of the same model (no timestamp) and is pinned
in `proof/manifest.json` (`sha256 58a6125d…`). After a live run or an onboarding run:
`npm run traction` → update the pin in `proof/manifest.json` → `./verify.sh`.

## Verification (real output)

| Check | Command | Result |
|---|---|---|
| New tests | `node --import tsx --test app/tests/onboarding.test.ts app/tests/traction.test.ts` | **17 passed, 0 failed** (9 onboarding + 8 traction) |
| Full TS suite | `npm test` | **48 passed, 0 failed** at step 9 (now 56 with the household-2…10 traction tests) |
| Typecheck | `npm run typecheck` | clean (includes `onboard_user.ts`, `scripts/build_traction.ts`) |
| Artifact build | `npm run traction` | at step 9: `active=3, checks=22, verdicts 7/7/8, credits=8352.01` — now `active=13, checks=142 (122 agent + 20 owner), verdicts 44/36/62, credits=39552.01` |
| Artifact in sync | `app/tests/traction.test.ts` | committed `proof/traction.json` deep-equals a fresh build |
| Cross-check | `app/tests/traction.test.ts` | constants match `STEP7_CONTRACT.md` (`6,852.01`, `300 credits each`, `90.13`) and `STEP10_HOUSEHOLD2.md` (`1,500`, total `8,352.01`) + identity DIDs in docs |
| One-command verify | `./verify.sh` | **VERIFY: ALL OK** — see `proof/verify_last.json` |

What the tests cover:

- onboarding: DID normalisation/validation, `shortDid`, credits bounds; exact two-call plan and
  base-unit amount (org + tenant source); execution order and journal fields; idempotent re-run;
  "already a member" tolerated; fund failure recorded then resumed at the funding step only;
  `stopOnError` vs continue; bad request rejects the batch before any call; journal file atomic
  round-trip and shape validation.
- traction: log parser on the real 17-receipt log (callers, seqs, verdicts, reasons, heads; error
  lines ignored); credit arithmetic + doc cross-check + identity DIDs in `ONBOARDING.md`; model
  derivation (rows per DID, unique counts, onboarding summary); artifact sync with the pinned
  `proof/traction.json`; HTML rendering incl. escaping a `<script>` journal label and a funded user
  DID row; demo-server `/traction` + `/api/traction` + links from `/` and `/judge`; number formatting.

## Live attempt — 2026-12-18 (refused, see `STEP11_ONBOARDING_ATTEMPT.md`)

A fresh Ethereum key authenticated on testnet and received `did:t3n:4910afd3fbe09427b36a6fc50f131f5fc983d889`
(balance 0; key only in `~/.hermes/secrets/t3n_runtime.env`). Running

```bash
npx tsx onboard_user.ts --did did:t3n:4910afd3fbe09427b36a6fc50f131f5fc983d889 --label "Amma" --credits 3000 --source tenant --live
```

produced:

```text
✗ did:t3n:4910afd3…d889 addOrganisationMember — RPC_ERROR: RPC Error: input: user_did 4910afd3fbe09427b36a6fc50f131f5fc983d889 does not exist — can't attribute a non-user
journal: 0 funded / 1 entries, 0 credits recorded
```

`fundAgent` was not attempted (`stopOnError` default) and no credits moved. Cause: `addOrganisationMember`
attaches an **already-registered human user**; a directory user needs a verified email (`user-upsert`
is gated on `EmailNotVerified` until OTP/OIDC login proves one). A wallet-only session gets an
opaque DID from `authenticate()` but no user row. Raw output: `proof/step11_onboarding_run.log`.

## Pending (live user-DID onboarding — `BLOCKERS.md`)

1. **A verified-email human user DID is the missing prerequisite** (not credits): someone signs in
   at the T3N claim page or with email-OTP/OIDC, yielding a registered user DID. Org balance is
   still 0 (only a cluster operator can top an org up); the admin tenant balance is funded, so
   `--source tenant` works as soon as the membership call succeeds.
2. **Onboard household user DIDs** (e.g. 2–3 DIDs at 3,000 credits each — 10 delegated checks at
   300 each) using that DID:

   ```bash
   npx tsx onboard_user.ts --did did:t3n:<40hex> --label "Amma" --credits 3000 --source tenant --live
   # org-funded: needs an org top-up; or add --source tenant to fund from the admin tenant balance
   # budget example: 3 households × 3,000 = 9,000 credits
   ```

   Record any created keys outside this repo (`~/.hermes/secrets/t3n_runtime.env`, chmod 600); only
   the journal DIDs + labels belong in `proof/onboarding_journal.json`.
3. **Run checks for the new DIDs** (their own policy + delegated agent checks) so their credits are
   consumed; append the receipts to the evidence and regenerate `npm run traction` + the manifest
   pin + `./verify.sh`.
4. **Re-run `--live`** of the onboarding path once a registered DID exists; verify the journal
   shows `funded` + `seq_no` and `state2.ts` / balance reads confirm the transfer.

## Honest limits

- **No user DID has been onboarded on testnet yet.** The one live attempt (wallet-only DID) was
  refused at `addOrganisationMember` because the DID is not a registered user; org balance is still
  0 and `fundAgent(fromOrg)` is untested live. The human-member `fundAgent` path (tenant balance)
  is what the blocked call was meant to prove.
- **The tenant-balance fallback (`--source tenant`) is from the SDK docs** ("authorisation is
  organisation membership, not a check that agentDid is an agent"); T3 group reports one builder
  seeing `not a user` from personal-balance funding before membership. Membership is added first
  here; if the SDK refuses, use the org-funded path after the org top-up.
- **Credits figures are the recorded 2026-12-18 step-7 run:** agent 3,900 = 13 delegated calls × 300
  (rate measured exact 2026-12-17: 3,300 → 0 over 11 calls); owner 2,952.01 is the observed tenant
  balance delta (9,992,699.49 → 9,989,747.48) across 13 self-calls. The separate live app smoke
  (6 receipts, 2,760.86 credits) is not counted here. No offline-mock receipts are counted.
- **The dashboard today shows one household** (tenant + agent). Multi-household routing in the app
  UI is not built; the onboarding module/journal and DID ledger support multiple user DIDs and the
  page will list them as journal entries appear.
