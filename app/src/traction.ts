/**
 * Traction dashboard — unique DIDs × checks × credits.
 *
 * The grant scores "T3 credits consumed across unique DIDs + dashboard proof". This module derives
 * that metric from recorded artifacts, never from typed-in numbers:
 *
 *   - `proof/step7_contract_run.log` — the real 17-receipt live run on contract 1315 (13 delegated
 *     agent `check-payment` receipts + 4 owner approval receipts, 2026-12-18);
 *   - `proof/step10_household2_run.log` — the 5-receipt live run of household 2 (Kavach Guard — Amma);
 *   - `proof/step12_household3_run.log` — the 9-receipt live run of household 3 (Kavach Guard — Rohan,
 *     teen allowance policy: ALLOW/HOLD/BLOCK incl. category_not_allowed and daily_limit_reached);
 *   - `proof/step13_household4_run.log` — the 11-receipt live run of household 4 (Kavach Guard — Priya,
 *     student budget, 60 s hold TTL: first live proofs of hold_mismatch, merchant_not_allowed,
 *     currency_mismatch and hold_expired);
 *   - `proof/step14_household5_run.log` — the 12-receipt live run of household 5 (Kavach Guard — Grandad,
 *     elder scam-shield: two scam merchants blocked, allowlist, category + hold-limit blocks, daily cap);
 *   - `proof/step15_household6_run.log` — the 15-receipt live run of household 6, a SHARED FAMILY VAULT:
 *     two agents (`Kavach Guard — Mum` and `Kavach Guard — Dad`) under ONE policy and ONE ledger, so the
 *     daily count and monthly budget are enforced across both (8 Mum + 6 Dad receipts + 1 owner approval);
 *   - `proof/step16_household7_run.log` — the 18-receipt live run of household 7, NANI'S CARE POT: two
 *     agents (`Kavach Guard — Nani` and `Kavach Guard — Carer`) sharing one care policy + ledger with a
 *     60 s hold TTL — first live proof of the auto-minted hold id (`hold-1`), hold expiry + renewal and
 *     owner re-approval (9 Nani + 7 Carer receipts + 2 owner approvals);
 *   - `proof/step17_household8_run.log` — the 17-receipt live run of household 8, THE RENOVATION POT:
 *     one agent (`Kavach Guard — Builder`) on a £1,000 renovation policy — first live proof that an
 *     expired hold cannot be approved even by the owner (it is renewed first), plus a minted hold id,
 *     allowlist/category/hold-limit blocks, `duplicate_payment`, `daily_limit_reached` and
 *     `monthly_limit_exceeded` (13 Builder receipts + 4 owner approvals); the agent was onboarded by
 *     retiring the tenant's voicepay self-grant row to free a slot at the 10-delegatee platform cap;
 *   - `proof/step18_household9_run.log` — the 18-receipt live run of household 9, PAPA'S PENSION POT:
 *     one agent (`Kavach Guard — Papa`) on a ₹15,000/month INR policy (paise amounts) — the first INR
 *     household, so a GBP request against the INR pot is a live `currency_mismatch` block; a 60 s
 *     hold TTL, a minted hold id, allowlist/category/hold-limit blocks, `duplicate_payment`,
 *     `daily_limit_reached` and `monthly_limit_exceeded` (14 Papa receipts + 4 owner approvals);
 *     onboarded by retiring household 2's agent (Kavach Guard — Amma) to free a slot at the cap;
 *   - `proof/step19_household10_run.log` — the 20-receipt live run of household 10, LÉA'S TRAVEL POT:
 *     one agent (`Kavach Guard — Léa`) on a €1,200/month EUR policy (euro-cent amounts) — the first
 *     EUR household, so a GBP request against the EUR pot is a live `currency_mismatch` block; the
 *     FIRST live mid-run `set-policy` tightening (auto ≤ €30 → ≤ €10 with no reset: the same €18
 *     cafe charge that auto-approved at seq 1 now opens a HOLD at seq 15, ledger + chain preserved);
 *     a 60 s hold TTL, a minted hold id, allowlist/category/hold-limit blocks, `duplicate_payment`,
 *     `daily_limit_reached` and `monthly_limit_exceeded` (15 Léa receipts + 5 owner approvals);
 *     onboarded by retiring household 3's agent (Kavach Guard — Rohan) to free a slot at the cap;
 *   - `proof/step20_household11_run.log` — the 19-receipt live run of household 11, SAM'S CAMPUS POT:
 *     one agent (`Kavach Guard — Sam`) on a $600/month USD policy (US-cent amounts) — the first
 *     USD household, so a GBP request against the USD pot is a live `currency_mismatch` block; the
 *     FIRST live mid-run `set-policy` LOOSENING (auto ≤ $10 → ≤ $40 with no reset, right after a
 *     tightening $25 → $10: the same $18 canteen charge that HOLDs in the tight band auto-approves
 *     in the loose band, ledger + chain preserved); a 60 s hold TTL, a minted hold id,
 *     allowlist/category/hold-limit blocks, `duplicate_payment`, `daily_limit_reached` and
 *     `monthly_limit_exceeded` (16 Sam receipts + 3 owner approvals); onboarded by retiring
 *     household 4's agent (Kavach Guard — Priya) to free a slot at the cap;
 *   - `proof/step21_household12_run.log` — the 22-receipt live run of household 12, ANYA'S
 *     SHARE-HOUSE POT: one agent (`Kavach Guard — Anya`) on an A$500/month AUD policy (Australian-
 *     cent amounts) — the first AUD household and the FIRST policy with NO merchant allowlist
 *     (open payee list: only the blocked list applies, so a never-listed merchant like opal-card is
 *     accepted while casino is still blocked); the FIRST live boundary proofs at every amount line
 *     (== auto A$20 ALLOW, auto+1 HOLD, == hold line A$200 HOLD, hold+1 BLOCK, spent + amount ==
 *     the A$500 monthly cap exactly ALLOW, +1 cent BLOCK monthly_limit_exceeded); the FIRST live
 *     proof that an owner `guardian_approved` request for an unknown payment creates a HOLD
 *     instead of executing; a 60 s hold TTL, a minted hold id, hold_mismatch, currency_mismatch
 *     (GBP request against the AUD pot), duplicate_payment, merchant_blocked, category_not_allowed
 *     (14 Anya receipts + 8 owner receipts); onboarded by retiring household 5's agent (Kavach
 *     Guard — Grandad) to free a slot at the cap;
 *   - `proof/step22_household13_run.log` — the 22-receipt live run of household 13, KIRAN'S
 *     WORKSHOP POT: one agent (`Kavach Guard — Kiran`) on a C$400/month CAD policy (Canadian-cent
 *     amounts) — the first CAD household; the FIRST live exercise of the contract's DEFAULT hold
 *     TTL (the policy omits `hold_ttl_secs`, so a hold expires 86,400 s after the receipt);
 *     the FIRST live mid-run `set-policy` HOLD-LIMIT tightening that invalidates an ALREADY-PENDING
 *     hold (owner approval refused `amount_above_hold_limit`, hold survives, restored limit → the
 *     same hold approves); the FIRST live explicit DAILY-CAP boundary pair (the 5th charge of the
 *     day ALLOWs, the next check BLOCKs `daily_limit_reached`); the FIRST live proof that the daily
 *     cap also refuses an owner approval of a pending hold (hold not consumed); and the FIRST live
 *     proof that the guardian's own payment obeys the same policy (owner auto-band ALLOW, owner
 *     above the ceiling BLOCK) (14 Kiran receipts + 8 owner receipts); onboarded by retiring
 *     household 6's agent (Kavach Guard — Mum) at the unique-delegatee cap — the cap counts unique
 *     grantees, so retiring one row of agent 1 (whose `voicepay` row stayed) did not free a slot;
 *   - `proof/step23_household14_run.log` — the 27-receipt live run of household 14, YUKI'S TOKYO
 *     ALLOWANCE: one agent (`Kavach Guard — Yuki`) on a ¥30,000/month JPY policy (whole yen — JPY
 *     has no minor unit) — the first JPY household (seventh currency, GBP/INR/EUR/USD/AUD/CAD/JPY)
 *     and the FIRST live policy with NO `daily_limit` key: eight same-day charges ALLOW (where every
 *     earlier policy capped the day at 3–10), proving the optional daily cap is really absent; the
 *     FIRST live rejection of invalid policies at `set-policy` (six malformed policies — auto above
 *     hold, hold_ttl 30 s, unknown key, daily_limit 0, duplicate category, uppercase merchant —
 *     refused at the enclave with field-naming messages, and an agent check then returns BLOCK
 *     `no_policy`, so nothing was stored); the FIRST live proof of the 60 s MINIMUM
 *     `hold_ttl_secs` boundary (hold expires 60 s after the receipt, `hold_expired` renewal also
 *     60 s); the exact ¥30,000 monthly-cap boundary pair (`spent == ¥30,000` ALLOW, +1 yen BLOCK
 *     `monthly_limit_exceeded`); plus a minted `hold-1`, `duplicate_payment`, `merchant_blocked`,
 *     `category_not_allowed`, `currency_mismatch` (GBP request against the JPY pot),
 *     `merchant_not_allowed`, `hold_mismatch`, `amount_above_hold_limit` and an owner above-ceiling
 *     block (19 Yuki receipts + 8 owner receipts); onboarded by retiring ALL grant rows of
 *     household 7's co-agent (Kavach Guard — Carer) at the 10-unique-delegatee cap;
 *   - `proof/step24_household15_run.log` — the 23-receipt live run of household 15, WEI'S SINGAPORE
 *     ALLOWANCE: one agent (`Kavach Guard — Wei`) on an S$300/month SGD policy — the first SGD
 *     household (eighth currency: GBP/INR/EUR/USD/AUD/CAD/JPY/SGD) and the FIRST live
 *     APPROVAL-ONLY policy: `auto_approve_cents: 0` leaves the auto-approval band empty, so even
 *     the smallest valid payment (S$0.01) opens a HOLD and the agent's 15 receipts contain ZERO
 *     ALLOWs — every ALLOW is an explicit owner approval; also the first live proof that the
 *     guardian's own payment is held when the auto band is empty (owner o-1 without
 *     `guardian_approved` → HOLD, a second explicit owner call → ALLOW), the exact S$300.00
 *     monthly-cap boundary pair (== S$38.99 remaining HOLD → owner-approved → spent S$300.00;
 *     +S$0.01 BLOCK `monthly_limit_exceeded`), the S$200 hold-line boundary (== S$200 HOLD,
 *     +S$0.01 BLOCK), a minted `hold-1`, `hold_mismatch`, `duplicate_payment`, `merchant_blocked`,
 *     `category_not_allowed`, `currency_mismatch` (GBP request against the SGD pot),
 *     `merchant_not_allowed`, `amount_above_hold_limit` (15 Wei receipts + 8 owner receipts);
 *     onboarded by retiring ALL grant rows of household 8's agent (Kavach Guard — Builder) at
 *     the 10-unique-delegatee cap;
 *   - `proof/step25_household16_run.log` — the 15-receipt live run of household 16, MARCO'S ZURICH
 *     APPRENTICESHIP POT: one agent (`Kavach Guard — Marco`) on a CHF 100/month policy — the first
 *     CHF household (ninth currency: GBP/INR/EUR/USD/AUD/CAD/JPY/SGD/CHF) and the FIRST live
 *     policy with an EMPTY HOLD BAND: `auto_approve_cents == hold_limit_cents` (CHF 50.00), so the
 *     hold band `auto < amount <= hold_limit` has no members — the boundary amount ALLOWs, one
 *     rappen over it is a straight BLOCK `amount_above_hold_limit` (not a HOLD), and the run
 *     contains ZERO HOLD receipts (ALLOW 4 / HOLD 0 / BLOCK 11); CHF 0.01 auto-approves (mirror of
 *     household 15 where S$0.01 was held); `guardian_approved` is ignored in the auto band
 *     (`auto_approve`) and cannot bypass the ceiling; the FIRST live proof the deny list wins over
 *     the allow list (`manor` on BOTH lists → `merchant_blocked`); the first live 7-day MAX
 *     `hold_ttl_secs` boundary at `set-policy` (604,801 refused, 604,800 accepted and echoed); the
 *     exact CHF 100.00 monthly-cap boundary pair and the guardian's own payment refused by the
 *     exhausted pot; plus `duplicate_payment`, `merchant_blocked`, `category_not_allowed`,
 *     `currency_mismatch` (GBP request against the CHF pot), `merchant_not_allowed`
 *     (14 Marco receipts + 1 owner receipt); onboarded by retiring ALL grant rows of household
 *     10's agent (Kavach Guard — Léa) at the 10-unique-delegatee cap;
 *   - `proof/step26_household17_run.log` — the 16-receipt live run of household 17, AISHA'S DUBAI
 *     STUDY POT: one agent (`Kavach Guard — Aisha`) on an AED 500/month policy — the first AED
 *     household (tenth currency: GBP/INR/EUR/USD/AUD/CAD/JPY/SGD/CHF/AED) and the FIRST live
 *     policy with the TIGHTEST LEGAL POT SHAPE: `hold_limit_cents == monthly_limit_cents`
 *     (AED 500.00 — the validator only requires `monthly_limit_cents >= hold_limit_cents`), so one
 *     hold-band payment can consume the whole pot; the floor is proved too — a policy with
 *     `monthly_limit_cents` 49999 (hold − 1) is refused at `set-policy`. Also the FIRST live proof
 *     that an auto-band ALLOW clears a pending hold: after a HOLD for `a-2` (AED 100.01) the owner
 *     loosens auto 10,000 → 15,000 with no `forget`, and the same `a-2` then ALLOWs with reason
 *     `auto_approve` (the `delete_hold` branch). A hold-band amount (30,000) one fils over the
 *     remaining monthly room (29,999) is a BLOCK `monthly_limit_exceeded`, not a HOLD; the exact
 *     remaining 29,999 HOLDs and is owner-approved → spent == AED 500.00 == hold == monthly; pot
 *     empty → BLOCK monthly_limit_exceeded on AED 0.01, ceiling checked first on 99,999
 *     (`amount_above_hold_limit`), plus GBP `currency_mismatch`, `merchant_not_allowed`,
 *     `merchant_blocked`, `category_not_allowed`, `duplicate_payment`, a 300 s hold TTL and the
 *     guardian's own payment refused by the exhausted pot (14 Aisha receipts + 2 owner receipts);
 *     onboarded by retiring ALL grant rows of household 6's second agent (Kavach Guard — Dad) at
 *     the 10-unique-delegatee cap;
 *   - `proof/step27_household18_run.log` — the 14-receipt live run of household 18, TAMA'S AUCKLAND
 *     FLAT POT: one agent (`Kavach Guard — Tama`) on an NZ$20.00 one-payment pot — the first NZD
 *     household (eleventh currency: GBP/INR/EUR/USD/AUD/CAD/JPY/SGD/CHF/AED/NZD) and the FIRST
 *     live ONE-PAYMENT POT: `auto_approve_cents == hold_limit_cents == monthly_limit_cents`
 *     (the validator requires only `auto <= hold <= monthly`), so a single auto-band ALLOW consumes
 *     the whole monthly pot and the hold band is empty (ALLOW 2 / HOLD 0 / BLOCK 12). Also the
 *     FIRST live policy with `daily_limit: 1` (the minimum) and the rule-order pairing that comes
 *     with it: with the pot full AND the day used up the reason is `monthly_limit_exceeded`
 *     (monthly evaluated before daily); after the owner RAISES the monthly limit 2,000 → 4,000
 *     with no `forget` (first live mid-month monthly raise: spent stays 2000, room 0 → 2000) the
 *     same 1-cent payment is BLOCK `daily_limit_reached` while room remains; after the owner
 *     loosens `daily_limit` 1 → 2 (no `forget`) the next NZ$20.00 auto-approves and fills the
 *     raised pot exactly. `duplicate_payment` is checked BEFORE the caps (replay of the spent
 *     payment blocks duplicate, not monthly); the FIRST live rejection of `daily_limit: 1001`
 *     (above the 1..1000 validator range); ceiling before pot on 2,001; GBP `currency_mismatch`,
 *     `merchant_not_allowed`, `merchant_blocked`, `category_not_allowed`; the guardian's own o-1
 *     and o-2 payments refused by the spent pot (12 Tama receipts + 2 owner receipts); onboarded
 *     by retiring ALL grant rows of household 11's agent (Kavach Guard — Sam) at the
 *     10-unique-delegatee cap;
 *   - `proof/onboarding_journal.json` — the user DIDs onboarded under the Kavach Labs org
 *     (`app/src/onboarding.ts`; one live attempt recorded, refused at the directory gate);
 *   - `STEP7_CONTRACT.md` § Credit costs observed — the observed balance path used for credits.
 *
 * `buildTractionArtifact` is deterministic and written to `proof/traction.json` (pinned in the
 * manifest); `buildTractionModel` adds a render timestamp for the `/traction` page. Counts from the
 * offline TypeScript mock are never included: traction means testnet credits, not demo receipts.
 */

