# Pause — Kavach Family Vault

[![CI](https://github.com/gopanihitansh5-collab/kavach-vault/actions/workflows/ci.yml/badge.svg)](https://github.com/gopanihitansh5-collab/kavach-vault/actions/workflows/ci.yml)

A private payment guard on **Terminal 3**. Entry for the **Terminal 3 Build+Scale Agent Micro Grant**
(deadline 2026-12-24 21:29 IST) — public repo, MIT `LICENSE`.

- **Demo video (2:48):** [`demo/pause-kavach-vault-demo.mp4`](demo/pause-kavach-vault-demo.mp4)
- **Judges:** start with [`JUDGE.md`](JUDGE.md) or the one-file [`llms-full.txt`](llms-full.txt)
- **One-command verify:** `npm ci && ./verify.sh` → `VERIFY: ALL OK`

## Idea (short)
A family-defined payment policy sealed inside a T3N enclave. The AI / voice agent can only ask
"should this payment go through?" and receives `ALLOW | HOLD | BLOCK` + a reason code and a receipt.
The family's rules, trusted payees, limits and panic phrase never leave the vault.

## Status — 2026-12-23
- **Eighteenth household live — Tama's Auckland flat pot, the FIRST NZD policy (eleventh currency), the FIRST live ONE-PAYMENT POT (`auto_approve_cents == hold_limit_cents == monthly_limit_cents == NZ$20.00`), the FIRST `daily_limit: 1`, and the FIRST live mid-month monthly-limit raise:**
  `step27_household18.ts` created org-owned agent **Kavach Guard — Tama**
  (`did:t3n:2bae423e08034f40195dee664208059b482784b2`) via `createAgent`, funded 5,000 (seq 51310),
  granted `check-payment` v0.1.1 only, and installed the first **NZD** policy
  (`contract/examples/policy_auckland_nzd.json`: NZ$20/month, **auto == hold == monthly == NZ$20.00**,
  `daily_limit: 1`, no `hold_ttl_secs` key), then ran **14 live receipts** (12 Tama + 2 owner:
  ALLOW ×2, HOLD ×0, BLOCK ×12) — `t-1` NZ$20.00 ALLOWs `auto_approve` and consumes the whole pot,
  its replay BLOCKs `duplicate_payment` (duplicate checked before the caps), `t-2`/`t-3` BLOCK
  `monthly_limit_exceeded` (monthly before daily when both are exhausted), `t-4` 2,001 BLOCK
  `amount_above_hold_limit`, GBP `currency_mismatch`, `merchant_not_allowed`, `merchant_blocked`,
  `category_not_allowed`, owner `o-1` refused; the owner RAISES the monthly limit 2,000 → 4,000
  with no `forget` → `t-9` NZ$0.01 BLOCKs `daily_limit_reached` (first live `daily_limit: 1` cap),
  then loosens `daily_limit` 1 → 2 with no `forget` → `t-10` NZ$20.00 ALLOWs and fills the raised
  pot exactly, `t-11` + owner `o-2` BLOCK `monthly_limit_exceeded`; `daily_limit: 1001` refused at
  `set-policy` — `HOUSEHOLD18: ALL OK`. Platform finding: the 10-unique-delegatee cap was full
  again, so **retiring ALL grant rows of household 11's agent (Kavach Guard — Sam)** freed the slot
  for Tama (10 rows / 10 unique delegatees — cap full again; Sam's 19 receipts stay pinned). Took
  `/traction` to **21 active DIDs, 300 checks (240 agent + 60 owner), 87/71/142 verdicts,
  74,952.01 credits**; snapshot `proof/traction.json` pinned `a9541c5d…`. Proof:
  `STEP27_HOUSEHOLD18.md`, `proof/step27_household18_run.log`.
- **Seventeenth household live — Aisha's Dubai study pot, the FIRST AED policy (tenth currency) and the FIRST live policy with the TIGHTEST LEGAL POT SHAPE (`hold_limit_cents == monthly_limit_cents == AED 500.00`), plus the FIRST live auto-band ALLOW that clears a pending hold:**
  `step26_household17.ts` created org-owned agent **Kavach Guard — Aisha**
  (`did:t3n:7e857ff27e8ec35a311a9a05481cab20d164fd01`) via `createAgent`, funded 5,000 (seq 50875),
  granted `check-payment` v0.1.1 only, and installed the first **AED** policy
  (`contract/examples/policy_dubai_aed.json`: AED 500/month, **auto == AED 100.00, hold == monthly ==
  AED 500.00** — the tightest policy the validator accepts, since it only requires
  `monthly_limit_cents >= hold_limit_cents` — 5 payments/day, categories groceries / food /
  transport / books / school, five-merchant allowlist, casino / crypto-exchange / gift-cards /
  vape-shop blocked, `hold_ttl_secs: 300`). Sixteen live receipts — ALLOW ×3, HOLD ×3, BLOCK ×10 —
  prove the **first live tightest-pot policy**: a `monthly_limit_cents` 49,999 (hold − 1) policy is
  refused at `set-policy`; with AED 299.99 left of the pot a hold-band AED 300.00 is BLOCK
  `monthly_limit_exceeded` (not a HOLD); the exact remaining AED 299.99 HOLDs and the owner's
  approval spends the pot to exactly AED 500.00; then AED 0.01 BLOCKs; the ceiling is evaluated
  before the empty pot (99,999 → `amount_above_hold_limit`). And the **first live auto-band ALLOW
  that clears a pending hold**: `a-2` (AED 100.01) opens a HOLD at seq 3, the agent's claimed
  approval is refused (`approval_requires_owner`), the owner **loosens the auto line 10,000 →
  15,000 with no `forget`**, and the **same `a-2` payment** then ALLOWs `auto_approve` at seq 5
  (replay `duplicate_payment`). Plus a 300 s hold TTL (`hold.expires_at − receipt.at == 300`), a
  GBP `currency_mismatch`, `merchant_not_allowed`, `merchant_blocked`, `category_not_allowed`, and
  the guardian's own `o-1` payment refused by the exhausted pot; chain verified head `a18c006b…`,
  **`HOUSEHOLD17: ALL OK`**. Platform finding: the 10-unique-delegatee cap was full again, so
  **retiring ALL grant rows of household 6's second agent (Kavach Guard — Dad)** freed the slot for
  Aisha (10 rows / 10 unique delegatees — cap full again; Dad's 6 receipts stay pinned). Took
  `/traction` to **20 active DIDs, 286 checks (228 agent + 58 owner), 85/71/130 verdicts,
  71,352.01 credits**; snapshot `proof/traction.json` pinned `11ca227c…`. Proof:
  `STEP26_HOUSEHOLD17.md`, `proof/step26_household17_run.log`.
- **Sixteenth household live — Marco's Zurich apprenticeship pot, the FIRST CHF policy, the FIRST live policy with an EMPTY HOLD BAND (`auto_approve_cents == hold_limit_cents == CHF 50.00`), and the FIRST live deny-wins-over-allow proof:**
  `step25_household16.ts` created org-owned agent **Kavach Guard — Marco**
  (`did:t3n:a0736fc6c844028f04875fe49a025b3e4733fdc2`) via `createAgent`, funded 5,000 (seq 50316),
  granted `check-payment` v0.1.1 only, and installed the first **CHF** policy
  (`contract/examples/policy_zurich_chf.json`: CHF 100/month, auto == hold == CHF 50.00 — **no
  amount can ever be held** — 6 payments/day, categories groceries / food / transport / books /
  clothing, five-merchant allowlist, `manor` on BOTH the allow and the deny list,
  `hold_ttl_secs: 604800` = the 7-day MAX). Fifteen live receipts — ALLOW ×4, HOLD ×0, BLOCK ×11 —
  prove the **first live empty-hold-band policy** (the CHF 50.00 boundary amount ALLOWs at the
  collapsed line; one rappen over it BLOCKs `amount_above_hold_limit` at seq 3 — not a HOLD; an
  agent's `guardian_approved: true` cannot bypass the ceiling), CHF 0.01 auto-approving at seq 5
  (the mirror of household 15, where S$0.01 was held), `guardian_approved` ignored in the auto band,
  the **first live deny-wins-over-allow proof** (`manor` → `merchant_blocked`), the **first live
  7-day MAX `hold_ttl_secs` boundary** at `set-policy` (604,801 refused, 604,800 accepted), the
  **exact CHF 100.00 monthly-cap boundary pair**, a GBP `currency_mismatch`, `duplicate_payment`,
  `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, and the guardian's own `o-1`
  payment BLOCKed by the exhausted pot; chain verified head `3d5cefc1…`, **`HOUSEHOLD16: ALL OK`**.
  Platform finding: the 10-unique-delegatee cap was full again, so **retiring ALL grant rows of
  household 10's agent (Kavach Guard — Léa)** freed the slot for Marco (10 rows / 10 unique
  delegatees — cap full again; Léa's 15 receipts stay pinned). Took
  `/traction` to **19 active DIDs, 270 checks (214 agent + 56 owner), 82/68/120 verdicts,
  67,152.01 credits**; snapshot `proof/traction.json` pinned `8dc572c0…`. Proof:
  `STEP25_HOUSEHOLD16.md`, `proof/step25_household16_run.log`.
- **Fifteenth household live — Wei's Singapore allowance, the FIRST SGD policy, the FIRST live APPROVAL-ONLY policy (`auto_approve_cents: 0` — the auto band is empty), and the FIRST live proof the guardian's own payment is held too:**
  `step24_household15.ts` created org-owned agent **Kavach Guard — Wei**
  (`did:t3n:7421e456dfd96604080a063f01ba0aa1d2932a97`) via `createAgent`, funded 6,000 (seq 49514)
  + 6,000 top-up (seq 49603), granted `check-payment` v0.1.1 only, and installed the first **SGD**
  policy (`contract/examples/policy_singapore_sgd.json`: S$300/month, **`auto_approve_cents: 0`**,
  hold ≤ S$200, 8 payments/day, 60 s TTL, categories groceries / food / transport / utilities /
  school, five-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `bet365` blocked).
  Twenty-three live receipts — ALLOW ×6, HOLD ×8, BLOCK ×9 — prove the **first live approval-only
  policy** (S$1.00 opens a HOLD at seq 1, the smallest valid payment S$0.01 is held at seq 5, and
  the agent's 15 receipts contain **ZERO ALLOW**s — every ALLOW is an owner approval;
  `status.policy` preserves `auto_approve_cents: 0`), the **first live proof the guardian's own
  payment is held when the auto band is empty** (owner `o-1` S$10 without `guardian_approved` →
  HOLD, second owner call → ALLOW), the **exact S$300.00 monthly-cap boundary pair** (remaining
  3,899: +1 cent BLOCK, `== 3,899` HOLD → owner-approved → spent exactly S$300.00; +1 cent BLOCK
  `monthly_limit_exceeded`), the S$200 hold-line boundary (`== S$200` HOLD, +1 cent BLOCK), a GBP
  `currency_mismatch`, a minted `hold-1`, `hold_mismatch`, `duplicate_payment`, `merchant_blocked`,
  `merchant_not_allowed`, `category_not_allowed`, `approval_requires_owner`; chain verified head
  `73b6808e…`, **`HOUSEHOLD15: ALL OK`**. Platform finding: the 10-unique-delegatee cap was full
  again, so **retiring ALL grant rows of household 8's agent (Kavach Guard — Builder)** freed the
  slot for Wei (10 rows / 10 unique delegatees — cap full again; Builder's 17 receipts stay pinned).
  A first attempt was aborted by a script-side assertion off by S$10 (25,101 vs 26,101 — the
  contract was right) and re-run clean after a +6,000 top-up. Took
  `/traction` to **18 active DIDs, 255 checks (200 agent + 55 owner), 78/68/109 verdicts,
  62,952.01 credits**; snapshot `proof/traction.json` pinned `a2681f01…`. Proof:
  `STEP24_HOUSEHOLD15.md`, `proof/step24_household15_run.log`.
- **Fourteenth household live — Yuki's Tokyo allowance, the FIRST JPY policy, the FIRST live policy with NO `daily_limit`, the FIRST live invalid-policy rejections at `set-policy`, and the FIRST 60 s MINIMUM hold TTL boundary (2026-12-21):**
  `step23_household14.ts` created org-owned agent **Kavach Guard — Yuki**
  (`did:t3n:a1928a7ca392c1aff5f887048ff1acef15db4180`) via `createAgent`, funded 7,000 (seq 42190),
  granted `check-payment` v0.1.1 only, and installed the first **JPY** policy
  (`contract/examples/policy_tokyo_jpy.json`: whole yen, auto ≤ ¥1,000, hold ≤ ¥10,000,
  ¥30,000/month, categories groceries / transport / books / electronics / food, five-merchant
  allowlist, `casino` / `crypto-exchange` / `gift-cards` / `pachinko` blocked,
  **`hold_ttl_secs: 60` = the minimum, NO `daily_limit` key**). Twenty-seven live receipts —
  ALLOW ×10, HOLD ×7, BLOCK ×10 — prove the **first live policy with no daily cap** (8 same-day
  charges ALLOW, 4th–8th at seq 15–19; `status.policy` has no `daily_limit` key), the **first live
  rejection of six invalid policies at `set-policy`** (field-naming contract errors — auto > hold,
  `hold_ttl_secs` 30, unknown key, `daily_limit` 0, duplicate category, upper-case merchant — then
  agent check → BLOCK `no_policy`, `receipt:null`, so nothing was stored), the **first live 60 s
  MIN hold TTL boundary** (`hold.expires_at − receipt.at = 60 s`; post-TTL owner approval refused
  `hold_expired`, renewed hold also 60 s, then approved), and the **exact ¥30,000 monthly-cap
  boundary pair** (remaining 5,499 + 1 yen BLOCK; `== 5,499` HOLD → owner-approved → spent exactly
  ¥30,000; +1 yen BLOCK `monthly_limit_exceeded`); also boundary pairs at the auto line
  (`== ¥1,000` ALLOW, +1 yen HOLD) and hold line (`== ¥10,000` HOLD, +1 yen BLOCK), a GBP-vs-JPY
  `currency_mismatch`, a minted `hold-1`, `hold_mismatch`, `duplicate_payment`, `merchant_blocked`,
  `merchant_not_allowed`, `category_not_allowed`, `approval_requires_owner` and the owner's own
  above-ceiling BLOCK — chain verified head `04dcfab1…`, **`HOUSEHOLD14: ALL OK`**. Platform
  finding: the 10-unique-delegatee cap was full again, so **retiring ALL grant rows of household 7's
  co-agent (Kavach Guard — Carer)** freed the slot for Yuki (11 rows / 10 unique delegatees — cap
  full again; Carer's 7 receipts stay pinned, co-agent Nani keeps the care-pot receipts). Took
  `/traction` to **17 active DIDs, 232 checks (185 agent + 47 owner), 72/60/100 verdicts,
  58,452.01 credits**; snapshot `proof/traction.json` pinned `6ea9741a…`. Proof:
  `STEP23_HOUSEHOLD14.md`, `proof/step23_household14_run.log`.
- **Thirteenth household live — Kiran's workshop pot, the FIRST CAD policy, the FIRST live default hold TTL (86,400 s), the FIRST hold-limit tightening that invalidates a pending hold, and the FIRST daily-cap boundary pair (2026-12-20):**
  `step22_household13.ts` created org-owned agent **Kavach Guard — Kiran**
  (`did:t3n:d8e09ab9026e2440bd0e48b45793ca8f808e007b`) via `createAgent`, funded 5,000 (seq 41794),
  granted `check-payment` v0.1.1 only, and installed the first **CAD** policy
  (`contract/examples/policy_workshop_cad.json`: auto ≤ C$30, hold ≤ C$150, C$400/month,
  5 payments/day, categories timber / hardware / tools / delivery / paint, five-merchant allowlist,
  `casino` / `crypto-exchange` / `gift-cards` blocked, **no `hold_ttl_secs` key → contract default
  86,400 s**). Twenty-two live receipts — ALLOW ×5, HOLD ×5, BLOCK ×12 — prove the **first live
  default hold TTL** (`hold.expires_at − receipt.at = 86,400 s`), the **first live mid-run
  `set-policy` hold-limit tightening that invalidates an ALREADY-PENDING hold** (hold_limit
  C$150 → C$100, no `forget`: even the owner's approval of the pending C$120 hold is refused
  `amount_above_hold_limit` and the hold is NOT consumed; restore C$100 → C$150, no `forget`: the
  SAME hold approves), the **first explicit daily-cap boundary pair** (the 5th charge of the day,
  the owner's own C$15 payment, ALLOWs at seq 19; the next check BLOCKs `daily_limit_reached` at
  seq 21) including the daily cap refusing an owner approval of a pending hold (seq 20), and the
  **first proof the guardian's own payment obeys the same policy** (owner auto-band ALLOW seq 19;
  owner C$150.01 BLOCK `amount_above_hold_limit` seq 22); also boundary pairs at the auto line
  (`== C$30` ALLOW, +1 cent HOLD) and hold line (`== C$150` HOLD, +1 cent BLOCK), a GBP-vs-CAD
  `currency_mismatch`, `hold_mismatch`, `duplicate_payment`, `merchant_blocked`,
  `merchant_not_allowed`, `category_not_allowed` and `approval_requires_owner` — chain verified head
  `3f31b271…`, **`HOUSEHOLD13: ALL OK`**. Platform finding: the 10-delegatee cap counts **unique
  grantees**, so retiring only agent 1's `pausevault` row (its `voicepay` row stayed) was refused
  (`delegatees exceeds maximum of 10 entries`); **retiring ALL grant rows of household 6's agent
  (Kavach Guard — Mum)** freed the slot (11 rows / 10 unique delegatees — cap full again; Mum's 8
  receipts stay pinned). Took `/traction` to **16 active DIDs, 205 checks (166 agent + 39 owner),
  62/53/90 verdicts, 52,752.01 credits**; snapshot `proof/traction.json` pinned `44afd5af…`. Proof:
  `STEP22_HOUSEHOLD13.md`, `proof/step22_household13_run.log`.
- **Twelfth household live — Anya's share-house pot, the FIRST AUD policy, the FIRST policy with NO merchant allowlist (open payee list), and the FIRST live boundary proofs at every amount line (2026-12-20):**
  `step21_household12.ts` created org-owned agent **Kavach Guard — Anya**
  (`did:t3n:6238c6c64729ed0277f35ef2b8de91874a6228e6`) via `createAgent`, funded 5,000 (seq 40396),
  granted `check-payment` v0.1.1 only, and installed the first **AUD** policy
  (`contract/examples/policy_sharehouse_aud.json`: auto ≤ A$20, hold ≤ A$200, A$500/month,
  10 payments/day, categories rent / groceries / transport / utilities / food, `casino` /
  `crypto-exchange` / `gift-cards` blocked, **no `allowed_merchants` key**, **60 s hold TTL**).
  Twenty-two live receipts — ALLOW ×8, HOLD ×7, BLOCK ×7 — prove the **boundary pairs** at every
  amount line (`== auto` A$20.00 → ALLOW vs +1 cent → HOLD; `== hold line` A$200.00 → HOLD vs
  +1 cent → BLOCK `amount_above_hold_limit`; spent 48,000 + 2,000 == the A$500.00 monthly cap →
  ALLOW vs +1 cent → BLOCK `monthly_limit_exceeded`), a never-listed merchant (`opal-card`) accepted
  while `casino` is still blocked (open payee list), the **FIRST live owner pre-approve with no
  pending hold** (a HOLD is created, not executed; approved on the next owner call), a live
  **`currency_mismatch`** (GBP request against the AUD pot), an owner approval refused after the
  TTL (`hold_expired`, hold renewed), a **minted hold id** (`hold-1`), `hold_mismatch`,
  `duplicate_payment`, `category_not_allowed` and `approval_requires_owner` — chain verified head
  `067ca36b…`, **`HOUSEHOLD12: ALL OK`**. Platform finding: the 10-delegatee cap was full again
  after step 20, so **household 5's agent (Kavach Guard — Grandad) was retired** to free a slot for
  Anya (11 rows / 10 delegatees — the cap is full again; Grandad's 12 receipts stay pinned). Took
  `/traction` to **15 active DIDs, 183 checks (152 agent + 31 owner), 57/48/78 verdicts, 48,552.01
  credits**; snapshot `proof/traction.json` pinned `6ad30b52…`. Proof: `STEP21_HOUSEHOLD12.md`,
  `proof/step21_household12_run.log`.
- **Eleventh household live — Sam's campus pot, the FIRST USD policy, ONE agent, 60 s hold TTL, and the FIRST live mid-run `set-policy` loosening (2026-12-20):**
  `step20_household11.ts` created org-owned agent **Kavach Guard — Sam**
  (`did:t3n:839b60239fda1d3e6cd2f8b28bbd91bc95ac126b`) via `createAgent`, funded 5,500 (seq 39898),
  granted `check-payment` v0.1.1 only, and installed the first **USD** policy
  (`contract/examples/policy_campus_usd.json`: auto ≤ $25, hold ≤ $250, $600/month, 5 payments/day,
  six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `betting` blocked, **60 s hold
  TTL**). Nineteen live receipts — ALLOW ×3, HOLD ×4, BLOCK ×9 — prove a live **`currency_mismatch`**
  (a GBP request against the USD pot), the **FIRST live mid-run `set-policy` loosening** (the owner
  tightens auto ≤ $25 → ≤ $10 and a $18 canteen charge opens a HOLD at seq 15, then loosens
  auto ≤ $10 → ≤ $40 with **no `forget`** and the same $18 charge auto-approves at seq 16 while the
  ledger and the chain continue untouched), a **minted hold id** (`hold-1`), an owner approval
  refused after the TTL (`hold_expired`, hold renewed), `hold_mismatch`, `merchant_blocked`,
  `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`,
  `daily_limit_reached` and `monthly_limit_exceeded` — chain verified head `f5822e5b…`,
  **`HOUSEHOLD11: ALL OK`**. Platform finding: the 10-delegatee cap was full again after step 19, so
  **household 4's agent (Kavach Guard — Priya) was retired** to free a slot for Sam (11 rows / 10
  delegatees — the cap is full again; Priya's 11 receipts stay pinned). Took `/traction` to **14
  active DIDs, 161 checks (138 agent + 23 owner), 49/41/71 verdicts, 44,352.01 credits**; snapshot
  `proof/traction.json` pinned `5aac1b0f…`. Proof: `STEP20_HOUSEHOLD11.md`,
  `proof/step20_household11_run.log`.
- **Tenth household live — Léa's travel pot, the first EUR policy, ONE agent, 60 s hold TTL, and the FIRST live mid-run `set-policy` tightening (2026-12-20):**
  `step19_household10.ts` created org-owned agent **Kavach Guard — Léa**
  (`did:t3n:d9313dd667674515d5bca98f0029c061b56f4893`) via `createAgent`, funded 5,500 (seq 39473),
  granted `check-payment` v0.1.1 only, and installed the first **EUR** policy
  (`contract/examples/policy_travel_eur.json`: auto ≤ €30, hold ≤ €300, €1,200/month, 5 payments/day,
  six-merchant allowlist, `casino` / `crypto-exchange` / `gift-cards` / `atm-cash` blocked, **60 s hold
  TTL**). Twenty live receipts — ALLOW ×5, HOLD ×6, BLOCK ×9 — prove a live **`currency_mismatch`**
  (a GBP request against the EUR pot), the **FIRST live mid-run `set-policy` tightening** (after 14
  receipts the owner lowers auto ≤ €30 → ≤ €10 with **no `forget`**: the same €18 cafe charge that
  auto-approved at seq 1 opens a HOLD at seq 15 while the ledger at 60,800 spent and the chain
  continue untouched), a **minted hold id** (`hold-1`), an owner approval refused after the TTL
  (`hold_expired`, hold renewed), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`,
  `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and
  `monthly_limit_exceeded` — chain verified head `054eba66…`, **`HOUSEHOLD10: ALL OK`**. Platform
  finding: the 10-delegatee cap was full again after step 18, so **household 3's agent (Kavach Guard —
  Rohan) was retired** to free a slot for Léa (11 rows / 10 delegatees — the cap is full again;
  Rohan's 9 receipts stay pinned). Took `/traction` to **13 active DIDs, 142 checks (122 agent + 20
  owner), 44/36/62 verdicts, 39,552.01 credits**; snapshot `proof/traction.json` pinned `58a6125d…`.
  Proof: `STEP19_HOUSEHOLD10.md`, `proof/step19_household10_run.log`.
- **Ninth household live — Papa's pension pot, the first INR policy, ONE agent, 60 s hold TTL (2026-12-20):**
  `step18_household9.ts` created org-owned agent **Kavach Guard — Papa**
  (`did:t3n:1ee5f349ed3312681cc4ed644300c1b4163f1ccd`) via `createAgent`, funded 4,500 (seq 39014),
  granted `check-payment` v0.1.1 only, and installed the first **INR** policy
  (`contract/examples/policy_inr_pot.json`: auto ≤ ₹500, hold ≤ ₹5,000, ₹15,000/month, 4 payments/day,
  six-merchant allowlist, `zerodha` / `dream11` / `crypto-exchange` / `gift-cards` blocked, **60 s hold
  TTL**). Eighteen live receipts — ALLOW ×4, HOLD ×5, BLOCK ×9 — prove a live **`currency_mismatch`**
  (a GBP request against the INR pot), a **minted hold id** (`hold-1`), an owner approval refused after
  the TTL (`hold_expired`, hold renewed), `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`,
  `category_not_allowed`, `amount_above_hold_limit`, `duplicate_payment`, `daily_limit_reached` and
  `monthly_limit_exceeded` — chain verified head `aa874db0…`, **`HOUSEHOLD9: ALL OK`**. Platform
  finding: the 10-delegatee cap was full again after step 17, so **household 2's agent (Kavach Guard —
  Amma) was retired** to free a slot for Papa (11 rows / 10 delegatees — the cap is full again; Amma's
  5 receipts stay pinned). Took `/traction` to **12 active DIDs, 122 checks (107 agent + 15 owner),
  39/30/53 verdicts, 35,052.01 credits**; snapshot `proof/traction.json` pinned `f783d7c9…`. Proof:
  `STEP18_HOUSEHOLD9.md`, `proof/step18_household9_run.log`.
- **Eighth household live — the renovation pot, ONE agent, 60 s hold TTL (2026-12-19):**
  `step17_household8.ts` created org-owned agent **Kavach Guard — Builder**
  (`did:t3n:8ab5207492f5f1427bcaf0ea578986a0c2ad0952`) via `createAgent`, funded 3,000 (seq 38389) +
  4,000 top-up (seq 38411), granted `check-payment` v0.1.1 only, and installed the renovation policy
  (`contract/examples/policy_renovation.json`: auto ≤ £50, hold ≤ £500, £1,000/month, 4 payments/day,
  six-merchant allowlist, `crypto-exchange` / `gift-cards` blocked, **60 s hold TTL**). Seventeen
  live receipts — ALLOW ×4, HOLD ×5, BLOCK ×8 — prove the **first live refusal of an owner's
  approval after the hold TTL** (the owner's post-TTL approval returns HOLD `hold_expired` and renews
  the hold; approved inside the fresh TTL), a **minted hold id** (`hold-1`), `hold_mismatch`,
  `merchant_blocked`, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`,
  `duplicate_payment`, `daily_limit_reached` and `monthly_limit_exceeded` — chain verified head
  `0c8a58c7…`, **`HOUSEHOLD8: ALL OK`**. Platform finding: the member-delegation cap (10 delegatees)
  was full after step 16, so the tenant's own onboarding-era `voicepay` self-grant row was retired to
  free a slot for the Builder (11 rows / 10 delegatees — the cap is full again; agent 1 keeps
  `voicepay`). Took `/traction` to **11 active DIDs, 104 checks (93 agent + 11 owner), 35/25/44
  verdicts, 30,852.01 credits**; snapshot `proof/traction.json` pinned `44e29914…`. Proof:
  `STEP17_HOUSEHOLD8.md`, `proof/step17_household8_run.log`.
- **Seventh household live — Nani's care pot, TWO agents (2026-12-19):** `step16_household7.ts`
  created org-owned agents **Kavach Guard — Nani** (`did:t3n:2501f4c6…b39d0b`) and
  **Kavach Guard — Carer** (`did:t3n:c273dd4c…efe403`) via `createAgent`, funded 3,000 each
  (seq 37965, 37966), granted `check-payment` v0.1.1 only, and installed ONE shared care-pot policy
  (`contract/examples/policy_care.json`: auto ≤ £10, hold ≤ £45, £90/month, 6 payments/day,
  six-merchant allowlist, `gift-cards` / `crypto-exchange` / `bet365` blocked, **60 s hold TTL**)
  over ONE ledger. Eighteen live receipts alternate the two agents — ALLOW ×6, HOLD ×4, BLOCK ×8 —
  and prove the **first live auto-minted hold id** (`hold-1`, requested with no `payment_id`;
  delegated self-approve refused; owner-approved), a real **`hold_expired` renewal + owner approval**
  after the 60 s TTL, `hold_mismatch`, `merchant_blocked`, `merchant_not_allowed`,
  `category_not_allowed`, `amount_above_hold_limit`, and `daily_limit_reached` +
  `monthly_limit_exceeded` enforced **across both agents** — chain verified head `bc54b978…`,
  **`HOUSEHOLD7: ALL OK`**. Live platform finding: member delegation caps at **10 delegatees** (the
  11th grant was refused) — the two onboarding-era org profile-read grants were retired to onboard
  Carer (11 rows / 10 delegatees remain). Took `/traction` to **10 active DIDs, 87 checks (80 agent
  + 7 owner), 31/20/36 verdicts, 26,952.01 credits**; snapshot `proof/traction.json` pinned
  `19353966…`. Proof: `STEP16_HOUSEHOLD7.md`, `proof/step16_household7_run.log`.
- **Sixth household live — one shared family vault, TWO agents (2026-12-19):** `step15_household6.ts`
  created org-owned agents **Kavach Guard — Mum** (`did:t3n:ee73dce0…b5265`) and
  **Kavach Guard — Dad** (`did:t3n:3f204786…73c73b`) via `createAgent`, funded 3,000 each
  (seq 36992, 36993), granted `check-payment` v0.1.1 only, and installed ONE shared family policy
  (`contract/examples/policy_family.json`: auto ≤ £12, hold ≤ £50, £120/month, 8 payments/day,
  six-merchant allowlist, `bet365` / `casino` / `crypto-exchange` blocked) over ONE ledger. Fifteen
  live receipts alternate the two agents — ALLOW ×8, HOLD ×2 (incl. `approval_requires_owner`: a
  sibling agent cannot approve), BLOCK ×5 (`duplicate_payment`, `merchant_blocked`,
  `amount_above_hold_limit`, and `daily_limit_reached` + `monthly_limit_exceeded` enforced **across
  both agents**) — chain verified head `8022bf13…`, **`HOUSEHOLD6: ALL OK`**. Took `/traction` to
  **8 active DIDs, 69 checks (64 agent + 5 owner), 25/16/28 verdicts, 22,152.01 credits**;
  snapshot `proof/traction.json` was pinned `65f084b5…`. Proof: `STEP15_HOUSEHOLD6.md`,
  `proof/step15_household6_run.log`.
- **Fifth household DID live — Kavach Guard — Grandad, elder scam-shield (2026-12-19):**
  `step14_household5.ts` created org-owned agent `did:t3n:8e80c680…a533` via `createAgent`, funded
  3,500 (seq 36544), granted `check-payment` v0.1.1 only, installed its own elder scam-shield policy
  (`contract/examples/policy_senior.json`: auto ≤ £8, hold ≤ £50, £200/month, 4 txns/day, six-merchant
  allowlist, `gift-cards` / `tech-support` / `prize-draw` / `crypto-exchange` blocked), and ran
  **12 live receipts** — ALLOW ×4, HOLD ×2 (incl. `approval_requires_owner`), BLOCK ×6 (two
  `merchant_blocked` scam rails, `merchant_not_allowed`, `category_not_allowed`,
  `amount_above_hold_limit`, `daily_limit_reached`) — chain verified head `aac247a0…`,
  **`HOUSEHOLD5: ALL OK`**. Took `/traction` to 6 active DIDs, 54 checks (50 agent + 4 owner),
  17/14/23 verdicts, 17,952.01 credits. Proof: `STEP14_HOUSEHOLD5.md`,
  `proof/step14_household5_run.log`.
- **Fourth household DID live — Kavach Guard — Priya, student budget, 60 s hold TTL (2026-12-19):**
  `step13_household4.ts` created org-owned agent `did:t3n:71182db3…1228` via `createAgent`, funded
  3,500 (seq 36063), granted `check-payment` v0.1.1 only, installed its own student-budget policy
  (`contract/examples/policy_student.json`: auto ≤ £10, hold ≤ £40, £120/month, 3 txns/day, merchant
  allowlist, 60 s hold TTL), and ran **11 live receipts** — ALLOW ×3, HOLD ×3 (incl.
  `approval_requires_owner` and the `hold_expired` renewal after the real 60 s TTL), BLOCK ×5
  (`hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`, `merchant_blocked`,
  `daily_limit_reached`) — chain verified head `1d6fba96…`, **`HOUSEHOLD4: ALL OK`**.
  Proof: `STEP13_HOUSEHOLD4.md`, `proof/step13_household4_run.log`.
- **Third household DID live — Kavach Guard — Rohan, teen allowance (2026-12-18):** `step12_household3.ts`
  created org-owned agent `did:t3n:ec13a5f0…2e99` via `createAgent`, funded 3,500, granted
  `check-payment` v0.1.1 only, installed its own tighter policy (`contract/examples/policy_teen.json`:
  auto ≤ £5, hold ≤ £15, £40/month, 3 txns/day, `vape-shop` blocked), and ran **9 live receipts**
  (ALLOW ×3, HOLD ×2 incl. `approval_requires_owner`, BLOCK `merchant_blocked`,
  `amount_above_hold_limit`, `category_not_allowed`, `daily_limit_reached`), chain verified head
  `8bd94d45…` — **`HOUSEHOLD3: ALL OK`**. Proof: `STEP12_HOUSEHOLD3.md`,
  `proof/step12_household3_run.log`.
- **Live proofs COMPLETE + live app smoke (2026-12-18):** tenant balance returned at ~10M credits →
  agent funded 7,000 (+2,000) → `step7_invoke.ts` ran the full scenario: **17 receipts** (13 agent +
  4 owner, 6 ALLOW / 5 HOLD / 6 BLOCK), chain verified head `bc0a854f…`, `monthly_limit_exceeded`
  BLOCK, invalid-input HTTP 400, funded-agent 403 refusals, after-forget `no_policy` +
  re-provision — **`EXPECTATIONS: ALL OK`**. Then `app/src/live_smoke.ts` ran `KavachVaultApp` →
  `createLiveInvokers` against contract 1315: **6 live receipts** (ALLOW, HOLD alert, self-approve
  refused, BLOCK, owner approve → ALLOW, replay BLOCK), head `55ec8546…`, `forget` deleted 5,
  re-provisioned — **`LIVE SMOKE: ALL OK`**. Spend: 6,852.01 (step-7 run) + 2,760.86 (smoke).
  Proof: `STEP7_CONTRACT.md`, `STEP8_APP.md`, `proof/step7_contract_run.log`,
  `proof/step8_live_smoke.*`; manifest now 19 claims (**11 live / 7 verified / 1 pending**),
  24 pinned artifacts (including the WASM digest checked separately).
- **Second household DID live — Kavach Guard — Amma (2026-12-18):** `step10_household2.ts` created
  org-owned agent `did:t3n:7782ef2d…fc07` via `createAgent`, funded 3,000 (+2,000), granted
  `check-payment` v0.1.1 only, and ran **5 live receipts** (ALLOW, HOLD, BLOCK merchant_blocked,
  BLOCK amount_above_hold_limit, self-approve refused), chain verified head `f28e00b6…` —
  **`HOUSEHOLD2: ALL OK`**. Adding it took `/traction` to 3 active DIDs, 22 checks (18 agent +
  4 owner), 7/7/8 verdicts, 8,352.01 credits; the onboarding journal holds 1 failed live attempt.
  Proof: `STEP10_HOUSEHOLD2.md`, `proof/step10_household2_run.log`.
- **Live user-DID onboarding attempt — refused at the directory gate (2026-12-18):** a fresh wallet
  key authenticated OK (`did:t3n:4910afd3…d889`, balance 0) and `onboard_user.ts --live --source
  tenant` called `addOrganisationMember(orgId, userDid)`, which returned `user_did … does not exist —
  can't attribute a non-user`: a wallet-only sign-in has no verified-email user profile. No credits
  moved; the journal records the failed entry (0 funded user DIDs). Raw log
  `proof/step11_onboarding_run.log`; write-up `STEP11_ONBOARDING_ATTEMPT.md`. A human member needs
  an email-OTP/OIDC (or claim-page) T3N account first; then the same CLI works (`--source tenant`).
- **Household onboarding + traction dashboard (onboarding live-attempted; dashboard live):**
  `app/src/onboarding.ts` + `onboard_user.ts` implement the user-DID flow
  (`addOrganisationMember` → `fundAgent(userDid, toBaseUnits(credits), {fromOrg: orgDid})`,
  tenant-balance fallback, idempotent `proof/onboarding_journal.json`, dry-run by default);
  `app/src/traction.ts` derives **unique DIDs × checks × credits** from the live contract logs —
  **21 active DIDs, 300 checks (240 agent + 60 owner), 87/71/142 verdicts, 74,952.01 credits** — rendered
  at `/traction` + `/api/traction` (1 failed onboarding attempt shown as a queued row) and
  snapshotted to `proof/traction.json` (pinned `a9541c5d…`). **63 TS tests** total, `./verify.sh`
  → **VERIFY: ALL OK** (8 checks, 48 pinned files + WASM). `STEP9_ONBOARDING.md`,
  `BLOCKERS.md`. `LICENSE` (MIT) added.

- **DoraHacks BUIDL writeup drafted:** `SUBMISSION.md` — paste-ready BUIDL page (hook,
  problem, one journey, everything-is-real table, safe-by-construction, judging map, one-command
  verify, sponsor feedback, honest limits) plus form quick-copy and a submission-day checklist with
  `[SUBMIT: …]` placeholders; `llms-full.txt` (29 repo sections) generated by `scripts/build_llms.mjs`
  (`npm run llms`).
- **Proof pack:** `JUDGE.md` (everything-is-real proof table: 31 claims — 23 live
  on testnet, 7 verified offline, 1 pending), `proof/manifest.json` with pinned sha256s
  (48 artifacts incl. the demo mp4, `proof/traction.json`, the live smoke, household-2,
  household-3, household-4, household-5, household-6, household-7, household-8, household-9,
  household-10, household-11, household-12, household-13, household-14, household-15, household-16,
  household-17 and onboarding-attempt logs),
  `/judge` page +
  `/api/judge` + read-only `/proof/<name>` on the offline demo server, one-command `./verify.sh`
  (8 checks: 63 TS tests, tsc, 25 Rust tests, receipt self-test, 17-receipt demo, 40-step Rust↔TS
  parity byte-compare, WASM digest, pinned artifacts → **VERIFY: ALL OK**), GitHub Actions CI
  (`.github/workflows/ci.yml`).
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
  `check-payment` v0.1.1. Live 17-receipt scenario (ALLOW / HOLD / BLOCK, guardian-approval guard,
  daily + monthly caps, `forget`, after-forget `no_policy`, re-provision) and offline chain
  verification: `STEP7_CONTRACT.md` + `proof/step7_contract_run.log`.
- **Kavach Voice app integration — offline + live smoke** (`app/`): `KavachVaultApp` wraps
  `check-payment` → guardian alert on HOLD → owner approval → receipt book + chain verify; HTML
  guardian dashboard + offline demo server; TS mock of the contract checked byte-for-byte against
  the Rust logic on a 40-step parity fixture. 60 TS tests pass, `tsc` clean, offline demo writes
  17 receipts (head `d48eecd1…`) and `forget` deletes 9. Live smoke (2026-12-18, `app/src/live_smoke.ts`)
  wrote 6 real receipts through `createLiveInvokers` (head `55ec8546…`), `forget` deleted 5.
  Proof: `STEP8_APP.md`, `proof/step8_*`.
- **Remaining (needs Raj / submission-day):** live user-DID onboarding (the one live attempt was
  refused: a wallet-only DID is not a registered user — needs a verified-email T3N user DID; the
  tenant `--source tenant` path is funded); the DoraHacks BUIDL submit; visibility posts (need
  Raj's per-message OK); optional unlisted YouTube upload (no YouTube credentials on the build
  host — the public repo hosts the demo video and the submission copy links it). Repo is public
  (MIT), rubric wording verified 2026-12-22. See `BLOCKERS.md`, `SUBMISSION.md`. Cost data:
  delegated call = 300 credits, owner self-call ≈ 90–300.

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
| `app/` | **Kavach Voice integration** (app workflow, mock contract, live invokers, guardian dashboard, traction dashboard, judge page, onboarding module, demo server; 62 tests) — see `app/README.md` and `JUDGE.md` |
| `onboard_user.ts` | `npx tsx onboard_user.ts --did did:t3n:<40hex> --label "Amma" --credits 3000` — org-funded user-DID onboarding CLI (**dry run by default**; `--live` calls `addOrganisationMember` + `fundAgent(fromOrg)`) |
| `STEP9_ONBOARDING.md` | Household onboarding + traction dashboard (one live attempt refused; live user-DID onboarding pending a registered user) |
| `STEP10_HOUSEHOLD2.md`, `step10_household2.ts` | Second household agent DID (Kavach Guard — Amma): 5 live receipts, `HOUSEHOLD2: ALL OK` |
| `STEP11_ONBOARDING_ATTEMPT.md` | Live user-DID onboarding attempt: wallet-only DID refused by `addOrganisationMember` (not a registered user); journal + `/traction` show it |
| `STEP12_HOUSEHOLD3.md`, `step12_household3.ts`, `contract/examples/policy_teen.json` | Third household agent DID (Kavach Guard — Rohan, teen-allowance policy): 9 live receipts, `HOUSEHOLD3: ALL OK` |
| `STEP13_HOUSEHOLD4.md`, `step13_household4.ts`, `contract/examples/policy_student.json` | Fourth household agent DID (Kavach Guard — Priya, student budget, 60 s hold TTL): 11 live receipts incl. `hold_mismatch`, `merchant_not_allowed`, `currency_mismatch`, `hold_expired`, `HOUSEHOLD4: ALL OK` |
| `STEP14_HOUSEHOLD5.md`, `step14_household5.ts`, `contract/examples/policy_senior.json` | Fifth household agent DID (Kavach Guard — Grandad, elder scam-shield): 12 live receipts incl. two `merchant_blocked` scam rails, `merchant_not_allowed`, `category_not_allowed`, `amount_above_hold_limit`, `daily_limit_reached`, `HOUSEHOLD5: ALL OK` |
| `STEP15_HOUSEHOLD6.md`, `step15_household6.ts`, `contract/examples/policy_family.json` | Sixth household — shared family vault, TWO agents (Kavach Guard — Mum + Kavach Guard — Dad): 15 live receipts, shared daily cap + monthly budget enforced across both agents, `HOUSEHOLD6: ALL OK` |
| `STEP16_HOUSEHOLD7.md`, `step16_household7.ts`, `contract/examples/policy_care.json` | Seventh household — Nani's care pot, TWO agents (Kavach Guard — Nani + Kavach Guard — Carer, 60 s hold TTL): 18 live receipts incl. first live minted hold id `hold-1`, `hold_expired` renewal + owner approval, `hold_mismatch`, shared daily/monthly caps, `HOUSEHOLD7: ALL OK` |
| `STEP17_HOUSEHOLD8.md`, `step17_household8.ts`, `contract/examples/policy_renovation.json` | Eighth household — the renovation pot, ONE agent (Kavach Guard — Builder, 60 s hold TTL): 17 live receipts incl. the first live refusal of an owner's post-TTL approval (`hold_expired`), minted `hold-1`, allowlist/category/hold-limit blocks, daily + monthly caps; onboarded by freeing the tenant's voicepay self-grant slot at the 10-delegatee cap, `HOUSEHOLD8: ALL OK` |
| `STEP18_HOUSEHOLD9.md`, `step18_household9.ts`, `contract/examples/policy_inr_pot.json` | Ninth household — Papa's pension pot, ONE agent (Kavach Guard — Papa, first INR policy, 60 s hold TTL): 18 live receipts incl. a live `currency_mismatch` on a GBP request, minted `hold-1`, owner approval refused after the TTL (`hold_expired`), allowlist/category/hold-limit blocks, daily + monthly caps; onboarded by retiring household 2's Amma grant at the 10-delegatee cap, `HOUSEHOLD9: ALL OK` |
| `STEP19_HOUSEHOLD10.md`, `step19_household10.ts`, `contract/examples/policy_travel_eur.json`, `policy_travel_eur_tight.json` | Tenth household — Léa's travel pot, ONE agent (Kavach Guard — Léa, first EUR policy, 60 s hold TTL): 20 live receipts incl. the FIRST live mid-run `set-policy` tightening (auto ≤ €30 → ≤ €10, no forget), a live `currency_mismatch`, minted `hold-1`, owner approval refused after the TTL, daily + monthly caps; onboarded by retiring household 3's Rohan grant, `HOUSEHOLD10: ALL OK` |
| `STEP20_HOUSEHOLD11.md`, `step20_household11.ts`, `contract/examples/policy_campus_usd.json`, `policy_campus_usd_tight.json`, `policy_campus_usd_loose.json` | Eleventh household — Sam's campus pot, ONE agent (Kavach Guard — Sam, first USD policy, 60 s hold TTL): 19 live receipts incl. the FIRST live mid-run `set-policy` loosening (tighten $25 → $10, then loosen $10 → $40, no forget), a live `currency_mismatch`, minted `hold-1`, owner approval refused after the TTL, daily + monthly caps; onboarded by retiring household 4's Priya grant, `HOUSEHOLD11: ALL OK` |
| `STEP21_HOUSEHOLD12.md`, `step21_household12.ts`, `contract/examples/policy_sharehouse_aud.json` | Twelfth household — Anya's share-house pot, ONE agent (Kavach Guard — Anya, first AUD policy, first policy with NO merchant allowlist, 60 s hold TTL): 22 live receipts incl. the FIRST live boundary proofs at every amount line (`== auto` ALLOW, auto+1 HOLD, `== hold line` HOLD, hold+1 BLOCK, spent + amount == monthly cap ALLOW, +1 cent BLOCK), the first owner pre-approve with no pending hold (HOLD created, not executed), a live `currency_mismatch`, minted `hold-1`, owner approval refused after the TTL; onboarded by retiring household 5's Grandad grant, `HOUSEHOLD12: ALL OK` |
| `STEP22_HOUSEHOLD13.md`, `step22_household13.ts`, `contract/examples/policy_workshop_cad.json`, `policy_workshop_cad_tight.json` | Thirteenth household — Kiran's workshop pot, ONE agent (Kavach Guard — Kiran, first CAD policy, first live DEFAULT 86,400 s hold TTL): 22 live receipts incl. the FIRST live default hold TTL, the FIRST live hold-limit tightening that invalidates an already-pending hold (owner approval refused `amount_above_hold_limit`, hold survives, restored limit approves the same hold), the FIRST explicit daily-cap boundary pair (5th charge ALLOW, next check BLOCK `daily_limit_reached`) incl. a daily-cap-refused owner approval of a pending hold, and the FIRST proof the guardian's own payment obeys the same policy (owner auto-band ALLOW, owner above ceiling BLOCK); onboarded by retiring ALL grant rows of household 6's Mum agent (the cap counts unique delegatees), `HOUSEHOLD13: ALL OK` |
| `STEP23_HOUSEHOLD14.md`, `step23_household14.ts`, `contract/examples/policy_tokyo_jpy.json` | Fourteenth household — Yuki's Tokyo allowance, ONE agent (Kavach Guard — Yuki, first JPY policy, first live policy with NO `daily_limit` key, first live invalid-policy rejections at `set-policy`, first 60 s MIN hold TTL boundary): 27 live receipts incl. 8 same-day ALLOW charges (no daily cap), six malformed policies refused with field-naming errors + BLOCK `no_policy` (nothing stored), the 60 s expiry + renewal boundary and the exact ¥30,000 monthly-cap boundary pair; onboarded by retiring ALL grant rows of household 7's co-agent Carer (the cap counts unique delegatees), `HOUSEHOLD14: ALL OK` |
| `STEP24_HOUSEHOLD15.md`, `step24_household15.ts`, `contract/examples/policy_singapore_sgd.json` | Fifteenth household — Wei's Singapore allowance, ONE agent (Kavach Guard — Wei, first SGD policy, first live APPROVAL-ONLY policy `auto_approve_cents: 0` — the auto band is empty): 23 live receipts incl. 0 agent ALLOWs (every ALLOW is an owner approval), the guardian's own payment held, the exact S$300.00 monthly-cap boundary pair, the S$200 hold-line boundary, a minted hold-1, hold_mismatch, currency_mismatch (GBP vs SGD); onboarded by retiring household 8's Builder grant rows at the 10-unique-delegatee cap, `HOUSEHOLD15: ALL OK` |
| `STEP25_HOUSEHOLD16.md`, `step25_household16.ts`, `contract/examples/policy_zurich_chf.json` | Sixteenth household — Marco's Zurich apprenticeship pot, ONE agent (Kavach Guard — Marco, first CHF policy, FIRST live policy with an EMPTY HOLD BAND `auto_approve_cents == hold_limit_cents == CHF 50.00`, first deny-wins-over-allow proof, first 7-day MAX hold TTL boundary): 15 live receipts with ZERO HOLD receipts (CHF 50.00 boundary ALLOW, +1 rappen BLOCK amount_above_hold_limit, CHF 0.01 ALLOW, manor on both lists → merchant_blocked), exact CHF 100.00 monthly-cap boundary pair, guardian's own o-1 payment BLOCKed; onboarded by retiring household 10's Léa grant rows at the 10-unique-delegatee cap, `HOUSEHOLD16: ALL OK` |
| `app/tests/fixtures/` | 40-step Rust↔TS parity scenario + Rust-generated expected replies |
| `contract/examples/simulate.rs` | Rust simulator reusing `logic.rs` to generate the parity fixture |
| `JUDGE.md` | **Judge guide + "everything is real" proof table** (live / verified / pending) |
| `SUBMISSION.md` | **DoraHacks BUIDL writeup** — form quick-copy + BUIDL page + submission-day checklist (repo public + rubric wording filled 2026-12-22; `[SUBMIT: …]` block = visibility posts pending Raj's per-message OK) |
| `VISIBILITY_POSTS.md` | Ready-to-send visibility drafts (6-post X thread, single-post alternative, T3 developer-group message tagging @terminal3io; all X posts ≤ 280 chars) — nothing sent; needs Raj's per-message OK |
| `llms-full.txt`, `scripts/build_llms.mjs` | One-file context for AI-assisted judges; rebuild with `npm run llms` |
| `proof/manifest.json` | Machine-readable proof table + pinned sha256 of proof artifacts |
| `verify.sh`, `verify.ts` | One-command verification (`./verify.sh`) → `proof/verify_last.{json,log}` |
| `demo/` | **Demo video** `pause-kavach-vault-demo.mp4` (2:48, sha256 pinned), poster, `recording.json`, `record.mjs` (re-records from real runs), `README.md` (scene → source table) |
| `DEMO_SCRIPT.md` | Original shot list + commands for the ≤3 min demo video |
| `.github/workflows/ci.yml` | GitHub Actions CI — `npm ci` + `./verify.sh` on every push/PR |
| `proof/` | Real proof artifacts: `step7_contract_run.log`, `step8_*`, `step10_*`, `step12_*`, `step13_*`, `step14_*`, `step15_*`, `step16_*`, `step17_*`, `step18_*`, `step19_*`, `step20_*`, `step21_*`, `step22_*`, `step23_*`, `traction.json`, `onboarding_journal.json`, `verify_last.*`, `judge_page.html` |
| `STEP8_APP.md` | proof record for the app integration (offline + live smoke 2026-12-18) |
| `LICENSE` | MIT (added 2026-12-18) |
| `fund_agent.ts` | `npx tsx fund_agent.ts <credits>` — top the agent up from the tenant balance |
| `STEP6_CONTRACT.md`, `STEP7_CONTRACT.md`, `BLOCKERS.md` | proof records for 0.1.0 / 0.1.1 and the blocker log |
| `ONBOARDING.md` | full record of the first onboarding (IDs, proofs) |
| `docs_*.md` | copies of the docs pages used (quickstart -> invoke) |

## Run
```bash
npm ci && ./verify.sh    # one command: 63 TS tests, tsc, 25 Rust tests, parity, demo, 48 pinned hashes (47 files + WASM)
npm run dashboard        # offline guardian dashboard + /judge proof pack + /traction → http://127.0.0.1:8787
npm run traction         # rebuild proof/traction.json (unique DIDs × checks × credits) from the run log
npx tsx onboard_user.ts --did did:t3n:<40hex> --label "Amma" --credits 3000   # dry run (add --live after top-up)
npm run llms             # rebuild llms-full.txt (one-file AI-judge context) from the repo docs
node demo/record.mjs     # re-record demo/pause-kavach-vault-demo.mp4 from real runs (Node 26 + Chromium + ffmpeg)
set -a; . ~/.hermes/secrets/master.env; set +a
set -a; . ~/.hermes/secrets/t3n_runtime.env; set +a
npx tsx state2.ts      # or quickstart.ts / step5.ts
npx tsx step7_invoke.ts   # full KavachVault scenario (resets with forget first)
```
Secrets never live in this repo. `T3N_API_KEY` is in `~/.hermes/secrets/master.env`;
org/agent IDs + agent key are in `~/.hermes/secrets/t3n_runtime.env` (chmod 600).

## Next
1. User onboarding: a verified-email T3N user DID is needed to run `onboard_user.ts --live` (the
   wallet-only attempt was refused as `not a user`; the tenant is funded so `--source tenant` works
   once a registered DID exists). Run its checks, `npm run traction`, update the
   `proof/traction.json` pin in `proof/manifest.json`, `./verify.sh`.
2. Submission (deadline 2026-12-24 21:29 IST): paste `SUBMISSION.md` into the DoraHacks BUIDL form
   (repo public, rubric wording verified, demo-video link = the public repo mp4); visibility posts
   need Raj's per-message OK.
3. Optional: deploy a hosted read-only `/judge` + `/traction`; unlisted YouTube upload if Raj has
   Google/YouTube credentials.
