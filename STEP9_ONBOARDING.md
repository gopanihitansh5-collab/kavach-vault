# Step 9 — household onboarding (org-funded user DIDs) + traction dashboard

Date: 2026-12-18 (UTC). **Status: built and tested offline; the live onboarding calls wait on
testnet credits** (tenant + org + agent are all at 0 — see `BLOCKERS.md`). No live T3N call was made
in this step.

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
| Onboarding journal | `proof/onboarding_journal.json` | Per-user-DID record (`pending → member-added → funded`, ledger seq, error); starts empty |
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
from `proof/step7_contract_run.log`, `proof/onboarding_journal.json` and the cost table in
`STEP7_CONTRACT.md`; the page makes no live calls and counts no offline-mock receipts.

| Metric | Value | How it is derived |
|---|---|---|
| Unique DIDs with activity | **2** (3 provisioned incl. the org) | receipts by caller: tenant DID (owner self-calls) + agent DID (delegated) |
| Household user DIDs funded | **0** (pending credits) | `proof/onboarding_journal.json` |
| Payment checks | **15** | 15 receipt lines in `proof/step7_contract_run.log` |
| — delegated agent | **11** | non-owner verdict lines with a receipt (seq 1–6, 8–10, 12, 14) |
| — owner approvals | **4** | `owner approve …` lines (seq 7, 11, 13, 15) |
| Verdicts | **ALLOW 5 · HOLD 5 · BLOCK 5** | aggregated from the same lines (agent 2/4/5, owner 3/1/0) |
| Credits consumed | **5,921.93** | agent **3,300** = 11 × 300 (agent funded 3,300 → 0, exact) + owner **2,621.93** = phase remainder (balance path 5,921.93 → 0 after moving 3,300 to the agent) |

`proof/traction.json` is the deterministic snapshot of the same model (no timestamp) and is pinned
in `proof/manifest.json` (`sha256 745f325a…`). After a live run or an onboarding run:
`npm run traction` → update the pin in `proof/manifest.json` → `./verify.sh`.

## Verification (real output)

| Check | Command | Result |
|---|---|---|
| New tests | `node --import tsx --test app/tests/onboarding.test.ts app/tests/traction.test.ts` | **16 passed, 0 failed** (9 onboarding + 7 traction) |
| Full TS suite | `npm test` | **47 passed, 0 failed** (31 existing + 16 new) |
| Typecheck | `npm run typecheck` | clean (includes `onboard_user.ts`, `scripts/build_traction.ts`) |
| Artifact build | `npm run traction` | `unique DIDs active=2 (provisioned 3, user DIDs funded 0), checks=15 (11 agent + 4 owner), verdicts 5/5/5, credits=5921.93` |
| Artifact in sync | `app/tests/traction.test.ts` | committed `proof/traction.json` deep-equals a fresh build |
| Cross-check | `app/tests/traction.test.ts` | constants match `STEP7_CONTRACT.md` (`5,921.93`, `300 credits each`, `90.13`) and `ONBOARDING.md` DIDs |
| One-command verify | `./verify.sh` | **VERIFY: ALL OK** — see `proof/verify_last.json` |

What the tests cover:

- onboarding: DID normalisation/validation, `shortDid`, credits bounds; exact two-call plan and
  base-unit amount (org + tenant source); execution order and journal fields; idempotent re-run;
  "already a member" tolerated; fund failure recorded then resumed at the funding step only;
  `stopOnError` vs continue; bad request rejects the batch before any call; journal file atomic
  round-trip and shape validation.
- traction: log parser on the real 15-receipt log (callers, seqs, verdicts, reasons, heads; error
  lines ignored); credit arithmetic + doc cross-check + identity DIDs in `ONBOARDING.md`; model
  derivation (rows per DID, unique counts, onboarding summary); artifact sync with the pinned
  `proof/traction.json`; HTML rendering incl. escaping a `<script>` journal label and a funded user
  DID row; demo-server `/traction` + `/api/traction` + links from `/` and `/judge`; number formatting.

## Pending (blocked on credits — `BLOCKERS.md`)

1. **Top up the org (or the tenant) balance.** The organisation `did:t3n:ae0f49e2…adc5` has 0
   credits and no self-service top-up; T3 tops up test credits when a DID is dropped in the
   developer group, or the tenant can re-claim at https://www.terminal3.io/claim-page.
2. **Onboard household user DIDs** (e.g. 2–3 DIDs at 3,000 credits each — 10 delegated checks at
   300 each):

   ```bash
   npx tsx onboard_user.ts --did did:t3n:<40hex> --label "Amma" --credits 3000 --live
   # budget example: 3 households × 3,000 = 9,000 credits from the org balance
   ```

   Record the created DIDs/keys outside this repo (`~/.hermes/secrets/t3n_runtime.env`, chmod 600);
   only the journal DIDs + labels belong in `proof/onboarding_journal.json`.
3. **Run checks for the new DIDs** (their own policy + delegated agent checks) so their credits are
   consumed; append the receipts to the evidence and regenerate `npm run traction` + the manifest
   pin + `./verify.sh`.
4. **`--live` smoke** of the onboarding path itself once a source balance is non-zero; verify the
   journal shows `funded` + `seq_no` and `state2.ts` / balance reads confirm the transfer.

## Honest limits

- **No user DID has been onboarded on testnet yet** — org balance is 0; the live calls are
  untested against the real SDK beyond type compatibility with `T3nClient`.
- **The tenant-balance fallback (`--source tenant`) is from the SDK docs** ("authorisation is
  organisation membership, not a check that agentDid is an agent"); T3 group reports one builder
  seeing `not a user` from personal-balance funding before membership. Membership is added first
  here; if the SDK refuses, use the org-funded path after the org top-up.
- **Credits figures are the recorded step-7 phase, not an invoice:** agent 3,300 is exact (funded
  3,300 → 0 over 11 calls); owner 2,621.93 is the phase remainder and includes set-policy, status
  and forget self-calls. No offline-mock receipts are counted.
- **The dashboard today shows one household** (tenant + agent). Multi-household routing in the app
  UI is not built; the onboarding module/journal and DID ledger support multiple user DIDs and the
  page will list them as journal entries appear.