import fs from "node:fs";
import path from "node:path";
import { escapeHtml, formatTime } from "./dashboard.ts";
import {
  readJournal,
  shortDid,
  summariseJournal,
  type OnboardingEntry,
  type OnboardingJournal,
} from "./onboarding.ts";
import type { Verdict } from "./types.ts";

// ---------------------------------------------------------------------------
// Recorded facts (cross-checked against ONBOARDING.md and STEP7_CONTRACT.md by the tests)
// ---------------------------------------------------------------------------

export const RECORDED_IDENTITIES = {
  tenant: {
    did: "did:t3n:6ec29eeb5cb122d05e006391d2c954b2390032ed",
    label: "Kavach household — tenant / guardian owner",
    role: "Household owner (self-calls: set-policy, approvals, status, forget)",
  },
  org: {
    did: "did:t3n:ae0f49e27d2c05bbf02c7685d160db02087eadc5",
    label: "Kavach Labs — organisation",
    role: "Organisation admin (adds members, funds user DIDs from the org balance)",
  },
  agent: {
    did: "did:t3n:77b06d5c9042d79671334a8d16bd1876b443b566",
    label: "Kavach Guard — org-owned payment agent",
    role: "Delegated check-payment only (pausevault 0.1.1)",
  },
  agent2: {
    did: "did:t3n:7782ef2dba37ae207788ec3543c7f797831dfc07",
    label: "Kavach Guard — Amma (household 2)",
    role: "Second household agent DID (org-owned) — delegated check-payment only",
  },
  agent3: {
    did: "did:t3n:ec13a5f04fb1d59a478dac8c66c6076560922e99",
    label: "Kavach Guard — Rohan (household 3, teen allowance)",
    role: "Third household agent DID (org-owned) — delegated check-payment only, tighter teen-allowance policy",
  },
  agent4: {
    did: "did:t3n:71182db34847ecaf1da59a464a49d6cb508e1228",
    label: "Kavach Guard — Priya (household 4, student budget)",
    role: "Fourth household agent DID (org-owned) — delegated check-payment only, student-budget policy with a 60 s hold TTL",
  },
  agent5: {
    did: "did:t3n:8e80c680944d7e674bf6bb9994982d524e39a533",
    label: "Kavach Guard — Grandad (household 5, elder scam-shield)",
    role: "Fifth household agent DID (org-owned) — delegated check-payment only, elder scam-shield policy (allowlist, scam merchants blocked, 4/day)",
  },
  agent6: {
    did: "did:t3n:ee73dce031cb8009095b8cf0fcef6264fcdb5265",
    label: "Kavach Guard — Mum (household 6, shared family vault)",
    role: "Sixth household agent DID (org-owned) — shares one policy + one ledger with Kavach Guard — Dad; delegated check-payment only",
  },
  agent7: {
    did: "did:t3n:3f204786506cf693febbd95a93ac68881173c73b",
    label: "Kavach Guard — Dad (household 6, shared family vault)",
    role: "Seventh household agent DID (org-owned) — shares one policy + one ledger with Kavach Guard — Mum; delegated check-payment only",
  },
  agent8: {
    did: "did:t3n:2501f4c6977de6bdc7754a342a44bb9ddcb39d0b",
    label: "Kavach Guard — Nani (household 7, care pot)",
    role: "Eighth household agent DID (org-owned) — Nani's own voice agent; shares one care policy + one ledger with Kavach Guard — Carer; delegated check-payment only",
  },
  agent9: {
    did: "did:t3n:c273dd4cde2d9d7e33354ba0df334f7d81efe403",
    label: "Kavach Guard — Carer (household 7, care pot)",
    role: "Ninth household agent DID (org-owned) — the home carer's agent; shares one care policy + one ledger with Kavach Guard — Nani; delegated check-payment only",
  },
  agent10: {
    did: "did:t3n:8ab5207492f5f1427bcaf0ea578986a0c2ad0952",
    label: "Kavach Guard — Builder (household 8, renovation pot)",
    role: "Tenth household agent DID (org-owned) — the builder's payment agent drawing on the homeowner's £1,000 renovation pot; delegated check-payment only; onboarded by retiring the tenant's voicepay self-grant row to free a slot at the 10-delegatee platform cap",
  },
  agent11: {
    did: "did:t3n:1ee5f349ed3312681cc4ed644300c1b4163f1ccd",
    label: "Kavach Guard — Papa (household 9, INR pension pot)",
    role: "Eleventh household agent DID (org-owned) — the first INR household — Papa's ₹15,000/month INR pension pot (paise amounts); delegated check-payment only; onboarded by retiring household 2's agent (Kavach Guard — Amma) to free a slot at the 10-delegatee platform cap",
  },
  agent12: {
    did: "did:t3n:d9313dd667674515d5bca98f0029c061b56f4893",
    label: "Kavach Guard — Léa (household 10, EUR travel pot)",
    role: "Twelfth household agent DID (org-owned) — the first EUR household — Léa's €1,200/month EUR travel pot (euro-cent amounts), with the first live mid-run set-policy tightening (auto ≤ €30 → ≤ €10, no reset); delegated check-payment only; onboarded by retiring household 3's agent (Kavach Guard — Rohan) to free a slot at the 10-delegatee platform cap",
  },
  agent13: {
    did: "did:t3n:839b60239fda1d3e6cd2f8b28bbd91bc95ac126b",
    label: "Kavach Guard — Sam (household 11, USD campus pot)",
    role: "Thirteenth household agent DID (org-owned) — the first USD household — Sam's $600/month USD campus pot (US-cent amounts), with the FIRST live mid-run set-policy loosening (auto ≤ $10 → ≤ $40, no reset) right after a tightening ($25 → $10); delegated check-payment only; onboarded by retiring household 4's agent (Kavach Guard — Priya) to free a slot at the 10-delegatee platform cap",
  },
  agent14: {
    did: "did:t3n:6238c6c64729ed0277f35ef2b8de91874a6228e6",
    label: "Kavach Guard — Anya (household 12, AUD share-house pot)",
    role: "Fourteenth household agent DID (org-owned) — the first AUD household and the FIRST policy with NO merchant allowlist (open payee list: only the blocked list applies), Anya's A$500/month share-house pot (Australian-cent amounts), with the FIRST live boundary proofs at every amount line (== auto ALLOW, auto+1 HOLD, == hold line HOLD, hold+1 BLOCK, spent + amount == monthly cap ALLOW, +1 cent BLOCK) and the FIRST live proof that an owner guardian_approved request for an unknown payment creates a HOLD instead of executing; delegated check-payment only; onboarded by retiring household 5's agent (Kavach Guard — Grandad) to free a slot at the 10-delegatee platform cap",
  },
  agent15: {
    did: "did:t3n:d8e09ab9026e2440bd0e48b45793ca8f808e007b",
    label: "Kavach Guard — Kiran (household 13, CAD workshop pot)",
    role: "Fifteenth household agent DID (org-owned) — the first CAD household, Kiran's C$400/month workshop pot (Canadian-cent amounts), with the FIRST live exercise of the contract's DEFAULT 86,400 s hold TTL (policy omits hold_ttl_secs), the FIRST live hold-limit tightening that invalidates an already-pending hold (owner approval blocked amount_above_hold_limit, hold survives, restored limit approves the same hold), the FIRST live explicit daily-cap boundary (5th charge ALLOW, next BLOCK daily_limit_reached), the FIRST live proof the daily cap also refuses an owner approval of a pending hold (hold not consumed), and the FIRST live proof the guardian's own payment obeys the same policy (owner auto-band ALLOW, owner above ceiling BLOCK); delegated check-payment only; onboarded by retiring all grant rows of household 6's agent (Kavach Guard — Mum) at the 10-unique-delegatee platform cap",
  },
  agent16: {
    did: "did:t3n:a1928a7ca392c1aff5f887048ff1acef15db4180",
    label: "Kavach Guard — Yuki (household 14, JPY Tokyo allowance)",
    role: "Sixteenth household agent DID (org-owned) — the first JPY household (seventh currency, whole yen), Yuki's ¥30,000/month Tokyo allowance with the FIRST live policy that has NO daily_limit key (eight same-day charges ALLOW — no daily cap), the FIRST live rejection of invalid policies at set-policy (six malformed policies refused, vault stays empty → BLOCK no_policy), the FIRST live 60 s MINIMUM hold_ttl_secs boundary (expiry + renewal at exactly 60 s), and the exact ¥30,000 monthly-cap boundary pair; delegated check-payment only; onboarded by retiring all grant rows of household 7's co-agent (Kavach Guard — Carer) at the 10-unique-delegatee platform cap",
  },
  agent17: {
    did: "did:t3n:7421e456dfd96604080a063f01ba0aa1d2932a97",
    label: "Kavach Guard — Wei (household 15, SGD approval-only Singapore allowance)",
    role: "Seventeenth household agent DID (org-owned) — the first SGD household (eighth currency) and the FIRST live APPROVAL-ONLY policy (auto_approve_cents 0: the auto-approval band is empty, so even S$0.01 opens a HOLD and no agent check can auto-approve), Wei's S$300/month Singapore allowance with the exact S$300.00 monthly-cap boundary pair and the first live proof the guardian's own payment is held too (owner o-1 → HOLD, second owner call → ALLOW); delegated check-payment only; onboarded by retiring all grant rows of household 8's agent (Kavach Guard — Builder) at the 10-unique-delegatee platform cap",
  },
  agent18: {
    did: "did:t3n:a0736fc6c844028f04875fe49a025b3e4733fdc2",
    label: "Kavach Guard — Marco (household 16, CHF Zurich apprenticeship pot)",
    role: "Eighteenth household agent DID (org-owned) — the first CHF household (ninth currency) and the FIRST live policy with an EMPTY HOLD BAND (auto_approve_cents == hold_limit_cents == CHF 50.00: the boundary amount ALLOWs, one rappen over it is a straight BLOCK amount_above_hold_limit, ZERO HOLD receipts in the run), Marco's CHF 100/month Zurich apprenticeship pot with the exact CHF 100.00 monthly-cap boundary pair, the first live deny-wins-over-allow proof (manor on BOTH lists → merchant_blocked) and the first live 7-day MAX hold_ttl_secs boundary at set-policy (604,801 refused, 604,800 accepted); delegated check-payment only; onboarded by retiring all grant rows of household 10's agent (Kavach Guard — Léa) at the 10-unique-delegatee platform cap",
  },
  agent19: {
    did: "did:t3n:7e857ff27e8ec35a311a9a05481cab20d164fd01",
    label: "Kavach Guard — Aisha (household 17, AED Dubai study pot)",
    role: "Nineteenth household agent DID (org-owned) — the first AED household (tenth currency) and the FIRST live policy with the TIGHTEST LEGAL POT SHAPE (hold_limit_cents == monthly_limit_cents == AED 500.00: one hold-band payment can consume the whole pot; monthly < hold is refused at set-policy), Aisha's AED 500/month Dubai study pot with a 300 s hold TTL, the FIRST live auto-band ALLOW that clears a pending hold (owner loosens auto 10,000 → 15,000 with no forget, the same a-2 payment then ALLOWs auto_approve), and the exact remaining-room boundary (a hold-band 30,000 one fils over the 29,999 remaining is a BLOCK monthly_limit_exceeded; the exact 29,999 HOLDs then approval fills the pot); delegated check-payment only; onboarded by retiring all grant rows of household 6's second agent (Kavach Guard — Dad) at the 10-unique-delegatee platform cap",
  },
  agent20: {
    did: "did:t3n:2bae423e08034f40195dee664208059b482784b2",
    label: "Kavach Guard — Tama (household 18, NZD Auckland flat pot)",
    role: "Twentieth household agent DID (org-owned) — the first NZD household (eleventh currency) and the FIRST live ONE-PAYMENT POT (auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ$20.00: a single auto-band ALLOW consumes the entire monthly pot and the hold band is empty), the first live policy with daily_limit 1 (the minimum) and the first live proof that monthly_limit_exceeded is evaluated before daily_limit_reached when both caps are exhausted (paired with a clean daily_limit_reached once the owner raises the monthly limit with no forget), the first live mid-month monthly-limit raise (2,000 → 4,000, spent stays 2000, room 0 → 2000) and daily-limit loosening (1 → 2), duplicate_payment checked before the caps, the first live rejection of daily_limit 1001 (above 1..1000); delegated check-payment only; onboarded by retiring all grant rows of household 11's agent (Kavach Guard — Sam) at the 10-unique-delegatee platform cap",
  },
} as const;

