# Visibility posts — ready to send (needs Raj's per-message OK)

Drafted 2026-12-22 for the **Visibility (20%)** criterion of the Terminal 3 Build+Scale grant
(deadline **2026-12-24 21:29 IST**): follow on X, the T3 Developer Telegram group
(@terminal3developer), impressions / engagement, and **tag @terminal3io**.

**Nothing here has been sent.** The autonomous loop does not post. Copy a draft into Raj's own
X / Telegram account, send it, then paste the live URLs into the table at the bottom and into
`SUBMISSION.md` (the `[SUBMIT: …]` visibility line).

Facts used below are all pinned in `JUDGE.md` + `proof/manifest.json` (31 claims: 23 live /
7 verified / 1 pending) — do not add numbers that are not in the repo.

Repo link: `https://github.com/gopanihitansh5-collab/kavach-vault`
Demo video: `https://github.com/gopanihitansh5-collab/kavach-vault/blob/main/demo/pause-kavach-vault-demo.mp4`
(2:48, 15.2 MB, sha256 `32b8f230…` pinned — attach the mp4 natively to the first or last X post if
easy; keep the repo link in the last post).

---

## 1. X thread — 6 posts (primary)

**Post 1/6 — hook**

> Your AI payment agent can be talked into sending money.
>
> Pause is a family payment policy sealed inside a @terminal3io T3N enclave. The agent can only ask "should this go through?" — and gets ALLOW, HOLD or BLOCK.
>
> It never sees the rules. 🧵

**Post 2/6 — problem**

> A scammer calls: "move your fixed deposit to a safe account — tell no one."
>
> A bank SMS arrives too late. "Call me before any big payment" fails when someone is panicked and kept on the line. And a voice agent with payment access adds a new way to be talked into it.

**Post 3/6 — what it is**

> Pause: Rust→WASM contract pausevault 0.1.1 (id 1315), live on @terminal3io testnet.
>
> • set-policy seals the family's rules
> • check-payment → ALLOW | HOLD | BLOCK + receipt
> • HOLD needs the guardian's own DID to approve
> • forget deletes it; the agent never reads the rules

**Post 4/6 — proof**

> Live on testnet:
>
> • 18 household policies, 11 currencies (GBP, INR, EUR, USD, AUD, CAD, JPY, SGD, CHF, AED, NZD)
> • 21 active DIDs · 300 checks · 74,952.01 credits
> • boundary pairs at every limit, expired holds refused even to the owner, replay blocked
> • every verdict hash-chained

**Post 5/6 — demo, verify, link**

> 2:48 demo cut from the real runs + one-command verify:
>
> npm ci && ./verify.sh → 63 TS tests, 25 Rust tests, 40-step Rust↔TS parity, 48 pinned hashes.
>
> MIT repo: https://github.com/gopanihitansh5-collab/kavach-vault
>
> Built for the @terminal3io Build+Scale grant.

**Post 6/6 — feedback for T3 (optional but good for the dev crowd)**

> Two things we learned building on @terminal3io / @terminal3developer:
>
> • member delegation caps at 10 unique delegatees
> • user onboarding needs a verified-email DID — a wallet-only DID is refused
>
> Repro + logs in the repo's BLOCKERS.md and STEP11_ONBOARDING_ATTEMPT.md.

### Short single-post alternative (if a thread feels too long)

> A family payment policy sealed in a @terminal3io enclave.
>
> The payment agent can only ask check-payment: it gets ALLOW | HOLD | BLOCK + a receipt, never the rules or limits.
>
> Live on testnet: 18 households, 11 currencies, 300 checks, 74,952.01 credits.
>
> https://github.com/gopanihitansh5-collab/kavach-vault

---

## 2. T3 Official Developer Group — Telegram (@terminal3developer)

> Hey all — sharing our Terminal 3 Build+Scale entry, **Pause — Kavach Family Vault** (built on
> T3N testnet, contract `pausevault` 0.1.1, id 1315).
>
> What it does: a family's payment policy is sealed inside a T3N enclave. The payment agent can
> only call `check-payment` and receives ALLOW | HOLD | BLOCK + a reason code + a hash-chained
> receipt. A HOLD needs the guardian's own DID to approve; the policy, payees, limits and safe
> word never leave the vault.
>
> What's live: **18 household policies across 11 currencies**; 21 active DIDs, 300 checks,
> 74,952.01 credits consumed — ALLOW/HOLD/BLOCK, hold expiry, replay, daily and monthly caps,
> boundary pairs, mid-run `set-policy` changes, an empty hold band and a one-payment pot.
>
> Repo (MIT, public): https://github.com/gopanihitansh5-collab/kavach-vault
> Demo (2:48): https://github.com/gopanihitansh5-collab/kavach-vault/blob/main/demo/pause-kavach-vault-demo.mp4
> Verify: `npm ci && ./verify.sh` → `VERIFY: ALL OK`
>
> Feedback from building on it: the 10-unique-delegatee delegation cap and the verified-email
> user-DID gate are both documented with repro in BLOCKERS.md — happy to share details.

**Optional one-line follow-up** (only if someone replies / asks):

> Happy to walk through the receipt hash chain or the boundary-pair runs — everything is in the
> repo under proof/.

---

## 3. After sending — paste the live URLs here

| Channel | URL | Posted (IST) | Notes |
|---|---|---|---|
| X thread (or single post) | `[SUBMIT: paste X URL]` | | tag @terminal3io; attach demo mp4 if native |
| T3 developer group (@terminal3developer) | `[SUBMIT: paste TG message link]` | | |
| DoraHacks BUIDL post (after submit) | `[SUBMIT: paste BUIDL URL]` | | optional comment linking repo + demo |

Then:

1. Paste the same URLs into `SUBMISSION.md` at the `[SUBMIT: visibility posts …]` line (section
   "How Pause meets the judging" → Visibility) and tick "Visibility posts" in the submission-day
   checklist.
2. Re-run `npm run llms` so `llms-full.txt` carries the final URLs; `./verify.sh`; commit + push.
3. Optional 48 h later: note impressions / engagement in this table for the visibility proof.

## 4. Ground rules for these drafts

- Public name is **Pause**; avoid the "KavachVault" brand string (external site collision — see
  `~/hermes-work/dorahacks/KAVACHVAULT_SITE_NOTE.md`).
- No hosted demo is claimed — the repo is the demo (`npm run dashboard` runs it offline).
- No YouTube link is claimed — the repo mp4 is the demo-video URL.
- Only numbers already pinned in `JUDGE.md` / `proof/manifest.json`: 18 households, 11 currencies,
  21 active DIDs, 300 checks, 74,952.01 credits, contract 1315, 63 TS tests, 25 Rust tests,
  40-step parity, 48 pinned hashes.
- X thread post lengths are checked ≤ 280 characters (links counted as 23 by X's t.co rule; see
  the check in this run's log).
