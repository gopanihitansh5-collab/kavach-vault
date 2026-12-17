# Demo video script — Pause (Kavach Family Vault), ≤ 3:00

Target length **2:40–2:55**. 1440×900 or 1280×720, dark terminal + browser. No secrets on screen
(never show env files, keys, DIDs of private accounts beyond the public testnet ones).
Recording status: **to record** (see checklist). This script is the shot list + exact commands.

## Setup (before recording)

```bash
cd ~/hermes-work/t3-vault
export PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH
# terminal font ≥ 16pt, prompt shortened, clean scrollback
npm run dashboard      # http://127.0.0.1:8787  (leave running on tab 1)
# tab 1: browser at http://127.0.0.1:8787  (dashboard, clean "Reset demo vault" state)
# tab 2: browser at http://127.0.0.1:8787/judge  (proof pack)
# tab 3: terminal at repo root, run ./verify.sh once right before so results are fresh
```

## Shot list

| Time | Screen | Action / narration (caption text on screen is fine — no voice-over needed) |
|---|---|---|
| 0:00–0:18 | Title card (JUDGE.md / dashboard header) | **"Pause — a family payment policy sealed inside a T3N enclave."** Sub: "Terminal 3 Build+Scale · Kavach Family Vault". One line: the AI can only ask; it gets ALLOW / HOLD / BLOCK + a receipt; the rules never leave the vault. |
| 0:18–0:40 | Dashboard `/` (policy + ledger cards) | "A guardian seals a policy once: £15 auto-approve, £50 hold line, £250/month, allowed merchants, blocked merchants, 5 charges/day. It lives inside the enclave at contract `pausevault` 0.1.1 (id 1315)." Point at Sealed policy + Monthly ledger cards. |
| 0:40–1:05 | Dashboard → agent check form | Click preset **"£42 school fees → HOLD"**. Alert appears **"£42.00 · school-fees · ref p-2"**, pending approvals = 1, receipt #1 (HOLD). "The agent cannot approve its own hold — only the guardian can." |
| 1:05–1:25 | Dashboard → click **Approve payment** | Alert resolves to approved; receipt feed shows seq 2 ALLOW `guardian_approved`; ledger spent £42.00, chain verified, head updated. Click preset **"£120 groceries → BLOCK"** and **"£9 at bet365 → BLOCK"** to show BLOCK reasons (`amount_above_hold_limit`, `merchant_blocked`). |
| 1:25–1:45 | Terminal: `node --import tsx app/src/demo.ts` (tail) | "One command replays the whole 17-receipt household story offline: 6 ALLOW, 5 HOLD, 6 BLOCK, 4 guardian approvals, monthly-limit block, then `forget` erased 9 rows and the chain re-verified." Show `DEMO: ALL OK`, head d48eecd1… |
| 1:45–2:10 | Terminal: `./verify.sh` | "Everything is reproducible in one command." Show the 8 ✓ lines: 31 TS tests, tsc, 25 Rust tests, receipt verifier, 17-receipt demo, **40/40 Rust↔TS parity byte-identical**, WASM digest matches recorded build, pinned artifacts match. Show `VERIFY: ALL OK`. |
| 2:10–2:35 | Browser `/judge` | "The judge console renders every claim with its evidence and status: live on testnet, verified offline, or pending credits — no pretending." Scroll the proof table; point at the live rows (15 receipts, chain head `2dbffe70…`, `forget` 9 rows) and the pending rows (credits = 0). |
| 2:35–2:55 | Terminal `git log --oneline` or `STEP7_CONTRACT.md` table | "On T3N testnet: tenant, org Kavach Labs, org-owned agent Kavach Guard, contract 1315, 15 live receipts, chain verified from genesis. Next: top up credits, finish the live app smoke. Repo: kavach-vault. `./verify.sh` and `/judge` let you check every claim yourself." End card: repo URL + **"Everything is real — or labelled pending."** |

## Recording notes

- Capture: `ffmpeg -f x11grab` (Xvfb 1440×900) or chromium + screen capture; encode H.264 `yuv420p`,
  ≤ 3:00 hard cut. Overlay short captions with `drawtext` if no voice-over.
- Do not show: `~/.hermes/secrets/*`, API keys, agent key, balances of unrelated accounts.
- Re-run `./verify.sh` immediately before recording so `/judge` shows the current record.
- Deliverable filename: `demo/pause-kavach-vault-demo.mp4` (add a `demo/README.md` with the exact
  commands used and the recording date).