/**
 * Observed credit costs from the live runs (`STEP7_CONTRACT.md` § Credit costs observed):
 *   - delegated `check-payment` = 300 credits/call: on 2026-12-17 the agent was funded 3,300 and
 *     made 11 calls before its balance reached 0 → exact rate 300;
 *   - the 2026-12-18 scenario run made 13 delegated receipts → 13 × 300 = 3,900 credits;
 *   - the tenant (owner) balance path during that run: 9,992,699.485988 → 9,989,747.478551 →
 *     2,952.01 credits across 13 owner self-calls (set-policy ×3, approvals ×4, status ×4,
 *     forget ×2);
 *   - a status self-call measured 90.13 credits (2026-12-17); the average owner call in this
 *     run is higher because owner `check-payment` approvals cost more than `status`.
 */
export const RECORDED_CREDITS = {
  agent_delegated: 72000,
  owner_self_calls: 2952.01,
  total_consumed: 74952.01,
  per_delegated_check: 300,
  owner_call_measured: 90.13,
} as const;

export const TRACTION_SOURCE = {
  log: "proof/step7_contract_run.log",
  household2: "proof/step10_household2_run.log",
  household3: "proof/step12_household3_run.log",
  household4: "proof/step13_household4_run.log",
  household5: "proof/step14_household5_run.log",
  household6: "proof/step15_household6_run.log",
  household7: "proof/step16_household7_run.log",
  household8: "proof/step17_household8_run.log",
  household9: "proof/step18_household9_run.log",
  household10: "proof/step19_household10_run.log",
  household11: "proof/step20_household11_run.log",
  household12: "proof/step21_household12_run.log",
  household13: "proof/step22_household13_run.log",
  household14: "proof/step23_household14_run.log",
  household15: "proof/step24_household15_run.log",
  household16: "proof/step25_household16_run.log",
  household17: "proof/step26_household17_run.log",
  household18: "proof/step27_household18_run.log",
  onboarding_attempt: "proof/step11_onboarding_run.log",
  journal: "proof/onboarding_journal.json",
  costs: "STEP7_CONTRACT.md § Credit costs observed",
} as const;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ParsedReceipt {
  seq: number;
  caller: "agent" | "owner";
  verdict: Verdict;
  payment_id: string;
  reasons: string[];
  head_short: string;
}

export interface TractionRow {
  did: string;
  short: string;
  kind: "owner" | "agent" | "agent2" | "agent3" | "agent4" | "agent5" | "agent6" | "agent7" | "agent8" | "agent9" | "agent10" | "agent11" | "agent12" | "agent13" | "agent14" | "agent15" | "agent16" | "agent17" | "agent18" | "agent19" | "agent20" | "org" | "user";
  label: string;
  role: string;
  checks: number;
  allow: number;
  hold: number;
  block: number;
  credits: number;
  credits_note: string;
  status: "live" | "queued";
  note: string;
}

export interface TractionArtifact {
  product: "Pause — Kavach Family Vault";
  source: typeof TRACTION_SOURCE;
  identities: typeof RECORDED_IDENTITIES;
  receipts: { total: number; agent: number; owner: number; allow: number; hold: number; block: number };
  credits: {
    total_consumed: number;
    agent_delegated: number;
    owner_self_calls: number;
    per_delegated_check: number;
    owner_call_measured: number;
    derivation: string;
  };
  unique_dids: {
    provisioned: number;
    active: number;
    user_onboarded: number;
    user_funded_credits: number;
  };
  rows: TractionRow[];
  journal: OnboardingJournal;
  onboarding_summary: { total: number; funded: number; failed: number; pending: number; funded_credits: number };
}

export interface TractionModel extends TractionArtifact {
  generated_at: number;
}

// ---------------------------------------------------------------------------
// Log parsing
// ---------------------------------------------------------------------------

const VERDICT_LINE = /^(.*?): verdict=(ALLOW|HOLD|BLOCK) reasons=\[(.*?)\] payment_id=(\S+)/;
const RECEIPT_LINE = /^\s+receipt seq=(\d+) prev=\S+ head=(\S+)/;

export interface LabelledReceipt extends ParsedReceipt {
  /** Text before `: verdict=` — e.g. `agent p-1 tesco groceries 650`, `mum f-1 …`, `owner approve p-2`. */
  label: string;
}

/**
 * Parse the live run log into its evaluated receipts, keeping the line label. A line like
 *   `owner approve p-2: verdict=ALLOW reasons=["guardian_approved"] payment_id=p-2`
 * followed by `   receipt seq=7 prev=… head=…` is one receipt; a line starting with
 * `owner approve` is an owner self-call, every other verdict line is a delegated agent call.
 * Error lines (HTTP 403 `insufficient_credit`) carry no `verdict=` and are ignored.
 */
export function parseLabelledReceipts(text: string): LabelledReceipt[] {
  const lines = text.split("\n");
  const out: LabelledReceipt[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = VERDICT_LINE.exec(lines[i]);
    if (!m) continue;
    let seq = NaN;
    let head = "";
    for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
      const r = RECEIPT_LINE.exec(lines[j]);
      if (r) {
        seq = Number(r[1]);
        head = r[2];
        break;
      }
    }
    if (!Number.isFinite(seq)) continue; // evaluated checks only — a verdict without a receipt is not one
    out.push({
      seq,
      label: m[1],
      caller: /^owner approve\b/.test(m[1]) ? "owner" : "agent",
      verdict: m[2] as Verdict,
      payment_id: m[4],
      reasons: [...m[3].matchAll(/"([^"]+)"/g)].map((x) => x[1]),
      head_short: head,
    });
  }
  return out.sort((a, b) => a.seq - b.seq);
}

export function parseStep7Log(text: string): ParsedReceipt[] {
  return parseLabelledReceipts(text).map(({ label: _label, ...receipt }) => receipt);
}

/**
 * Household 6 runs TWO agents under one shared policy + ledger: lines starting `mum ` belong to
 * Kavach Guard — Mum, `dad ` to Kavach Guard — Dad, and `owner approve` is the guardian's self-call.
 */
