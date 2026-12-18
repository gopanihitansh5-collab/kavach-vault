# Demo video — Pause (Kavach Family Vault), 2:48

**File:** `demo/pause-kavach-vault-demo.mp4`
**Recorded:** 2026-12-18 (UTC) · **Poster:** `demo/poster.png` · **Metadata:** `demo/recording.json`
**Spec:** 1280×720 · 30 fps · H.264 (yuv420p) · 168 s (2:48) · 15,226,695 B
**sha256:** `32b8f230e8f4841fbe282f56327e7423ab23b72b7c4cbaff6f257d9f7beaeba8`

No voice-over: each scene carries an on-screen caption. No secrets, keys or private
account data appear on screen.

## What is on screen, and where every pixel comes from

| Time | Scene | On screen | Source (real) |
|---|---|---|---|
| 0:00–0:11 | Title | "Pause — a family payment policy sealed inside a T3N enclave" | rendered card |
| 0:11–0:24 | Dashboard `/` | sealed policy overview (stats, alerts, policy card) | offline demo server → `MockVaultWorld` |
| 0:24–0:36 | Dashboard — agent asks | click preset **£42 school fees → HOLD**; alert + receipt #1 HOLD | same |
| 0:36–0:49 | Dashboard — guardian approves | click **Approve payment**; resolved alert, receipt #2 ALLOW `guardian_approved`, chain card | same |
| 0:49–0:57 | Dashboard — block | click preset **£120 groceries → BLOCK** (`amount_above_hold_limit`), receipts table | same |
| 0:57–1:05 | Dashboard — block | click preset **£9 at bet365 → BLOCK** (`merchant_blocked`), receipts table | same |
| 1:05–1:14 | Terminal — `app/src/demo.ts` (1/2) | self-approval refused, owner approves, replay blocked, daily allow | stdout of the real run |
| 1:14–1:23 | Terminal — `app/src/demo.ts` (2/2) | 17 receipts, `forget` deleted 9, `no_policy`, re-seal, `DEMO: ALL OK` | stdout of the real run |
| 1:23–1:40 | Terminal — `./verify.sh` | the 8 check lines + `VERIFY: ALL OK` | stdout of the real run |
| 1:40–1:48 | `/judge` top | judge console hero + counts (live / verified / pending) | rendered from `proof/manifest.json` + `proof/verify_last.json` |
| 1:48–1:57 | `/judge` verify table | the recorded `./verify.sh` checks | same |
| 1:57–2:08 | `/judge` proof table (live rows) | tenant, org Kavach Labs, agent Kavach Guard, contract 1315 | same |
| 2:08–2:19 | `/judge` proof table (live receipts) | 15 live receipts, chain head `2dbffe70…`, `forget` 9 rows | same |
| 2:19–2:29 | `/judge` proof table (pending) | rows labelled **PENDING CREDITS** | same |
| 2:29–2:37 | `/judge` limits | WASM digest + honest limits | same |
| 2:37–2:48 | End card | repo, `./verify.sh`, `/judge`, testnet identities | rendered card |

The dashboard is the **offline demo** (TypeScript mock of the Rust contract 0.1.1) and
carries the "Offline demo mode" banner on every shot. The live testnet claims shown in
the `/judge` table are the same ones recorded in `STEP7_CONTRACT.md` and
`proof/step7_contract_run.log`; the two pending rows stay labelled pending because
testnet credits are 0 (`BLOCKERS.md`).

## How it was made

`demo/record.mjs` does everything in one go, for real:

1. runs `bash verify.sh` and keeps its stdout (scene 08 is that output);
2. runs `node --import tsx app/src/demo.ts` and keeps its stdout (scenes 06–07 are excerpts);
3. starts `app/src/demoServer.ts` (offline mock), resets the vault, drives the dashboard in
   headless Chromium (Playwright) through hold → approve → two blocks, taking screenshots;
4. screenshots `/judge` at the verify table, the proof-table rows and the limits section;
5. renders the two terminal scenes from the captured stdout and the title/end cards;
6. encodes each scene with ffmpeg (gentle 5 % zoom, 0.35 s fades, 1280×720, 30 fps, H.264)
   and concatenates them into `demo/pause-kavach-vault-demo.mp4`.

Re-record:

```bash
cd ~/hermes-work/t3-vault
export PATH=$HOME/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH   # Node 26 is required
# needs: ffmpeg, a Chromium binary, playwright-core
#   build box: playwright-core is in ../sa-csrf-harness/node_modules, chromium in ~/.hermes/tools/chromium-1254
#   elsewhere: npm i --no-save playwright-core && export CHROME_PATH=/path/to/chrome
node demo/record.mjs        # ~10–12 min on a 2-vCPU box (libx264 at 30 fps is the slow part)
```

`demo/frames/` and `demo/build/` are intermediate output and are git-ignored;
`recording.json` holds the per-scene list, resolved frame rate and the mp4 sha256.
The mp4 digest is pinned in `proof/manifest.json`, so `./verify.sh` re-checks the
committed video too.