export function parseHousehold6Log(text: string): {
  mum: ParsedReceipt[];
  dad: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { mum: [] as ParsedReceipt[], dad: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^mum\b/.test(label)) out.mum.push(receipt);
    else if (/^dad\b/.test(label)) out.dad.push(receipt);
    else if (/^owner approve\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 7 runs TWO agents under one care policy + ledger: lines starting `nani ` belong to
 * Kavach Guard — Nani, `carer ` to Kavach Guard — Carer, `owner approve` is the guardian's self-call.
 */
export function parseHousehold7Log(text: string): {
  nani: ParsedReceipt[];
  carer: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { nani: [] as ParsedReceipt[], carer: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^nani\b/.test(label)) out.nani.push(receipt);
    else if (/^carer\b/.test(label)) out.carer.push(receipt);
    else if (/^owner approve\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 8 runs ONE agent under the renovation policy: lines starting `builder ` belong to
 * Kavach Guard — Builder; every `owner …` line (including an owner approval attempted after the
 * hold TTL expired) is the homeowner's self-call.
 */
export function parseHousehold8Log(text: string): {
  builder: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { builder: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^builder\b/.test(label)) out.builder.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 9 runs ONE agent under the INR pension-pot policy: lines starting `papa ` belong to
 * Kavach Guard — Papa; every `owner …` line (including an owner approval attempted after the
 * hold TTL expired) is the pensioner's own self-call.
 */
export function parseHousehold9Log(text: string): {
  papa: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { papa: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^papa\b/.test(label)) out.papa.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 10 runs ONE agent under the EUR travel-pot policy: lines starting `lea ` belong to
 * Kavach Guard — Léa; every `owner …` line (including an owner approval attempted after the
 * hold TTL expired) is the traveller's own self-call.
 */
export function parseHousehold10Log(text: string): {
  lea: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { lea: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^lea\b/.test(label)) out.lea.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 11 runs ONE agent under the USD campus-pot policy: lines starting `sam ` belong to
 * Kavach Guard — Sam; every `owner …` line (including an owner approval attempted after the
 * hold TTL expired) is the student's own self-call.
 */
export function parseHousehold11Log(text: string): {
  sam: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { sam: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^sam\b/.test(label)) out.sam.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 12 runs ONE agent under the AUD share-house policy: lines starting `anya ` belong to
 * Kavach Guard — Anya; every `owner …` line (including owner approvals attempted after the hold
 * TTL expired and the owner's pre-approve of an unknown payment) is the tenant's own self-call.
 */
export function parseHousehold12Log(text: string): {
  anya: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { anya: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^anya\b/.test(label)) out.anya.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 13 runs ONE agent under the CAD workshop-pot policy: lines starting `kiran ` belong
 * to Kavach Guard — Kiran; every `owner …` line (including owner approvals that are refused
 * because the tightened hold limit invalidated a pending hold or the daily cap is full, and the
 * owner's own auto-band and above-ceiling payments) is the tenant's own self-call.
 */
export function parseHousehold13Log(text: string): {
  kiran: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { kiran: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^kiran\b/.test(label)) out.kiran.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 14 runs ONE agent under the JPY Tokyo-allowance policy: lines starting `yuki ` belong
 * to Kavach Guard — Yuki; every `owner …` line (including the owner's expired-hold renewal, the
 * hold_mismatch, the owner's own auto-band ALLOW and above-ceiling BLOCK) is the tenant's own
 * self-call. The no-receipt `no_policy` probe and the refused invalid-policy / invalid-payment
 * attempts carry no receipt line, so they are not counted.
 */
export function parseHousehold14Log(text: string): {
  yuki: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { yuki: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^yuki\b/.test(label)) out.yuki.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 15 runs ONE agent under the SGD approval-only Singapore policy: lines starting `wei `
 * belong to Kavach Guard — Wei; every `owner …` line (owner approvals, the hold_mismatch attempt,
 * the owner's own o-1 payment that is HELD because auto_approve_cents is 0 and then settled by a
 * second owner call) is the tenant's own self-call.
 */
export function parseHousehold15Log(text: string): {
  wei: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { wei: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^wei\b/.test(label)) out.wei.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 16 runs ONE agent under the CHF Zurich apprenticeship policy: lines starting `marco `
 * belong to Kavach Guard — Marco; every `owner …` line (the owner's own o-1 payment refused by the
 * exhausted pot) is the tenant's own self-call.
 */
export function parseHousehold16Log(text: string): {
  marco: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { marco: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^marco\b/.test(label)) out.marco.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 17 runs ONE agent under the AED Dubai study-pot policy: lines starting `aisha ` belong
 * to Kavach Guard — Aisha; every `owner …` line (the owner's approval of a-3 and the owner's own
 * o-1 payment refused by the exhausted pot) is the tenant's own self-call. The refused invalid
 * policy at set-policy carries no receipt line, so it is not counted.
 */
export function parseHousehold17Log(text: string): {
  aisha: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { aisha: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^aisha\b/.test(label)) out.aisha.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

/**
 * Household 18 runs ONE agent under the NZD Auckland one-payment-pot policy: lines starting `tama `
 * belong to Kavach Guard — Tama; every `owner …` line (the guardian's own o-1 and o-2 payments
 * refused by the spent pot) is the tenant's own self-call. The refused invalid policy
 * (daily_limit 1001) and the mid-run set-policy calls carry no receipt line, so they are not counted.
 */
export function parseHousehold18Log(text: string): {
  tama: ParsedReceipt[];
  owner: ParsedReceipt[];
} {
  const out = { tama: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  for (const { label, ...receipt } of parseLabelledReceipts(text)) {
    if (/^tama\b/.test(label)) out.tama.push(receipt);
    else if (/^owner\b/.test(label)) out.owner.push(receipt);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

function countVerdicts(list: ParsedReceipt[]): { allow: number; hold: number; block: number } {
  const c = { allow: 0, hold: 0, block: 0 };
  for (const r of list) {
    if (r.verdict === "ALLOW") c.allow += 1;
    else if (r.verdict === "HOLD") c.hold += 1;
    else c.block += 1;
  }
  return c;
}

/** Deterministic traction artifact (no timestamp) — written to proof/traction.json. */
export function buildTractionArtifact(repoRoot: string): TractionArtifact {
  const logPath = path.join(repoRoot, TRACTION_SOURCE.log);
  const receipts = parseStep7Log(fs.readFileSync(logPath, "utf8"));
  const h2Path = path.join(repoRoot, TRACTION_SOURCE.household2);
  const h2Receipts = fs.existsSync(h2Path) ? parseStep7Log(fs.readFileSync(h2Path, "utf8")) : [];
  const h3Path = path.join(repoRoot, TRACTION_SOURCE.household3);
  const h3Receipts = fs.existsSync(h3Path) ? parseStep7Log(fs.readFileSync(h3Path, "utf8")) : [];
  const h4Path = path.join(repoRoot, TRACTION_SOURCE.household4);
  const h4Receipts = fs.existsSync(h4Path) ? parseStep7Log(fs.readFileSync(h4Path, "utf8")) : [];
  const h5Path = path.join(repoRoot, TRACTION_SOURCE.household5);
  const h5Receipts = fs.existsSync(h5Path) ? parseStep7Log(fs.readFileSync(h5Path, "utf8")) : [];
  const h6Path = path.join(repoRoot, TRACTION_SOURCE.household6);
  const h6 = fs.existsSync(h6Path)
    ? parseHousehold6Log(fs.readFileSync(h6Path, "utf8"))
    : { mum: [] as ParsedReceipt[], dad: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h7Path = path.join(repoRoot, TRACTION_SOURCE.household7);
  const h7 = fs.existsSync(h7Path)
    ? parseHousehold7Log(fs.readFileSync(h7Path, "utf8"))
    : { nani: [] as ParsedReceipt[], carer: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h8Path = path.join(repoRoot, TRACTION_SOURCE.household8);
  const h8 = fs.existsSync(h8Path)
    ? parseHousehold8Log(fs.readFileSync(h8Path, "utf8"))
    : { builder: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h9Path = path.join(repoRoot, TRACTION_SOURCE.household9);
  const h9 = fs.existsSync(h9Path)
    ? parseHousehold9Log(fs.readFileSync(h9Path, "utf8"))
    : { papa: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h10Path = path.join(repoRoot, TRACTION_SOURCE.household10);
  const h10 = fs.existsSync(h10Path)
    ? parseHousehold10Log(fs.readFileSync(h10Path, "utf8"))
    : { lea: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h11Path = path.join(repoRoot, TRACTION_SOURCE.household11);
  const h11 = fs.existsSync(h11Path)
    ? parseHousehold11Log(fs.readFileSync(h11Path, "utf8"))
    : { sam: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h12Path = path.join(repoRoot, TRACTION_SOURCE.household12);
  const h12 = fs.existsSync(h12Path)
    ? parseHousehold12Log(fs.readFileSync(h12Path, "utf8"))
    : { anya: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h13Path = path.join(repoRoot, TRACTION_SOURCE.household13);
  const h13 = fs.existsSync(h13Path)
    ? parseHousehold13Log(fs.readFileSync(h13Path, "utf8"))
    : { kiran: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h14Path = path.join(repoRoot, TRACTION_SOURCE.household14);
  const h14 = fs.existsSync(h14Path)
    ? parseHousehold14Log(fs.readFileSync(h14Path, "utf8"))
    : { yuki: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h15Path = path.join(repoRoot, TRACTION_SOURCE.household15);
  const h15 = fs.existsSync(h15Path)
    ? parseHousehold15Log(fs.readFileSync(h15Path, "utf8"))
    : { wei: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h16Path = path.join(repoRoot, TRACTION_SOURCE.household16);
  const h16 = fs.existsSync(h16Path)
    ? parseHousehold16Log(fs.readFileSync(h16Path, "utf8"))
    : { marco: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h17Path = path.join(repoRoot, TRACTION_SOURCE.household17);
  const h17 = fs.existsSync(h17Path)
    ? parseHousehold17Log(fs.readFileSync(h17Path, "utf8"))
    : { aisha: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };
  const h18Path = path.join(repoRoot, TRACTION_SOURCE.household18);
  const h18 = fs.existsSync(h18Path)
    ? parseHousehold18Log(fs.readFileSync(h18Path, "utf8"))
    : { tama: [] as ParsedReceipt[], owner: [] as ParsedReceipt[] };

  const agentReceipts = receipts.filter((r) => r.caller === "agent");
  const ownerReceipts = receipts.filter((r) => r.caller === "owner");
  const ownerAll = [...ownerReceipts, ...h6.owner, ...h7.owner, ...h8.owner, ...h9.owner, ...h10.owner, ...h11.owner, ...h12.owner, ...h13.owner, ...h14.owner, ...h15.owner, ...h16.owner, ...h17.owner, ...h18.owner];
  const agentVerdicts = countVerdicts(agentReceipts);
  const ownerVerdicts = countVerdicts(ownerAll);
  const h2Verdicts = countVerdicts(h2Receipts);
  const h3Verdicts = countVerdicts(h3Receipts);
  const h4Verdicts = countVerdicts(h4Receipts);
  const h5Verdicts = countVerdicts(h5Receipts);
  const h6MumVerdicts = countVerdicts(h6.mum);
  const h6DadVerdicts = countVerdicts(h6.dad);
  const h7NaniVerdicts = countVerdicts(h7.nani);
  const h7CarerVerdicts = countVerdicts(h7.carer);
  const h8BuilderVerdicts = countVerdicts(h8.builder);
  const h9PapaVerdicts = countVerdicts(h9.papa);
  const h10LeaVerdicts = countVerdicts(h10.lea);
  const h11SamVerdicts = countVerdicts(h11.sam);
  const h12AnyaVerdicts = countVerdicts(h12.anya);
  const h13KiranVerdicts = countVerdicts(h13.kiran);
  const h14YukiVerdicts = countVerdicts(h14.yuki);
  const h15WeiVerdicts = countVerdicts(h15.wei);
  const h16MarcoVerdicts = countVerdicts(h16.marco);
  const h17AishaVerdicts = countVerdicts(h17.aisha);
  const h18TamaVerdicts = countVerdicts(h18.tama);
  const allVerdicts = countVerdicts([
    ...receipts,
    ...h2Receipts,
    ...h3Receipts,
    ...h4Receipts,
    ...h5Receipts,
    ...h6.mum,
    ...h6.dad,
    ...h6.owner,
    ...h7.nani,
    ...h7.carer,
    ...h7.owner,
    ...h8.builder,
    ...h8.owner,
    ...h9.papa,
    ...h9.owner,
    ...h10.lea,
    ...h10.owner,
    ...h11.sam,
    ...h11.owner,
    ...h12.anya,
    ...h12.owner,
    ...h13.kiran,
    ...h13.owner,
    ...h14.yuki,
    ...h14.owner,
    ...h15.wei,
    ...h15.owner,
    ...h16.marco,
    ...h16.owner,
    ...h17.aisha,
    ...h17.owner,
    ...h18.tama,
    ...h18.owner,
  ]);
  const delegatedChecks =
    agentReceipts.length +
    h2Receipts.length +
    h3Receipts.length +
    h4Receipts.length +
    h5Receipts.length +
    h6.mum.length +
    h6.dad.length +
    h7.nani.length +
    h7.carer.length +
    h8.builder.length +
    h9.papa.length +
    h10.lea.length +
    h11.sam.length +
    h12.anya.length +
    h13.kiran.length +
    h14.yuki.length +
    h15.wei.length +
    h16.marco.length +
    h17.aisha.length +
    h18.tama.length;
  const h2Active = h2Receipts.length > 0 ? 1 : 0;
  const h3Active = h3Receipts.length > 0 ? 1 : 0;
  const h4Active = h4Receipts.length > 0 ? 1 : 0;
  const h5Active = h5Receipts.length > 0 ? 1 : 0;
  const h6MumActive = h6.mum.length > 0 ? 1 : 0;
  const h6DadActive = h6.dad.length > 0 ? 1 : 0;
  const h6AgentsActive = h6MumActive + h6DadActive;
  const h7NaniActive = h7.nani.length > 0 ? 1 : 0;
  const h7CarerActive = h7.carer.length > 0 ? 1 : 0;
  const h7AgentsActive = h7NaniActive + h7CarerActive;
  const h8Active = h8.builder.length > 0 ? 1 : 0;
  const h9Active = h9.papa.length > 0 ? 1 : 0;
  const h10Active = h10.lea.length > 0 ? 1 : 0;
  const h11Active = h11.sam.length > 0 ? 1 : 0;
  const h12Active = h12.anya.length > 0 ? 1 : 0;
  const h13Active = h13.kiran.length > 0 ? 1 : 0;
  const h14Active = h14.yuki.length > 0 ? 1 : 0;
  const h15Active = h15.wei.length > 0 ? 1 : 0;
  const h16Active = h16.marco.length > 0 ? 1 : 0;
  const h17Active = h17.aisha.length > 0 ? 1 : 0;
  const h18Active = h18.tama.length > 0 ? 1 : 0;

  const journal: OnboardingJournal =
    readJournal(path.join(repoRoot, TRACTION_SOURCE.journal)) ??
    { org: RECORDED_IDENTITIES.org.did, updated: "", users: [] };
  const summary = summariseJournal(journal);

  const rows: TractionRow[] = [
    {
      did: RECORDED_IDENTITIES.tenant.did,
      short: shortDid(RECORDED_IDENTITIES.tenant.did),
      kind: "owner",
      label: RECORDED_IDENTITIES.tenant.label,
      role: RECORDED_IDENTITIES.tenant.role,
      checks: ownerAll.length,
      allow: ownerVerdicts.allow,
      hold: ownerVerdicts.hold,
      block: ownerVerdicts.block,
      credits: RECORDED_CREDITS.owner_self_calls,
      credits_note: `owner self-calls in the recorded 2026-12-18 run (set-policy ×3, approvals ×4, status ×4, forget ×2); tenant balance 9,992,699.49 → 9,989,747.48`,
      status: "live",
      note: `receipts seq ${ownerReceipts.map((r) => r.seq).join(", ")} (household 1)${h6.owner.length ? ` + seq ${h6.owner.map((r) => r.seq).join(", ")} (household 6 shared-vault approval)` : ""}${h7.owner.length ? ` + seq ${h7.owner.map((r) => r.seq).join(", ")} (household 7 care-pot approvals)` : ""}${h8.owner.length ? ` + seq ${h8.owner.map((r) => r.seq).join(", ")} (household 8 renovation-pot approvals incl. one refused after hold TTL)` : ""}${h9.owner.length ? ` + seq ${h9.owner.map((r) => r.seq).join(", ")} (household 9 pension-pot approvals incl. one refused after hold TTL)` : ""}${h10.owner.length ? ` + seq ${h10.owner.map((r) => r.seq).join(", ")} (household 10 travel-pot approvals incl. one refused after hold TTL)` : ""}${h11.owner.length ? ` + seq ${h11.owner.map((r) => r.seq).join(", ")} (household 11 campus-pot approvals incl. one refused after hold TTL)` : ""}${h12.owner.length ? ` + seq ${h12.owner.map((r) => r.seq).join(", ")} (household 12 share-house-pot approvals incl. one refused after hold TTL and the first owner pre-approve of an unknown payment: HOLD created, not executed)` : ""}${h13.owner.length ? ` + seq ${h13.owner.map((r) => r.seq).join(", ")} (household 13 workshop-pot approvals incl. one blocked by a tightened hold limit and one blocked by the full daily cap, plus the owner's own auto-band ALLOW and above-ceiling BLOCK)` : ""}${h14.owner.length ? ` + seq ${h14.owner.map((r) => r.seq).join(", ")} (household 14 Tokyo-allowance approvals incl. the 60 s expired-hold renewal, a hold_mismatch, the guardian's own o-1 auto-band ALLOW as the 8th same-day charge, and the owner's above-ceiling o-2 BLOCK)` : ""}${h15.owner.length ? ` + seq ${h15.owner.map((r) => r.seq).join(", ")} (household 15 approval-only approvals — every ALLOW in the run is an owner approval — incl. the S$200 hold-line approval, the minted hold-1 approval, the owner's own o-1 payment that is HELD because the auto band is empty and settled by a second owner call, and the S$38.99 approval that spends the pot to exactly S$300.00)` : ""}${h16.owner.length ? ` + seq ${h16.owner.map((r) => r.seq).join(", ")} (household 16: the guardian's own o-1 payment refused by the exhausted CHF 100.00 pot)` : ""}${h17.owner.length ? ` + seq ${h17.owner.map((r) => r.seq).join(", ")} (household 17: the owner's a-3 approval that spends the tightest AED 500.00 pot to exactly zero, and the guardian's own o-1 payment refused by the exhausted pot)` : ""}${h18.owner.length ? ` + seq ${h18.owner.map((r) => r.seq).join(", ")} (household 18: the guardian's own o-1 and o-2 payments refused by the spent NZ$20.00 one-payment pot)` : ""} — owner approvals (${ownerVerdicts.allow} ALLOW${ownerVerdicts.hold ? `, ${ownerVerdicts.hold} HOLD` : ""}${ownerVerdicts.block ? `, ${ownerVerdicts.block} BLOCK` : ""})`,
    },
    {
      did: RECORDED_IDENTITIES.agent.did,
      short: shortDid(RECORDED_IDENTITIES.agent.did),
      kind: "agent",
      label: RECORDED_IDENTITIES.agent.label,
      role: RECORDED_IDENTITIES.agent.role,
      checks: agentReceipts.length,
      allow: agentVerdicts.allow,
      hold: agentVerdicts.hold,
      block: agentVerdicts.block,
      credits: agentReceipts.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${agentReceipts.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits (rate measured exact 2026-12-17: 3,300 → 0 over 11 calls); agent funded 7,000 for the run`,
      status: "live",
      note: `receipts seq ${agentReceipts.map((r) => r.seq).join(", ")} — ALLOW / HOLD / BLOCK incl. approval_requires_owner, duplicate_payment, daily_limit_reached, monthly_limit_exceeded`,
    },
    {
      did: RECORDED_IDENTITIES.agent2.did,
      short: shortDid(RECORDED_IDENTITIES.agent2.did),
      kind: "agent2",
      label: RECORDED_IDENTITIES.agent2.label,
      role: RECORDED_IDENTITIES.agent2.role,
      checks: h2Receipts.length,
      allow: h2Verdicts.allow,
      hold: h2Verdicts.hold,
      block: h2Verdicts.block,
      credits: h2Receipts.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h2Receipts.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 2 agent created + funded 3,000 (+2,000 top-up)`,
      status: h2Active ? "live" : "queued",
      note: h2Active
        ? `receipts seq ${h2Receipts.map((r) => r.seq).join(", ")} — ALLOW / HOLD / BLOCK incl. merchant_blocked, amount_above_hold_limit, approval_requires_owner`
        : "not run yet (step10_household2.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent3.did,
      short: shortDid(RECORDED_IDENTITIES.agent3.did),
      kind: "agent3",
      label: RECORDED_IDENTITIES.agent3.label,
      role: RECORDED_IDENTITIES.agent3.role,
      checks: h3Receipts.length,
      allow: h3Verdicts.allow,
      hold: h3Verdicts.hold,
      block: h3Verdicts.block,
      credits: h3Receipts.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h3Receipts.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 3 agent created + funded 3,500 (seq 35654)`,
      status: h3Active ? "live" : "queued",
      note: h3Active
        ? `receipts seq ${h3Receipts.map((r) => r.seq).join(", ")} — ALLOW / HOLD / BLOCK incl. merchant_blocked, amount_above_hold_limit, category_not_allowed, daily_limit_reached`
        : "not run yet (step12_household3.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent4.did,
      short: shortDid(RECORDED_IDENTITIES.agent4.did),
      kind: "agent4",
      label: RECORDED_IDENTITIES.agent4.label,
      role: RECORDED_IDENTITIES.agent4.role,
      checks: h4Receipts.length,
      allow: h4Verdicts.allow,
      hold: h4Verdicts.hold,
      block: h4Verdicts.block,
      credits: h4Receipts.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h4Receipts.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 4 agent created + funded 3,500 (seq 36063)`,
      status: h4Active ? "live" : "queued",
      note: h4Active
        ? `receipts seq ${h4Receipts.map((r) => r.seq).join(", ")} — ALLOW / HOLD / BLOCK incl. hold_mismatch, merchant_not_allowed, currency_mismatch, merchant_blocked, hold_expired (60 s TTL), daily_limit_reached`
        : "not run yet (step13_household4.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent5.did,
      short: shortDid(RECORDED_IDENTITIES.agent5.did),
      kind: "agent5",
      label: RECORDED_IDENTITIES.agent5.label,
      role: RECORDED_IDENTITIES.agent5.role,
      checks: h5Receipts.length,
      allow: h5Verdicts.allow,
      hold: h5Verdicts.hold,
      block: h5Verdicts.block,
      credits: h5Receipts.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h5Receipts.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 5 agent created + funded 3,500 (seq 36544)`,
      status: h5Active ? "live" : "queued",
      note: h5Active
        ? `receipts seq ${h5Receipts.map((r) => r.seq).join(", ")} — ALLOW / HOLD / BLOCK incl. merchant_blocked (gift-cards, tech-support), merchant_not_allowed, category_not_allowed, amount_above_hold_limit, approval_requires_owner, daily_limit_reached`
        : "not run yet (step14_household5.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent6.did,
      short: shortDid(RECORDED_IDENTITIES.agent6.did),
      kind: "agent6",
      label: RECORDED_IDENTITIES.agent6.label,
      role: RECORDED_IDENTITIES.agent6.role,
      checks: h6.mum.length,
      allow: h6MumVerdicts.allow,
      hold: h6MumVerdicts.hold,
      block: h6MumVerdicts.block,
      credits: h6.mum.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h6.mum.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 6 agent created + funded 3,000 (seq 36992); shares one policy + one ledger with Dad`,
      status: h6MumActive ? "live" : "queued",
      note: h6MumActive
        ? `receipts seq ${h6.mum.map((r) => r.seq).join(", ")} — shared family vault with Dad: ALLOW / HOLD / BLOCK incl. duplicate_payment, amount_above_hold_limit, monthly_limit_exceeded (shared £120 budget)`
        : "not run yet (step15_household6.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent7.did,
      short: shortDid(RECORDED_IDENTITIES.agent7.did),
      kind: "agent7",
      label: RECORDED_IDENTITIES.agent7.label,
      role: RECORDED_IDENTITIES.agent7.role,
      checks: h6.dad.length,
      allow: h6DadVerdicts.allow,
      hold: h6DadVerdicts.hold,
      block: h6DadVerdicts.block,
      credits: h6.dad.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h6.dad.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 6 agent created + funded 3,000 (seq 36993); shares one policy + one ledger with Mum`,
      status: h6DadActive ? "live" : "queued",
      note: h6DadActive
        ? `receipts seq ${h6.dad.map((r) => r.seq).join(", ")} — shared family vault with Mum: approval_requires_owner (a sibling agent cannot approve), merchant_blocked (bet365), daily_limit_reached (cap filled by both agents)`
        : "not run yet (step15_household6.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent8.did,
      short: shortDid(RECORDED_IDENTITIES.agent8.did),
      kind: "agent8",
      label: RECORDED_IDENTITIES.agent8.label,
      role: RECORDED_IDENTITIES.agent8.role,
      checks: h7.nani.length,
      allow: h7NaniVerdicts.allow,
      hold: h7NaniVerdicts.hold,
      block: h7NaniVerdicts.block,
      credits: h7.nani.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h7.nani.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 7 agent created + funded 3,000 (seq 37965); shares one care policy + one ledger with Carer`,
      status: h7NaniActive ? "live" : "queued",
      note: h7NaniActive
        ? `receipts seq ${h7.nani.map((r) => r.seq).join(", ")} — care pot with Carer: first live proof of a MINTED hold id (hold-1, approved by owner after an agent self-approve was refused), hold_expired renewal + owner approve after the 60 s TTL, duplicate_payment, merchant_not_allowed, amount_above_hold_limit, monthly_limit_exceeded (shared £90 pot)`
        : "not run yet (step16_household7.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent9.did,
      short: shortDid(RECORDED_IDENTITIES.agent9.did),
      kind: "agent9",
      label: RECORDED_IDENTITIES.agent9.label,
      role: RECORDED_IDENTITIES.agent9.role,
      checks: h7.carer.length,
      allow: h7CarerVerdicts.allow,
      hold: h7CarerVerdicts.hold,
      block: h7CarerVerdicts.block,
      credits: h7.carer.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h7.carer.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 7 agent created + funded 3,000 (seq 37966); shares one care policy + one ledger with Nani`,
      status: h7CarerActive ? "live" : "queued",
      note: h7CarerActive
        ? `receipts seq ${h7.carer.map((r) => r.seq).join(", ")} — care pot with Nani: opened the first minted hold (no payment_id → hold-1), hold_mismatch (trying to bump the pending n-4 hold), merchant_blocked (gift-cards), category_not_allowed (cosmetics), daily_limit_reached (cap filled by both agents)`
        : "not run yet (step16_household7.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent10.did,
      short: shortDid(RECORDED_IDENTITIES.agent10.did),
      kind: "agent10",
      label: RECORDED_IDENTITIES.agent10.label,
      role: RECORDED_IDENTITIES.agent10.role,
      checks: h8.builder.length,
      allow: h8BuilderVerdicts.allow,
      hold: h8BuilderVerdicts.hold,
      block: h8BuilderVerdicts.block,
      credits: h8.builder.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h8.builder.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 8 agent created + funded 3,000 (+4,000 top-up after a 403 at the 12th call of the first attempt)`,
      status: h8Active ? "live" : "queued",
      note: h8Active
        ? `receipts seq ${h8.builder.map((r) => r.seq).join(", ")} — renovation pot: allowlist/category/hold-limit blocks, first live proof that an EXPIRED hold cannot be approved even by the owner (renewed instead), delegated self-approve refused, minted hold-1 on a no-payment_id invoice, duplicate_payment, daily_limit_reached, monthly_limit_exceeded; onboarded by retiring the tenant voicepay self-grant row at the 10-delegatee cap`
        : "not run yet (step17_household8.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent11.did,
      short: shortDid(RECORDED_IDENTITIES.agent11.did),
      kind: "agent11",
      label: RECORDED_IDENTITIES.agent11.label,
      role: RECORDED_IDENTITIES.agent11.role,
      checks: h9.papa.length,
      allow: h9PapaVerdicts.allow,
      hold: h9PapaVerdicts.hold,
      block: h9PapaVerdicts.block,
      credits: h9.papa.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h9.papa.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 9 agent created + funded 4,500 (first INR household; onboarded by retiring household 2's Amma grant at the 10-delegatee cap)`,
      status: h9Active ? "live" : "queued",
      note: h9Active
        ? `receipts seq ${h9.papa.map((r) => r.seq).join(", ")} — INR pension pot: first live currency_mismatch (GBP request against an INR policy), allowlist/category/hold-limit blocks, delegated self-approve refused, EXPIRED hold cannot be approved even by the owner, minted hold-1, duplicate_payment, daily_limit_reached, monthly_limit_exceeded`
        : "not run yet (step18_household9.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent12.did,
      short: shortDid(RECORDED_IDENTITIES.agent12.did),
      kind: "agent12",
      label: RECORDED_IDENTITIES.agent12.label,
      role: RECORDED_IDENTITIES.agent12.role,
      checks: h10.lea.length,
      allow: h10LeaVerdicts.allow,
      hold: h10LeaVerdicts.hold,
      block: h10LeaVerdicts.block,
      credits: h10.lea.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h10.lea.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 10 agent created + funded 5,500 (first EUR household; onboarded by retiring household 3's Rohan grant at the 10-delegatee cap)`,
      status: h10Active ? "live" : "queued",
      note: h10Active
        ? `receipts seq ${h10.lea.map((r) => r.seq).join(", ")} — EUR travel pot: first live currency_mismatch (GBP request against a EUR policy), FIRST live mid-run set-policy tightening (auto ≤ €30 → ≤ €10 with no reset: the €18 cafe charge that auto-approved at seq 1 opens a HOLD at seq 15, ledger + chain preserved), allowlist/category/hold-limit blocks, delegated self-approve refused, EXPIRED hold cannot be approved even by the owner, minted hold-1, duplicate_payment, daily_limit_reached, monthly_limit_exceeded`
        : "not run yet (step19_household10.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent13.did,
      short: shortDid(RECORDED_IDENTITIES.agent13.did),
      kind: "agent13",
      label: RECORDED_IDENTITIES.agent13.label,
      role: RECORDED_IDENTITIES.agent13.role,
      checks: h11.sam.length,
      allow: h11SamVerdicts.allow,
      hold: h11SamVerdicts.hold,
      block: h11SamVerdicts.block,
      credits: h11.sam.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h11.sam.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 11 agent created + funded 5,500 (first USD household; onboarded by retiring household 4's Priya grant at the 10-delegatee cap)`,
      status: h11Active ? "live" : "queued",
      note: h11Active
        ? `receipts seq ${h11.sam.map((r) => r.seq).join(", ")} — USD campus pot: first live currency_mismatch (GBP request against a USD policy), FIRST live mid-run set-policy LOOSENING (auto ≤ $10 → ≤ $40 with no reset, right after a tightening $25 → $10: the same $18 canteen charge that HOLDs in the tight band auto-approves in the loose band, ledger + chain preserved), allowlist/category/hold-limit blocks, delegated self-approve refused, EXPIRED hold cannot be approved even by the owner, minted hold-1, duplicate_payment, daily_limit_reached, monthly_limit_exceeded`
        : "not run yet (step20_household11.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent14.did,
      short: shortDid(RECORDED_IDENTITIES.agent14.did),
      kind: "agent14",
      label: RECORDED_IDENTITIES.agent14.label,
      role: RECORDED_IDENTITIES.agent14.role,
      checks: h12.anya.length,
      allow: h12AnyaVerdicts.allow,
      hold: h12AnyaVerdicts.hold,
      block: h12AnyaVerdicts.block,
      credits: h12.anya.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h12.anya.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 12 agent created + funded 5,000 (first AUD household + first policy with NO merchant allowlist; onboarded by retiring household 5's Grandad grant at the 10-delegatee cap)`,
      status: h12Active ? "live" : "queued",
      note: h12Active
        ? `receipts seq ${h12.anya.map((r) => r.seq).join(", ")} — AUD share-house pot: first AUD policy and FIRST policy with NO merchant allowlist (open payee list: never-listed opal-card accepted, casino still blocked), FIRST live boundary proofs at every amount line (== auto A$20 ALLOW, auto+1 HOLD, == hold line A$200 HOLD, hold+1 BLOCK, spent + amount == A$500 monthly cap exactly ALLOW, +1 cent BLOCK monthly_limit_exceeded), first live proof that an owner pre-approve with NO pending hold creates a HOLD instead of executing, delegated self-approve refused, EXPIRED hold cannot be approved even by the owner, minted hold-1, hold_mismatch, currency_mismatch (GBP vs AUD), duplicate_payment, merchant_blocked, category_not_allowed`
        : "not run yet (step21_household12.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent15.did,
      short: shortDid(RECORDED_IDENTITIES.agent15.did),
      kind: "agent15",
      label: RECORDED_IDENTITIES.agent15.label,
      role: RECORDED_IDENTITIES.agent15.role,
      checks: h13.kiran.length,
      allow: h13KiranVerdicts.allow,
      hold: h13KiranVerdicts.hold,
      block: h13KiranVerdicts.block,
      credits: h13.kiran.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h13.kiran.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 13 agent created + funded 5,000 (first CAD household, first live default 86,400 s hold TTL; onboarded by retiring all grant rows of household 6's Mum agent at the 10-unique-delegatee cap)`,
      status: h13Active ? "live" : "queued",
      note: h13Active
        ? `receipts seq ${h13.kiran.map((r) => r.seq).join(", ")} — CAD workshop pot: first CAD policy and FIRST live exercise of the contract's DEFAULT hold TTL (policy omits hold_ttl_secs: hold.expires_at − receipt.at = 86,400 s), FIRST live mid-run set-policy HOLD-LIMIT tightening that invalidates an already-pending hold (owner approval refused amount_above_hold_limit; after restoring the limit the SAME holding payment is approved), FIRST live explicit daily-cap boundary pair (5th charge ALLOW, next check BLOCK daily_limit_reached), FIRST live proof the daily cap also refuses an owner approval of a pending hold (hold not consumed), FIRST live proof the guardian's own payment obeys the same policy (owner auto-band ALLOW, owner above ceiling BLOCK), boundary pairs at the auto line (== C$30 ALLOW, +1 cent HOLD) and hold line (== C$150 HOLD, +1 cent BLOCK), delegated self-approve refused, hold_mismatch, currency_mismatch (GBP vs CAD), duplicate_payment, merchant_blocked, merchant_not_allowed, category_not_allowed`
        : "not run yet (step22_household13.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent16.did,
      short: shortDid(RECORDED_IDENTITIES.agent16.did),
      kind: "agent16",
      label: RECORDED_IDENTITIES.agent16.label,
      role: RECORDED_IDENTITIES.agent16.role,
      checks: h14.yuki.length,
      allow: h14YukiVerdicts.allow,
      hold: h14YukiVerdicts.hold,
      block: h14YukiVerdicts.block,
      credits: h14.yuki.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h14.yuki.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 14 agent created + funded 7,000 (first JPY household, first live policy with NO daily_limit, first live invalid-policy rejections at set-policy, first 60 s MIN hold TTL boundary; onboarded by retiring all grant rows of household 7's co-agent Carer at the 10-unique-delegatee cap)`,
      status: h14Active ? "live" : "queued",
      note: h14Active
        ? `receipts seq ${h14.yuki.map((r) => r.seq).join(", ")} — JPY Tokyo allowance: first JPY policy (whole yen, seventh currency) and FIRST live policy with NO daily_limit key (a HOLD does not consume a daily slot; eight same-day charges ALLOW — 6th/7th passed where every earlier policy would have blocked), FIRST live rejection of six invalid policies at set-policy (field-naming contract errors; agent check then BLOCK no_policy — nothing stored), FIRST live 60 s MIN hold TTL boundary (hold.expires_at − receipt.at = 60 s; hold_expired renewal also 60 s), exact ¥30,000 monthly-cap boundary pair (spent == ¥30,000 ALLOW, +1 yen BLOCK monthly_limit_exceeded), auto line (== ¥1,000 ALLOW, +1 yen HOLD) and hold line (== ¥10,000 HOLD, +1 yen BLOCK), minted hold-1, delegated self-approve refused, hold_mismatch, currency_mismatch (GBP vs JPY), duplicate_payment, merchant_blocked, merchant_not_allowed, category_not_allowed, amount_above_hold_limit`
        : "not run yet (step23_household14.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent17.did,
      short: shortDid(RECORDED_IDENTITIES.agent17.did),
      kind: "agent17",
      label: RECORDED_IDENTITIES.agent17.label,
      role: RECORDED_IDENTITIES.agent17.role,
      checks: h15.wei.length,
      allow: h15WeiVerdicts.allow,
      hold: h15WeiVerdicts.hold,
      block: h15WeiVerdicts.block,
      credits: h15.wei.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h15.wei.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 15 agent created + funded 6,000 (seq 49514) + 6,000 top-up (seq 49603) for the clean re-run after a script-side mid-run assertion fix (first SGD household and FIRST live APPROVAL-ONLY policy: auto_approve_cents 0 — the auto band is empty; onboarded by retiring all grant rows of household 8's Builder agent at the 10-unique-delegatee cap)`,
      status: h15Active ? "live" : "queued",
      note: h15Active
        ? `receipts seq ${h15.wei.map((r) => r.seq).join(", ")} — SGD approval-only Singapore allowance: first SGD policy (eighth currency) and FIRST live policy with auto_approve_cents 0 (empty auto band: even S$0.01 HOLDs; 0 agent ALLOW receipts — every ALLOW is an owner approval), first live proof the guardian's own payment is held (owner o-1 HOLD → second owner call ALLOW), exact S$300.00 monthly-cap boundary pair (== S$38.99 remaining HOLD → owner-approved → spent S$300.00; +S$0.01 BLOCK monthly_limit_exceeded), S$200 hold line (== S$200 HOLD, +S$0.01 BLOCK), minted hold-1, delegated self-approve refused, hold_mismatch, currency_mismatch (GBP vs SGD), duplicate_payment, merchant_blocked, merchant_not_allowed, category_not_allowed, amount_above_hold_limit`
        : "not run yet (step24_household15.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent18.did,
      short: shortDid(RECORDED_IDENTITIES.agent18.did),
      kind: "agent18",
      label: RECORDED_IDENTITIES.agent18.label,
      role: RECORDED_IDENTITIES.agent18.role,
      checks: h16.marco.length,
      allow: h16MarcoVerdicts.allow,
      hold: h16MarcoVerdicts.hold,
      block: h16MarcoVerdicts.block,
      credits: h16.marco.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h16.marco.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 16 agent created + funded 5,000 (seq 50316) (first CHF household and FIRST live policy with an EMPTY HOLD BAND: auto_approve_cents == hold_limit_cents == 5000; first live deny-wins-over-allow proof; first live 7-day MAX hold_ttl_secs boundary; onboarded by retiring all grant rows of household 10's Léa agent at the 10-unique-delegatee cap)`,
      status: h16Active ? "live" : "queued",
      note: h16Active
        ? `receipts seq ${h16.marco.map((r) => r.seq).join(", ")} — CHF Zurich apprenticeship pot: first CHF policy (ninth currency) and FIRST live policy with an EMPTY HOLD BAND (auto_approve_cents == hold_limit_cents == CHF 50.00: the boundary amount ALLOWs, 1 rappen over it is a straight BLOCK amount_above_hold_limit — not a HOLD; ZERO HOLD receipts; CHF 0.01 auto-approves — mirror of household 15 where S$0.01 was held), guardian_approved ignored in the auto band and unable to bypass the ceiling, FIRST live deny-wins-over-allow proof (manor on BOTH lists → merchant_blocked), first live 7-day MAX hold_ttl_secs boundary at set-policy (604,801 refused, 604,800 accepted), exact CHF 100.00 monthly-cap boundary pair (== CHF 35.00 remaining ALLOW → spent CHF 100.00; +1 rappen BLOCK monthly_limit_exceeded), merchant_blocked, category_not_allowed, currency_mismatch (GBP vs CHF), merchant_not_allowed, duplicate_payment`
        : "not run yet (step25_household16.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent19.did,
      short: shortDid(RECORDED_IDENTITIES.agent19.did),
      kind: "agent19",
      label: RECORDED_IDENTITIES.agent19.label,
      role: RECORDED_IDENTITIES.agent19.role,
      checks: h17.aisha.length,
      allow: h17AishaVerdicts.allow,
      hold: h17AishaVerdicts.hold,
      block: h17AishaVerdicts.block,
      credits: h17.aisha.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h17.aisha.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 17 agent created + funded 5,000 (seq 50875) (first AED household — 10th currency — and FIRST live policy with the TIGHTEST LEGAL POT SHAPE hold_limit_cents == monthly_limit_cents == AED 500.00; FIRST live auto-band ALLOW that clears a pending hold via a mid-run auto-line loosening; exact remaining-room boundary pair; onboarded by retiring all grant rows of household 6's second agent — Dad — at the 10-unique-delegatee cap)`,
      status: h17Active ? "live" : "queued",
      note: h17Active
        ? `receipts seq ${h17.aisha.map((r) => r.seq).join(", ")} — AED Dubai study pot: first AED policy (tenth currency: GBP/INR/EUR/USD/AUD/CAD/JPY/SGD/CHF/AED) and FIRST live policy with hold_limit_cents == monthly_limit_cents (AED 500.00 — the tightest legal pot: one hold-band payment can consume the whole pot; monthly 49999 = hold − 1 refused at set-policy), FIRST live auto-band ALLOW that clears a pending hold (owner loosens auto 10,000 → 15,000 with no forget: the same a-2 payment then ALLOWs auto_approve, replay BLOCK duplicate_payment), exact remaining-room boundary pair (hold-band 30,000 one fils over the remaining 29,999 → BLOCK monthly_limit_exceeded, not a HOLD; the exact 29,999 HOLDs then owner-approval fills the pot → spent == AED 500.00 == hold == monthly), pot empty → BLOCK monthly_limit_exceeded on AED 0.01, ceiling checked first on 99,999 (amount_above_hold_limit), 300 s hold TTL (hold expires_at − receipt.at == 300), GBP currency_mismatch, merchant_not_allowed, merchant_blocked, category_not_allowed, duplicate_payment, guardian's own o-1 payment refused by the exhausted pot`
        : "not run yet (step26_household17.ts)",
    },
    {
      did: RECORDED_IDENTITIES.agent20.did,
      short: shortDid(RECORDED_IDENTITIES.agent20.did),
      kind: "agent20",
      label: RECORDED_IDENTITIES.agent20.label,
      role: RECORDED_IDENTITIES.agent20.role,
      checks: h18.tama.length,
      allow: h18TamaVerdicts.allow,
      hold: h18TamaVerdicts.hold,
      block: h18TamaVerdicts.block,
      credits: h18.tama.length * RECORDED_CREDITS.per_delegated_check,
      credits_note: `${h18.tama.length} delegated check-payment calls × ${RECORDED_CREDITS.per_delegated_check} credits; household 18 agent created + funded 5,000 (seq 51310) (first NZD household — 11th currency — and FIRST live ONE-PAYMENT POT: auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ$20.00; first live daily_limit 1; first live mid-month monthly-limit raise 2,000 → 4,000 with no forget; onboarded by retiring all grant rows of household 11's agent — Sam — at the 10-unique-delegatee cap)`,
      status: h18Active ? "live" : "queued",
      note: h18Active
        ? `receipts seq ${h18.tama.map((r) => r.seq).join(", ")} — NZD Auckland flat pot: first NZD policy (eleventh currency: GBP/INR/EUR/USD/AUD/CAD/JPY/SGD/CHF/AED/NZD) and FIRST live ONE-PAYMENT POT (auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ$20.00 — a single auto-band ALLOW consumes the whole monthly pot; empty hold band; ZERO HOLD receipts), FIRST live policy with daily_limit 1 (the minimum) and FIRST live proof that monthly_limit_exceeded is evaluated before daily_limit_reached when both caps are exhausted (replay of the spent t-1 → BLOCK duplicate_payment, i.e. duplicate checked before the caps; t-2/t-3 → BLOCK monthly_limit_exceeded; after the owner raises the monthly limit 2,000 → 4,000 with no forget — spent stays 2000, room 0 → 2000 — t-9 NZ$0.01 → BLOCK daily_limit_reached while room remains), FIRST live mid-month monthly-limit raise and FIRST live daily_limit loosening (1 → 2, no forget) after which t-10 NZ$20.00 ALLOWs auto_approve and fills the raised pot exactly (spent 4000 == monthly 4000; t-11 +1 cent and the guardian's own o-2 → BLOCK monthly_limit_exceeded), FIRST live rejection of daily_limit 1001 at set-policy (above the 1..1000 range; nothing stored), ceiling before pot on 2001 (amount_above_hold_limit), GBP currency_mismatch, merchant_not_allowed, merchant_blocked, category_not_allowed, guardian's own o-1 payment refused by the spent pot`
        : "not run yet (step27_household18.ts)",
    },
    {
      did: RECORDED_IDENTITIES.org.did,
      short: shortDid(RECORDED_IDENTITIES.org.did),
      kind: "org",
      label: RECORDED_IDENTITIES.org.label,
      role: RECORDED_IDENTITIES.org.role,
      checks: 0,
      allow: 0,
      hold: 0,
      block: 0,
      credits: 0,
      credits_note: "org balance 0 — funds user DIDs via fundAgent(fromOrg) once T3 tops the cluster org up",
      status: "queued",
      note: "administers the org + org-owned agents; no receipts of its own (not a caller)",
    },
  ];

  for (const u of journal.users) {
    rows.push({
      did: u.userDid,
      short: shortDid(u.userDid),
      kind: "user",
      label: u.label,
      role: u.funded ? "Household user DID (funded)" : "Household user DID (not onboarded)",
      checks: 0,
      allow: 0,
      hold: 0,
      block: 0,
      credits: u.funded ? u.credits : 0,
      credits_note: u.funded
        ? `funded ${u.credits} credits from the ${u.source} balance (ledger seq ${String(u.seq_no ?? "?")})`
        : `not funded — onboarding ${u.status}${u.source === "tenant" ? " (source: admin tenant balance)" : ""}`,
      status: u.funded ? "live" : "queued",
      note: `onboarding journal: ${u.status}${u.error ? ` — ${u.error}` : ""}`,
    });
  }

  return {
    product: "Pause — Kavach Family Vault",
    source: TRACTION_SOURCE,
    identities: RECORDED_IDENTITIES,
    receipts: {
      total:
        receipts.length +
        h2Receipts.length +
        h3Receipts.length +
        h4Receipts.length +
        h5Receipts.length +
        h6.mum.length +
        h6.dad.length +
        h6.owner.length +
        h7.nani.length +
        h7.carer.length +
        h7.owner.length +
        h8.builder.length +
        h8.owner.length +
        h9.papa.length +
        h9.owner.length +
        h10.lea.length +
        h10.owner.length +
        h11.sam.length +
        h11.owner.length +
        h12.anya.length +
        h12.owner.length +
        h13.kiran.length +
        h13.owner.length +
        h14.yuki.length +
        h14.owner.length +
        h15.wei.length +
        h15.owner.length +
        h16.marco.length +
        h16.owner.length +
        h17.aisha.length +
        h17.owner.length +
        h18.tama.length +
        h18.owner.length,
      agent: delegatedChecks,
      owner: ownerAll.length,
      allow: allVerdicts.allow,
      hold: allVerdicts.hold,
      block: allVerdicts.block,
    },
    credits: {
      total_consumed: RECORDED_CREDITS.total_consumed,
      agent_delegated: RECORDED_CREDITS.agent_delegated,
      owner_self_calls: RECORDED_CREDITS.owner_self_calls,
      per_delegated_check: RECORDED_CREDITS.per_delegated_check,
      owner_call_measured: RECORDED_CREDITS.owner_call_measured,
      derivation:
        `${RECORDED_CREDITS.agent_delegated} delegated (${delegatedChecks} × ${RECORDED_CREDITS.per_delegated_check}: ${agentReceipts.length} household 1 + ${h2Receipts.length} household 2 + ${h3Receipts.length} household 3 + ${h4Receipts.length} household 4 + ${h5Receipts.length} household 5 + ${h6.mum.length + h6.dad.length} household 6 (two agents, one shared vault: ${h6.mum.length} Mum + ${h6.dad.length} Dad) + ${h7.nani.length + h7.carer.length} household 7 (two agents, one care pot: ${h7.nani.length} Nani + ${h7.carer.length} Carer) + ${h8.builder.length} household 8 (one agent, renovation pot: ${h8.builder.length} Builder) + ${h9.papa.length} household 9 (one agent, INR pension pot: ${h9.papa.length} Papa) + ${h10.lea.length} household 10 (one agent, EUR travel pot: ${h10.lea.length} Léa) + ${h11.sam.length} household 11 (one agent, USD campus pot: ${h11.sam.length} Sam) + ${h12.anya.length} household 12 (one agent, AUD share-house pot: ${h12.anya.length} Anya) + ${h13.kiran.length} household 13 (one agent, CAD workshop pot: ${h13.kiran.length} Kiran) + ${h14.yuki.length} household 14 (one agent, JPY Tokyo allowance: ${h14.yuki.length} Yuki) + ${h15.wei.length} household 15 (one agent, SGD approval-only Singapore allowance: ${h15.wei.length} Wei) + ${h16.marco.length} household 16 (one agent, CHF Zurich apprenticeship pot, empty hold band: ${h16.marco.length} Marco) + ${h17.aisha.length} household 17 (one agent, AED Dubai study pot, tightest pot shape hold == monthly: ${h17.aisha.length} Aisha) + ${h18.tama.length} household 18 (one agent, NZD Auckland flat pot, first ONE-PAYMENT POT auto == hold == monthly: ${h18.tama.length} Tama)) + ` +
        `${RECORDED_CREDITS.owner_self_calls} owner self-calls observed (tenant balance path 9,992,699.49 → 9,989,747.48 in the 2026-12-18 run) ` +
        `= ${RECORDED_CREDITS.total_consumed} credits consumed in the recorded 0.1.1 live scenarios`,
    },
    unique_dids: {
      provisioned:
        3 +
        h2Active +
        h3Active +
        h4Active +
        h5Active +
        h6AgentsActive +
        h7AgentsActive +
        h8Active +
        h9Active +
        h10Active +
        h11Active +
        h12Active +
        h13Active +
        h14Active +
        h15Active +
        h16Active +
        h17Active +
        h18Active +
        journal.users.filter((u) => u.member_added || u.funded).length,
      active:
        2 + h2Active + h3Active + h4Active + h5Active + h6AgentsActive + h7AgentsActive + h8Active + h9Active + h10Active + h11Active + h12Active + h13Active + h14Active + h15Active + h16Active + h17Active + h18Active + journal.users.filter((u) => u.funded).length,
      user_onboarded: summary.funded,
      user_funded_credits: summary.funded_credits,
    },
    rows,
    journal,
    onboarding_summary: summary,
  };
}

/** Model for the `/traction` page: the deterministic artifact plus a render timestamp. */
export function buildTractionModel(repoRoot: string, opts: { now?: number } = {}): TractionModel {
  return {
    ...buildTractionArtifact(repoRoot),
    generated_at: opts.now ?? Math.floor(Date.now() / 1000),
  };
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

export function formatCredits(n: number): string {
  return Number.isInteger(n)
    ? n.toLocaleString("en-US")
    : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const STATUS_CHIP: Record<TractionRow["status"], string> = {
  live: `<span class="badge s-live">LIVE</span>`,
  queued: `<span class="badge s-queued">QUEUED</span>`,
};

export function renderTractionHtml(model: TractionModel): string {
  const r = model.receipts;

  const rowsHtml = model.rows
    .map((row) => {
      const verdicts =
        row.checks === 0
          ? `<span class="dim">—</span>`
          : `<span class="badge v-allow">A ${row.allow}</span> <span class="badge v-hold">H ${row.hold}</span> <span class="badge v-block">B ${row.block}</span>`;
      return `<tr>
        <td><code title="${escapeHtml(row.did)}">${escapeHtml(row.short)}</code><div class="dim small">${escapeHtml(row.label)}</div></td>
        <td class="small">${escapeHtml(row.role)}</td>
        <td class="num">${row.checks}</td>
        <td>${verdicts}</td>
        <td class="num">${escapeHtml(formatCredits(row.credits))}</td>
        <td class="small">${escapeHtml(row.credits_note)}</td>
        <td>${STATUS_CHIP[row.status]}</td>
        <td class="small dim">${escapeHtml(row.note)}</td>
      </tr>`;
    })
    .join("\n");

  const entries = model.journal.users;
  const queueHtml =
    entries.length === 0
      ? `<p class="empty">No user DIDs onboarded yet. A household user needs a T3N account with a verified email (or the claim page) before the org can attach them; the org balance is <strong>0 credits</strong> (only a cluster operator can top an org up) and the admin tenant balance can fund a member via <code>--source tenant</code> (<code>BLOCKERS.md</code>).</p>`
      : `<table class="table">
          <thead><tr><th>User DID</th><th>Label</th><th class="num">Credits</th><th>Status</th><th>Ledger seq</th><th>Note</th></tr></thead>
          <tbody>
          ${entries
            .map(
              (u: OnboardingEntry) => `<tr>
              <td><code title="${escapeHtml(u.userDid)}">${escapeHtml(shortDid(u.userDid))}</code></td>
              <td>${escapeHtml(u.label)}</td>
              <td class="num">${escapeHtml(formatCredits(u.credits))}</td>
              <td><span class="badge ${u.funded ? "s-live" : u.status === "failed" ? "s-fail" : "s-queued"}">${escapeHtml(u.status)}</span></td>
              <td>${u.seq_no === undefined ? `<span class="dim">—</span>` : escapeHtml(u.seq_no)}</td>
              <td class="small dim">${escapeHtml(u.error ?? `${u.source} balance${u.added_at ? ` · added ${u.added_at.slice(0, 10)}` : ""}`)}</td>
            </tr>`,
            )
            .join("\n")}
          </tbody>
        </table>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pause — traction dashboard</title>
<style>
  :root {
    --bg: #0c1016; --panel: #141a23; --panel-2: #1a2230; --line: #253041;
    --txt: #e8eef7; --dim: #8fa0b8; --accent: #56d4a0; --hold: #f2b455; --block: #f26d6d; --blue: #6aa7ff;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--txt);
    font: 15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.88em;
    background: #0a0e14; border: 1px solid var(--line); border-radius: 5px; padding: 1px 5px; }
  header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between;
    padding: 18px 28px; border-bottom: 1px solid var(--line); background: #0e131b; }
  .brand { font-size: 22px; font-weight: 700; letter-spacing: 0.2px; }
  .brand .logo { color: var(--accent); }
  .brand .sub { font-size: 13px; font-weight: 400; color: var(--dim); margin-left: 10px; }
  .header-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .navlink { color: var(--blue); text-decoration: none; font-size: 13px; border: 1px solid var(--line);
    border-radius: 999px; padding: 4px 10px; }
  .navlink:hover { border-color: var(--blue); }
  main { max-width: 1180px; margin: 0 auto; padding: 22px 20px 60px; }
  .banner { border-radius: 10px; padding: 10px 14px; font-size: 13px; margin-bottom: 18px; border: 1px solid #1f4a37;
    background: #0f1f18; color: #a7edcb; }
  .banner-warn { border-radius: 10px; padding: 10px 14px; font-size: 13px; margin-bottom: 18px; border: 1px solid #4a3c18;
    background: #1d1a10; color: #f3d99c; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 18px; }
  .stat { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
  .stat .label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; color: var(--dim); }
  .stat .value { font-size: 26px; font-weight: 700; margin-top: 4px; }
  .stat .hint { font-size: 12px; color: var(--dim); margin-top: 2px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 18px; margin-bottom: 16px; }
  .card h2 { margin: 0 0 12px; font-size: 16px; letter-spacing: 0.3px; }
  .card h2 .count { color: var(--dim); font-weight: 400; margin-left: 6px; }
  .table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .table th { text-align: left; color: var(--dim); font-weight: 600; font-size: 12px; text-transform: uppercase;
    letter-spacing: 0.4px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .table td { padding: 8px; border-bottom: 1px solid #1b2432; vertical-align: top; }
  .table tr:last-child td { border-bottom: 0; }
  .table .num { text-align: right; white-space: nowrap; }
  .dim { color: var(--dim); }
  .small { font-size: 12.5px; }
  .empty { color: var(--dim); margin: 4px 0 10px; }
  .badge { display: inline-block; font-size: 11.5px; font-weight: 700; letter-spacing: 0.4px;
    border-radius: 999px; padding: 2px 9px; text-transform: uppercase; white-space: nowrap; }
  .v-allow, .s-live { background: #123326; color: #7ee2b7; }
  .v-hold, .s-queued { background: #3a2b10; color: #f4c56d; }
  .v-block, .s-fail { background: #3b1616; color: #f59494; }
  .flow { background: #0a0e14; border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #c3d0e2; overflow-x: auto; }
  .flow .c { color: var(--dim); }
  .cmd { background: #0a0e14; border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; margin-top: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #c3d0e2; overflow-x: auto; }
  .limits { margin: 0; padding-left: 20px; }
  .limits li { margin-bottom: 7px; color: #cfdaea; font-size: 13.5px; }
  dl.kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0; }
  dl.kv dt { color: var(--dim); }
  dl.kv dd { margin: 0; }
  footer { max-width: 1180px; margin: 0 auto; padding: 0 20px 36px; color: var(--dim); font-size: 12px; }
</style>
</head>
<body>
<header>
  <div class="brand"><span class="logo">◈</span>Pause <span class="sub">Kavach Family Vault · traction dashboard</span></div>
  <div class="header-right">
    <a class="navlink" href="/">Guardian dashboard</a>
    <a class="navlink" href="/judge">Judge proof pack</a>
    <a class="navlink" href="/api/traction">JSON</a>
  </div>
</header>
<main>
  <div class="banner"><strong>Recorded testnet evidence.</strong> Every number on this page is recomputed at request time from <code>${escapeHtml(model.source.log)}</code>, <code>${escapeHtml(model.source.household2)}</code>, <code>${escapeHtml(model.source.household3)}</code>, <code>${escapeHtml(model.source.household4)}</code>, <code>${escapeHtml(model.source.household5)}</code>, <code>${escapeHtml(model.source.household6)}</code>, <code>${escapeHtml(model.source.household7)}</code>, <code>${escapeHtml(model.source.household8)}</code>, <code>${escapeHtml(model.source.household9)}</code>, <code>${escapeHtml(model.source.household10)}</code>, <code>${escapeHtml(model.source.household11)}</code>, <code>${escapeHtml(model.source.household12)}</code>, <code>${escapeHtml(model.source.household13)}</code>, <code>${escapeHtml(model.source.household14)}</code>, <code>${escapeHtml(model.source.household15)}</code>, <code>${escapeHtml(model.source.household16)}</code>, <code>${escapeHtml(model.source.household17)}</code>, <code>${escapeHtml(model.source.household18)}</code>, <code>${escapeHtml(model.source.journal)}</code> and <code>${escapeHtml(model.source.costs)}</code>. This page makes no live calls and counts no offline-mock receipts.</div>

  <div class="stats">
    <div class="stat">
      <div class="label">Unique DIDs with activity</div>
      <div class="value" style="color:var(--accent)">${model.unique_dids.active}</div>
      <div class="hint">${model.unique_dids.provisioned} provisioned incl. the org; ${model.unique_dids.user_onboarded} household user DID(s) funded</div>
    </div>
    <div class="stat">
      <div class="label">Payment checks</div>
      <div class="value">${r.total}</div>
      <div class="hint">${r.agent} delegated agent + ${r.owner} owner approvals</div>
    </div>
    <div class="stat">
      <div class="label">Verdicts</div>
      <div class="value" style="display:flex;gap:6px;flex-wrap:wrap">
        <span class="badge v-allow">ALLOW ${r.allow}</span>
        <span class="badge v-hold">HOLD ${r.hold}</span>
        <span class="badge v-block">BLOCK ${r.block}</span>
      </div>
      <div class="hint">every evaluated check appended a hash-chained receipt</div>
    </div>
    <div class="stat">
      <div class="label">Credits consumed</div>
      <div class="value">${escapeHtml(formatCredits(model.credits.total_consumed))}</div>
      <div class="hint">agent ${escapeHtml(formatCredits(model.credits.agent_delegated))} · owner ${escapeHtml(formatCredits(model.credits.owner_self_calls))}</div>
    </div>
  </div>

  <section class="card" id="dids">
    <h2>DID ledger <span class="count">${model.rows.length} identities · checks · credits</span></h2>
    <table class="table">
      <thead><tr><th>DID</th><th>Role</th><th class="num">Checks</th><th>Verdicts</th><th class="num">Credits</th><th>Credits derivation</th><th>Status</th><th>Evidence note</th></tr></thead>
      <tbody>
${rowsHtml}
      </tbody>
    </table>
    <p class="small dim" style="margin-top:12px">Credits are the observed spend of the recorded 0.1.1 live scenarios (<code>STEP7_CONTRACT.md</code> + <code>STEP10_HOUSEHOLD2.md</code> + <code>STEP12_HOUSEHOLD3.md</code> + <code>STEP13_HOUSEHOLD4.md</code> + <code>STEP14_HOUSEHOLD5.md</code> + <code>STEP15_HOUSEHOLD6.md</code> + <code>STEP16_HOUSEHOLD7.md</code> + <code>STEP17_HOUSEHOLD8.md</code> + <code>STEP18_HOUSEHOLD9.md</code> + <code>STEP19_HOUSEHOLD10.md</code> + <code>STEP20_HOUSEHOLD11.md</code> + <code>STEP21_HOUSEHOLD12.md</code> + <code>STEP22_HOUSEHOLD13.md</code> + <code>STEP23_HOUSEHOLD14.md</code> + <code>STEP24_HOUSEHOLD15.md</code> + <code>STEP25_HOUSEHOLD16.md</code> + <code>STEP26_HOUSEHOLD17.md</code>, 2026-12-18/23: ${r.total} receipts = 17 household 1 + 5 household 2 + 9 household 3 + 11 household 4 + 12 household 5 + 15 household 6 [8 Mum + 6 Dad + 1 owner approval] + 18 household 7 [9 Nani + 7 Carer + 2 owner approvals] + 17 household 8 [13 Builder + 4 owner approvals] + 18 household 9 [14 Papa + 4 owner approvals] + 20 household 10 [15 Léa + 5 owner approvals] + 19 household 11 [16 Sam + 3 owner approvals] + 22 household 12 [14 Anya + 8 owner approvals] + 22 household 13 [14 Kiran + 8 owner approvals] + 27 household 14 [19 Yuki + 8 owner approvals] + 23 household 15 [15 Wei + 8 owner approvals] + 15 household 16 [14 Marco + 1 owner approval] + 16 household 17 [14 Aisha + 2 owner approvals]): the delegated amount is ${r.agent} × ${escapeHtml(formatCredits(model.credits.per_delegated_check))} at the measured 300-credit rate (2026-12-17 phase: agent 3,300 → 0 over 11 calls); the owner figure is the tenant balance delta 9,992,699.49 → 9,989,747.48 across 13 self-calls (<code>set-policy</code> ×3, approvals ×4, <code>status</code> ×4, <code>forget</code> ×2).</p>
  </section>

  <section class="card" id="onboarding">
    <h2>Household onboarding — org-funded user DIDs <span class="count">${model.onboarding_summary.funded} funded · ${model.onboarding_summary.pending} pending · ${model.onboarding_summary.failed} failed</span></h2>
    ${queueHtml}
    <div class="flow" style="margin-top:14px"><span class="c"># each household member — two org-admin calls, one journal entry (app/src/onboarding.ts)</span>
admin (org) ──▶ addOrganisationMember(orgDid, userDid)
admin (org) ──▶ fundAgent(userDid, toBaseUnits(credits), { fromOrg: orgDid })   <span class="c"># or no fromOrg → admin tenant balance</span>
journal       ◀─ proof/onboarding_journal.json  <span class="c"># funded DIDs are skipped on re-run; failed DIDs resume at the failed step</span></div>
    <div class="cmd">npx tsx onboard_user.ts --did did:t3n:&lt;40-hex&gt; --label "Amma" --credits 3000          <span class="c"># dry run: prints the plan, no network</span>
npx tsx onboard_user.ts --did did:t3n:&lt;40-hex&gt; --label "Amma" --credits 3000 --live   <span class="c"># after the org (or tenant) balance is topped up</span></div>
  </section>

  <section class="card" id="credits">
    <h2>Credits consumed — how the number is built</h2>
    <dl class="kv">
      <dt>Delegated check-payment</dt><dd>${escapeHtml(formatCredits(model.credits.per_delegated_check))} credits × ${r.agent} calls = <strong>${escapeHtml(formatCredits(model.credits.agent_delegated))}</strong> <span class="dim">(rate measured exact 2026-12-17: 3,300 → 0 over 11 calls; 13 household-1 checks on agent 1 + 5 household-2 checks on agent 2 + 9 household-3 checks on agent 3, teen allowance policy + 11 household-4 checks on agent 4, student budget with a 60 s hold TTL + 12 household-5 checks on agent 5, elder scam-shield policy + 14 household-6 checks across TWO agents sharing one policy and one ledger: 8 on Kavach Guard — Mum, 6 on Kavach Guard — Dad + 16 household-7 checks across TWO agents sharing one care pot with a 60 s hold TTL: 9 on Kavach Guard — Nani, 7 on Kavach Guard — Carer — incl. the first live minted hold id hold-1 and its hold_expired renewal + 13 household-8 checks on agent 10, Kavach Guard — Builder, drawing on the homeowner's £1,000 renovation pot with a 60 s hold TTL — incl. the first live proof that an expired hold cannot be approved even by the owner + 14 household-9 checks on agent 11, Kavach Guard — Papa, the first INR household (a ₹15,000/month pension pot in paise, 60 s hold TTL) incl. a live currency_mismatch on a GBP request and a minted hold id hold-1 + 15 household-10 checks on agent 12, Kavach Guard — Léa, the first EUR household (a €1,200/month travel pot in euro cents, 60 s hold TTL) incl. a live currency_mismatch on a GBP request, the FIRST live mid-run set-policy tightening (auto ≤ €30 → ≤ €10 with no reset: the €18 cafe charge that auto-approved at seq 1 opens a HOLD at seq 15, ledger + chain preserved) and a minted hold id hold-1 + 16 household-11 checks on agent 13, Kavach Guard — Sam, the first USD household (a $600/month campus pot in US cents, 60 s hold TTL) incl. a live currency_mismatch on a GBP request, the FIRST live mid-run set-policy LOOSENING (auto ≤ $10 → ≤ $40 with no reset, right after a tightening $25 → $10: the same $18 canteen charge that HOLDs in the tight band auto-approves in the loose band, ledger + chain preserved) and a minted hold id hold-1 + 14 household-12 checks on agent 14, Kavach Guard — Anya, the first AUD household and the FIRST policy with NO merchant allowlist (an A$500/month share-house pot in Australian cents, 60 s hold TTL) incl. the FIRST live boundary proofs at every amount line (== auto A$20 ALLOW, auto+1 HOLD, == hold line A$200 HOLD, hold+1 BLOCK, spent + amount == A$500 monthly cap exactly ALLOW, +1 cent BLOCK), the FIRST live owner pre-approve with no pending hold (a HOLD is created, not executed) and a minted hold id hold-1 + 14 household-13 checks on agent 15, Kavach Guard — Kiran, the first CAD household (a C$400/month workshop pot in Canadian cents; the policy omits hold_ttl_secs so the contract applies its DEFAULT 86,400 s hold TTL) incl. the FIRST live exercise of the default hold TTL (hold.expires_at − receipt.at = 86,400 s), the FIRST live mid-run set-policy hold-limit tightening that invalidates an already-pending hold (owner approval refused amount_above_hold_limit; restored limit → the same hold approves), the FIRST live explicit daily-cap boundary pair (5th charge ALLOW, next check BLOCK daily_limit_reached), the FIRST live proof the daily cap also refuses an owner approval of a pending hold (hold not consumed), and the FIRST live proof the guardian's own payment obeys the same policy (owner auto-band ALLOW, owner above ceiling BLOCK) + 19 household-14 checks on agent 16, Kavach Guard — Yuki, the first JPY household (a ¥30,000/month Tokyo allowance in whole yen; the policy has NO daily_limit key and hold_ttl_secs 60 = the minimum) incl. the FIRST live proof that a policy without daily_limit has no daily cap (8 same-day charges ALLOW), the FIRST live rejection of six invalid policies at set-policy (field-naming contract errors, vault stays empty → BLOCK no_policy), the FIRST live 60 s MIN hold TTL boundary (expiry + renewal at exactly 60 s) and the exact ¥30,000 monthly-cap boundary (spent == ¥30,000 ALLOW, +1 yen BLOCK) + 15 household-15 checks on agent 17, Kavach Guard — Wei, the first SGD household (an S$300/month Singapore allowance, APPROVAL-ONLY: auto_approve_cents 0 so the auto band is empty and even S$0.01 is held; the agent's 15 receipts contain 0 ALLOWs — every ALLOW is an owner approval) incl. the first live proof the guardian's own payment is held (owner o-1 HOLD → second owner call ALLOW), the exact S$300.00 monthly-cap boundary (spent == S$300.00 ALLOW, +S$0.01 BLOCK), the S$200 hold-line boundary and a minted hold-1 + 14 household-16 checks on agent 18, Kavach Guard — Marco, the first CHF household (a CHF 100/month Zurich apprenticeship pot with an EMPTY HOLD BAND: auto_approve_cents == hold_limit_cents == CHF 50.00) incl. the FIRST live proof that no amount can be held (the boundary amount ALLOWs, one rappen over it is a straight BLOCK amount_above_hold_limit, ZERO HOLD receipts; CHF 0.01 auto-approves — mirror of household 15 where S$0.01 was held), the first live proof the guardian_approved flag is ignored in the auto band and cannot bypass the ceiling, the FIRST live deny-wins-over-allow proof (manor on BOTH lists → merchant_blocked), the first live 7-day MAX hold_ttl_secs boundary at set-policy (604,801 refused, 604,800 accepted), and the exact CHF 100.00 monthly-cap boundary pair + 14 household-17 checks on agent 19, Kavach Guard — Aisha, the first AED household (an AED 500/month Dubai study pot with the TIGHTEST LEGAL POT SHAPE: hold_limit_cents == monthly_limit_cents == AED 500.00) incl. the FIRST live proof that one hold-band payment can consume the whole pot (a hold-band amount one fils over the remaining room is a BLOCK monthly_limit_exceeded — not a HOLD; the exact remaining amount HOLDs and is owner-approved to the cap; monthly 49999 = hold − 1 refused at set-policy), the FIRST live auto-band ALLOW that clears a pending hold (the owner loosens the auto line 10,000 → 15,000 with no forget and the same a-2 payment ALLOWs auto_approve), a 300 s hold TTL, and the exact remaining-room boundary pair + 12 household-18 checks on agent 20, Kavach Guard — Tama, the first NZD household and the FIRST live ONE-PAYMENT POT (auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ$20.00: a single auto-band ALLOW consumes the whole monthly pot; empty hold band; ZERO HOLD receipts), the first live daily_limit 1 and the FIRST live proof that monthly_limit_exceeded is evaluated before daily_limit_reached when both caps are exhausted, the FIRST live mid-month monthly-limit raise (2,000 → 4,000, no forget) and daily-limit loosening (1 → 2), duplicate_payment checked before the caps, and the daily_limit 1001 refusal at set-policy)</span></dd>
      <dt>Owner self-call</dt><dd>${r.owner} approval receipts plus set-policy / status / forget = <strong>${escapeHtml(formatCredits(model.credits.owner_self_calls))}</strong> <span class="dim">(tenant balance 9,992,699.49 → 9,989,747.48; 13 calls; a status call measured ${escapeHtml(formatCredits(model.credits.owner_call_measured))} on 2026-12-17)</span></dd>
      <dt>Phase total</dt><dd><strong>${escapeHtml(formatCredits(model.credits.total_consumed))}</strong> credits — observed balance path 9,992,699.49 → 9,989,747.48 plus ${r.agent} × 300 delegated</dd>
      <dt>Next DIDs</dt><dd>each funded user DID gets its own credits from the admin tenant balance (or the org balance once topped up); every delegated check it makes is billed to that DID</dd>
    </dl>
    <p class="small dim" style="margin-top:12px">${escapeHtml(model.credits.derivation)}</p>
  </section>

  <section class="card" id="limits">
    <h2>Honest limits</h2>
    <ul class="limits">
      <li><strong>No household user DID is onboarded yet — the live attempt was refused.</strong> On 2026-12-18 <code>onboard_user.ts --live --source tenant</code> was run for the wallet-authenticated DID <code>did:t3n:4910afd3…d889</code>: <code>addOrganisationMember</code> refused with <code>user_did … does not exist — can't attribute a non-user</code> because a wallet-only sign-in has no verified-email user profile. A human member needs an email-OTP/OIDC T3N account first (then <code>addOrganisationMember</code> → <code>fundAgent</code>); <code>fundAgent(fromOrg)</code> is also untested live because the org balance is still 0. The attempt is recorded in <code>proof/step11_onboarding_run.log</code> + <code>proof/onboarding_journal.json</code>.</li>
      <li><strong>Counts cover the recorded live contract runs only</strong> (<code>proof/step7_contract_run.log</code> + <code>proof/step10_household2_run.log</code> + <code>proof/step12_household3_run.log</code> + <code>proof/step13_household4_run.log</code> + <code>proof/step14_household5_run.log</code> + <code>proof/step15_household6_run.log</code> + <code>proof/step16_household7_run.log</code> + <code>proof/step17_household8_run.log</code> + <code>proof/step18_household9_run.log</code> + <code>proof/step19_household10_run.log</code> + <code>proof/step20_household11_run.log</code> + <code>proof/step21_household12_run.log</code> + <code>proof/step22_household13_run.log</code> + <code>proof/step23_household14_run.log</code> + <code>proof/step24_household15_run.log</code> + <code>proof/step25_household16_run.log</code> + <code>proof/step26_household17_run.log</code> + <code>proof/step27_household18_run.log</code>). The live app smoke (<code>proof/step8_live_smoke.log</code>, 6 receipts, 2,760.86 credits) is separate evidence and not counted here; a new live run must be appended and the artifact regenerated: <code>npm run traction</code>.</li>
      <li><strong>No offline-mock receipts are counted.</strong> The 17-receipt TypeScript demo is a test double and is excluded from every number on this page.</li>
      <li><strong>The owner credit figure is the observed tenant balance delta</strong> (9,992,699.49 → 9,989,747.48) across 13 self-calls, not a per-call invoice; the delegated ${escapeHtml(formatCredits(model.credits.agent_delegated))} uses the 300-credit rate measured exactly on 2026-12-17. Household 6's owner approval is counted as a receipt, but its owner self-calls (forget / set-policy / approve / status / two grant updates: 2,184.39 credits observed in the tenant balance 9,966,717.83 → 9,958,533.45) are not added to the owner figure — the same convention as households 2–5. Household 7's two owner approvals are counted as receipts; its owner/admin calls (2 createAgent + 2 delegation updates — the 11th delegatee was refused by the 10-delegatee cap, so the org profile-read grants were retired — forget / set-policy / 2 approvals / status: 8,996.94 credits observed in the tenant balance 9,958,533.45 → 9,949,536.51, of which 6,000 is the agent funding transfer) are likewise not added. Household 8 could only be onboarded by retiring the tenant's own voicepay self-grant row to free a delegatee slot at the 10-delegatee cap; its 4 owner call receipts (incl. an approval refused after the hold TTL) are counted, while its admin/owner calls (a pre-run read-only probe 30.54, createAgent, delegation update, forget, set-policy, 4 owner checks, status: 5,045.94 credits observed across two attempts — tenant balance 9,949,505.97 → 9,937,460.02, of which 7,000 is the builder funding 3,000 + 4,000 top-up after an insufficient-credit 403 at the 12th call of the first attempt) are not. Household 9's 4 owner receipts are counted, while its owner/admin calls (2,833.56 credits observed incl. the 4,500 funding; tenant balance 9,937,460.02 → 9,930,126.47) are not. Household 10's 5 owner receipts are counted, while its owner/admin calls (3,333.90 credits observed incl. the 5,500 funding; tenant balance 9,930,126.47 → 9,921,292.57) are not — it was onboarded by retiring household 3's agent (Kavach Guard — Rohan) at the 10-delegatee cap. Household 11's 3 owner receipts are counted, while its owner/admin calls (2,633.42 credits observed incl. the 5,500 funding; tenant balance 9,921,292.57 → 9,913,159.14) are not — it was onboarded by retiring household 4's agent (Kavach Guard — Priya) at the 10-delegatee cap. Household 12's 8 owner receipts are counted, while its owner/admin calls (4,274.51 credits observed incl. the 5,000 funding; tenant balance 9,913,159.14 → 9,903,884.63) are not — it was onboarded by retiring household 5's agent (Kavach Guard — Grandad) at the 10-delegatee cap. Household 13's 8 owner receipts are counted, while its owner/admin calls (4,376.37 credits observed incl. the 5,000 funding; tenant balance 9,903,884.63 → 9,894,508.26) are not — it was onboarded by retiring household 6's agent (Kavach Guard — Mum) at the 10-unique-delegatee cap; the cap counts unique grantees, so the first attempt — deleting only agent 1's pausevault row while its voicepay row remained — was refused ("delegatees exceeds maximum of 10 entries") before any household-13 grant existed. Household 14's 8 owner receipts are counted, while its owner/admin calls (tenant balance 9,894,508.26 → 9,883,243.58 incl. the 7,000 funding and six refused set-policy attempts) are not — it was onboarded by retiring all grant rows of household 7's co-agent (Kavach Guard — Carer) at the 10-unique-delegatee cap, and its six malformed set-policy attempts were rejected at the enclave with field-naming contract errors while an agent check then returned BLOCK no_policy (nothing stored). Household 15's 8 owner receipts are counted, while its owner/admin calls are not: two attempts (the first aborted by a script-side mid-run assertion off by S$10 — expected spent 25,101, actual 26,101; the contract was right) observed tenant balance 9,881,620.14 → 9,861,011.99 incl. 6,000 funding + 6,000 top-up and the 4,500-credit aborted first-run agent spend; it was onboarded by retiring all grant rows of household 8's agent (Kavach Guard — Builder) at the 10-unique-delegatee cap. Household 16's 1 owner receipt is counted, while its owner/admin calls are not: tenant balance 9,860,981.49 → 9,854,288.80 incl. the 5,000 funding — 1,692.69 credits of owner/admin calls (createAgent, delegation update retiring Léa's rows, forget, one refused invalid set-policy, one valid set-policy, one refused invalid payment, 2 × status, 1 owner check) — and it was onboarded by retiring all grant rows of household 10's agent (Kavach Guard — Léa) at the 10-unique-delegatee cap.</li>
    </ul>
  </section>
</main>
<footer>
  Pause · Kavach Family Vault — unique DIDs × checks × credits · derived from real artifacts · contract <code>pausevault</code> 0.1.1 (id 1315) · page generated ${escapeHtml(formatTime(model.generated_at))}.
</footer>
</body>
</html>`;
}
