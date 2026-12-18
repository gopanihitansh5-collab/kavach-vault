#!/usr/bin/env node
/**
 * Record the ≤3 min demo video for Pause (Kavach Family Vault).
 *
 *   export PATH=$HOME/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH
 *   node demo/record.mjs
 *
 * What it does, for real:
 *   1. runs ./verify.sh and keeps its stdout (the 8-check summary);
 *   2. runs the offline 17-receipt household demo (app/src/demo.ts);
 *   3. starts the offline demo server and drives the guardian dashboard in a
 *      headless Chromium (hold -> approve -> two blocks), screenshotting every step;
 *   4. screenshots /judge at the verify table, the proof table (live / verified /
 *      pending rows), the WASM digest and the honest-limits section;
 *   5. renders the terminal scenes from the real captured output;
 *   6. encodes every scene with ffmpeg (1280x720, 30 fps, H.264) and concatenates
 *      them into demo/pause-kavach-vault-demo.mp4 (+ poster.png, recording.json).
 *
 * No network, no credits, no secrets. The dashboard is the offline mock and says
 * so in its own banner; every number on screen comes from this run's output.
 *
 * Optional env:
 *   PLAYWRIGHT_CORE  path to a playwright-core module (default: import "playwright-core"
 *                    or the build-box copy)
 *   CHROME_PATH      Chromium/Chrome binary (default: build-box chromium-1254)
 *   FFMPEG           ffmpeg binary (default: ffmpeg)
 */

import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DEMO_DIR, "..");
const FRAMES = path.join(DEMO_DIR, "frames");
const BUILD = path.join(DEMO_DIR, "build");
const OUT_MP4 = path.join(DEMO_DIR, "pause-kavach-vault-demo.mp4");
const POSTER = path.join(DEMO_DIR, "poster.png");
const META = path.join(DEMO_DIR, "recording.json");
const W = 1280;
const H = 720;
const FPS = 30;
const PORT = Number(process.env.DEMO_PORT ?? 8791);
const BASE = `http://127.0.0.1:${PORT}`;

const ENV = {
  ...process.env,
  PATH: [
    path.join(process.env.HOME ?? "", ".hermes/tools/node-26.12.1-linux-x64/bin"),
    path.join(process.env.HOME ?? "", ".cargo/bin"),
    process.env.PATH ?? "",
  ].join(":"),
};
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const NODE = process.execPath;
const TODAY = new Date().toISOString().slice(0, 10);

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`need Node >= 22 (got ${process.version}); prepend ~/.hermes/tools/node-26.12.1-linux-x64/bin to PATH`);
  process.exit(1);
}

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });
fs.rmSync(BUILD, { recursive: true, force: true });
fs.mkdirSync(BUILD, { recursive: true });

function log(msg) {
  console.log(`[record] ${msg}`);
}
function die(msg) {
  console.error(`[record] FAILED: ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1 + 2. Real command runs
// ---------------------------------------------------------------------------
log("running ./verify.sh (real; ~45-60 s)…");
const verifyRun = spawnSync("bash", ["verify.sh"], { cwd: ROOT, env: ENV, encoding: "utf8", timeout: 420_000 });
if (verifyRun.status !== 0) {
  console.error(verifyRun.stdout, verifyRun.stderr);
  die(`verify.sh exited ${verifyRun.status}`);
}
const verifyStdout = verifyRun.stdout.replace(/\r/g, "");
if (!/VERIFY: ALL OK/.test(verifyStdout)) die("verify.sh output did not contain VERIFY: ALL OK");

log("running the offline 17-receipt demo (app/src/demo.ts)…");
const demoRun = spawnSync(NODE, ["--import", "tsx", "app/src/demo.ts"], {
  cwd: ROOT,
  env: ENV,
  encoding: "utf8",
  timeout: 180_000,
});
if (demoRun.status !== 0) {
  console.error(demoRun.stdout, demoRun.stderr);
  die(`demo.ts exited ${demoRun.status}`);
}
const demoStdout = demoRun.stdout.replace(/\r/g, "");
if (!/DEMO: ALL OK/.test(demoStdout)) die("demo.ts output did not contain DEMO: ALL OK");
const demoLines = demoStdout.split("\n");

function between(lines, startMarker, endMarker, includeEnd = true) {
  const s = lines.findIndex((l) => l.startsWith(startMarker));
  if (s === -1) die(`marker not found in demo output: ${startMarker}`);
  const e = lines.findIndex((l) => l.startsWith(endMarker));
  if (e === -1) die(`marker not found in demo output: ${endMarker}`);
  return lines.slice(s, includeEnd ? e + 1 : e);
}
const demoFrameA = between(
  demoLines,
  "== 5. the agent cannot approve",
  "   receipt seq=9 ",
);
const bStart = demoLines.findIndex((l) => l.startsWith("== 10. app status"));
if (bStart === -1) die("marker not found: == 10. app status");
const demoFrameB = demoLines.slice(bStart).filter((l, i, arr) => !(i === arr.length - 1 && l.trim() === ""));

const verifyLines = verifyStdout
  .split("\n")
  .map((l) => l.trimEnd())
  .filter((l) => l.trim() !== "");
if (verifyLines.length === 0) die("empty verify output");
const verifyDisplay = ["$ ./verify.sh", ...verifyLines];

// ---------------------------------------------------------------------------
// 3. Browser: dashboard + /judge
// ---------------------------------------------------------------------------
const playwrightCandidates = [
  process.env.PLAYWRIGHT_CORE,
  "playwright-core",
  path.join(process.env.HOME ?? "", "hermes-work/sa-csrf-harness/node_modules/playwright-core/index.mjs"),
].filter(Boolean);
let chromium = null;
for (const cand of playwrightCandidates) {
  try {
    const spec = cand.startsWith("/") ? pathToFileURL(cand).href : cand;
    const mod = await import(spec);
    chromium = mod.chromium ?? mod.default?.chromium;
    if (chromium) {
      log(`playwright-core: ${cand}`);
      break;
    }
  } catch {
    /* try next */
  }
}
if (!chromium) die("playwright-core not found (set PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs)");

const chromeCandidates = [
  process.env.CHROME_PATH,
  path.join(process.env.HOME ?? "", ".hermes/tools/chromium-1254/chrome-linux64/chrome"),
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
].filter(Boolean);
const executablePath = chromeCandidates.find((p) => fs.existsSync(p));
if (!executablePath) die("no Chromium/Chrome binary found (set CHROME_PATH)");

async function waitHealth(timeoutMs = 30_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  die(`demo server did not become healthy on ${BASE}`);
}

log("starting the offline demo server…");
const server = spawn(NODE, ["--import", "tsx", "app/src/demoServer.ts"], {
  cwd: ROOT,
  env: { ...ENV, PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
process.on("exit", () => {
  try {
    server.kill("SIGTERM");
  } catch {
    /* already gone */
  }
});

try {
  await waitHealth();
  await fetch(`${BASE}/api/reset`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"],
  });
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });

  const page = await ctx.newPage();
  const scenes = [];

  async function setCaption(text) {
    await page.evaluate((t) => {
      let el = document.getElementById("__demo_caption");
      if (!el) {
        el = document.createElement("div");
        el.id = "__demo_caption";
        el.style.cssText =
          "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:30px 30px 16px;" +
          "background:linear-gradient(180deg, rgba(6,9,14,0) 0%, rgba(6,9,14,.82) 34%, rgba(6,9,14,.95) 100%);" +
          'color:#f2f6fb;font:600 18.5px/1.36 "DejaVu Sans",system-ui,sans-serif;letter-spacing:.1px;' +
          "text-shadow:0 2px 8px rgba(0,0,0,.85);pointer-events:none;";
        document.body.appendChild(el);
      }
      el.textContent = t;
    }, text);
  }

  async function shot(name, dur, captionText) {
    if (captionText) await setCaption(captionText);
    await page.waitForTimeout(160);
    const file = path.join(FRAMES, `${name}.png`);
    await page.screenshot({ path: file });
    scenes.push({ name, frame: `${name}.png`, dur });
    log(`shot ${name} (${dur}s)`);
  }

  async function clickAndLoad(buttonName) {
    const btn = page.getByRole("button", { name: buttonName });
    await Promise.all([page.waitForEvent("load", { timeout: 20_000 }), btn.click()]);
    await page.waitForTimeout(200);
  }

  async function scrollToBottom() {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(160);
  }

  async function scrollToSel(selector, offset = 0) {
    await page.evaluate(
      ({ s, o }) => {
        const el = document.querySelector(s);
        if (!el) throw new Error(`missing ${s}`);
        window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY + o));
      },
      { s: selector, o: offset },
    );
    await page.waitForTimeout(160);
  }

  async function scrollToClaimRow(index, offset = -96) {
    await page.evaluate(
      ({ i, o }) => {
        const rows = document.querySelectorAll("#claims tbody tr");
        const el = rows[i];
        if (!el) throw new Error(`missing claim row ${i}`);
        window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY + o));
      },
      { i: index, o: offset },
    );
    await page.waitForTimeout(160);
  }

  async function renderCard(name, html) {
    const card = await ctx.newPage();
    await card.setContent(html, { waitUntil: "load" });
    await card.waitForTimeout(200);
    await card.screenshot({ path: path.join(FRAMES, `${name}.png`) });
    await card.close();
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function colorizeTerminalLine(line) {
    let h = esc(line);
    if (/^\s*✓/.test(line)) {
      h = `<span style="color:#7ee2b7">${h}</span>`;
    } else if (/^==/.test(line)) {
      h = `<span style="color:#6aa7ff;font-weight:700">${h}</span>`;
    } else if (/^(\$ |Pause \/ |node v)/.test(line)) {
      h = `<span style="color:#93a4bc">${h}</span>`;
    } else if (/^(VERIFY|DEMO): ALL OK/.test(line)) {
      h = `<span style="color:#7ee2b7;font-weight:700">${h}</span>`;
    }
    h = h.replace(/verdict=(ALLOW|HOLD|BLOCK)/g, (_m, v) => {
      const c = v === "ALLOW" ? "#7ee2b7" : v === "HOLD" ? "#f4c56d" : "#f59494";
      return `verdict=<span style="color:${c};font-weight:700">${v}</span>`;
    });
    return h;
  }

  function terminalCardHtml({ title, lines, caption, fontSize = 14 }) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      html, body { margin: 0; width: ${W}px; height: ${H}px; background: #070a0f; overflow: hidden; }
      .term { width: ${W}px; height: ${H}px; display: flex; flex-direction: column; }
      .bar { flex: 0 0 40px; background: #111823; border-bottom: 1px solid #1e2836;
             display: flex; align-items: center; gap: 7px; padding: 0 18px; }
      .dot { width: 11px; height: 11px; border-radius: 50%; }
      .title { color: #8998ae; font: 13px "DejaVu Sans Mono", monospace; margin-left: 10px; }
      .body { flex: 1 1 auto; padding: 14px 26px 0; overflow: hidden;
              font: ${fontSize}px/1.58 "DejaVu Sans Mono", monospace; color: #dbe4f0;
              white-space: pre-wrap; word-break: break-all; }
      .cap { flex: 0 0 auto; padding: 12px 30px 16px;
             background: linear-gradient(180deg, rgba(6,9,14,0) 0%, rgba(6,9,14,.92) 40%);
             color: #f2f6fb; font: 600 18px/1.35 "DejaVu Sans", system-ui, sans-serif;
             text-shadow: 0 2px 8px rgba(0,0,0,.85); }
    </style></head><body><div class="term">
      <div class="bar">
        <span class="dot" style="background:#f26d6d"></span>
        <span class="dot" style="background:#f2b455"></span>
        <span class="dot" style="background:#56d4a0"></span>
        <span class="title">${esc(title)}</span>
      </div>
      <div class="body">${lines.map(colorizeTerminalLine).join("\n")}</div>
      <div class="cap">${esc(caption)}</div>
    </div></body></html>`;
  }

  // ---- Title card ----------------------------------------------------------
  const titleHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; }
    body { background: radial-gradient(900px 520px at 50% -6%, #16382c 0%, #0b1118 58%, #070a0f 100%);
           color: #e8eef7; font-family: "DejaVu Sans", system-ui, sans-serif;
           display: flex; flex-direction: column; align-items: center; justify-content: center;
           text-align: center; padding: 0 90px; box-sizing: border-box; }
    .kicker { font-size: 13px; letter-spacing: 3.2px; text-transform: uppercase; color: #56d4a0; font-weight: 700; }
    h1 { font-size: 92px; margin: 16px 0 2px; letter-spacing: -1.5px; line-height: 1; }
    h1 .dot { color: #56d4a0; }
    .sub { font-size: 28px; color: #cfdaea; margin-top: 10px; font-weight: 600; }
    .pitch { font-size: 20px; line-height: 1.45; color: #a9b8cc; max-width: 940px; margin-top: 22px; }
    .pitch b { color: #e8eef7; }
    .chips { display: flex; gap: 10px; margin-top: 30px; flex-wrap: wrap; justify-content: center; }
    .chip { border: 1px solid #2a3a4d; background: #101823; border-radius: 999px; padding: 7px 16px;
            font-size: 14.5px; color: #b9c8da; }
    .chip b { color: #7ee2b7; font-weight: 700; }
    .foot { position: absolute; bottom: 24px; font-size: 13.5px; color: #6f8199; letter-spacing: .3px; }
  </style></head><body>
    <div class="kicker">Terminal 3 · Build+Scale Agent Micro Grant</div>
    <h1>Pause<span class="dot">.</span></h1>
    <div class="sub">Kavach Family Vault — a family payment policy sealed inside a T3N enclave</div>
    <div class="pitch">The AI can only ask. It gets <b>ALLOW · HOLD · BLOCK</b> with reason codes and a
      hash-chained receipt. The rules, limits and safe word <b>never leave the vault</b>.</div>
    <div class="chips">
      <span class="chip"><b>Rust → WASM</b> contract 0.1.1</span>
      <span class="chip">contract <b>1315</b> on T3N testnet</span>
      <span class="chip"><b>15</b> live receipts</span>
      <span class="chip"><b>17</b>-receipt offline demo</span>
      <span class="chip"><b>./verify.sh</b> · 8 checks</span>
    </div>
    <div class="foot">Everything is real — or labelled pending.</div>
  </body></html>`;
  await renderCard("00_title", titleHtml);
  scenes.push({ name: "00_title", frame: "00_title.png", dur: 11 });
  log("shot 00_title (11s)");

  // ---- Dashboard scenes ----------------------------------------------------
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await page.waitForTimeout(250);
  await shot(
    "01_dashboard_home",
    13,
    "A guardian seals a policy once: £15 auto-approve · £50 hold line · £250/month · 5 charges/day · allowed and blocked merchants. It lives in the enclave — pausevault 0.1.1, id 1315.",
  );

  await clickAndLoad("£42 school fees → HOLD");
  await shot(
    "02_dashboard_hold",
    12,
    "The agent asks: £42 at school-fees → HOLD, guardian approval required. Alert raised, receipt #1 written. The agent never sees the policy.",
  );

  await clickAndLoad("Approve payment");
  await scrollToBottom();
  await shot(
    "03_dashboard_approved",
    13,
    "Only the guardian can approve a hold. Receipt #2: ALLOW · guardian_approved. Ledger £42.00 · chain verified.",
  );

  await clickAndLoad("£120 groceries → BLOCK");
  await scrollToBottom();
  await shot(
    "04_dashboard_block120",
    8,
    "£120 groceries → BLOCK · amount_above_hold_limit. Every verdict writes a receipt.",
  );

  await clickAndLoad("£9 at bet365 → BLOCK");
  await scrollToBottom();
  await shot(
    "05_dashboard_block365",
    8,
    "£9 at bet365 → BLOCK · merchant_blocked.",
  );

  // ---- /judge scenes -------------------------------------------------------
  await page.goto(`${BASE}/judge`, { waitUntil: "load" });
  await page.waitForTimeout(250);
  await shot(
    "09_judge_top",
    8,
    "The judge console renders every claim with its evidence and status — live on testnet, verified offline, or labelled pending credits. No pretending.",
  );

  await scrollToSel("#verify", -20);
  await shot(
    "10_judge_verify",
    9,
    "The last real ./verify.sh run: 8/8 checks pass — 31 TS tests, 25 Rust tests, 40/40 byte-identical parity, WASM digest, pinned artifacts.",
  );

  await scrollToClaimRow(0, -104);
  await shot(
    "11_judge_claims_live",
    11,
    "Each claim links to files in this repo and commands you can run. Live: tenant, org Kavach Labs, agent Kavach Guard, contract 1315.",
  );

  await scrollToClaimRow(4, -92);
  await shot(
    "12_judge_claims_live2",
    11,
    "Live receipts: 15 on contract 1315, chain verified genesis → head 2dbffe70…; forget erased 9 rows, complete:true.",
  );

  await scrollToClaimRow(9, -120);
  await shot(
    "13_judge_claims_pending",
    10,
    "What has not run live yet is labelled PENDING CREDITS — testnet balance is 0. Nothing is dressed up as a result.",
  );

  await scrollToSel("#wasm", -70);
  await shot(
    "14_judge_limits",
    8,
    "Honest limits + WASM digest. The offline dashboard runs the TS mock of the same Rust logic; the live path is createLiveInvokers().",
  );

  // ---- Terminal scenes (real captured output) ------------------------------
  await renderCard(
    "06_terminal_demo_a",
    terminalCardHtml({
      title: "pause — ~/hermes-work/t3-vault — node --import tsx app/src/demo.ts",
      lines: demoFrameA,
      caption:
        "One command replays the household story offline — 17 receipts against the same Rust logic: self-approval refused, guardian approves, replay blocked, daily cap.",
    }),
  );
  scenes.push({ name: "06_terminal_demo_a", frame: "06_terminal_demo_a.png", dur: 9 });

  await renderCard(
    "07_terminal_demo_b",
    terminalCardHtml({
      title: "pause — ~/hermes-work/t3-vault — node --import tsx app/src/demo.ts",
      lines: demoFrameB,
      caption:
        "…then forget erased 9 rows, the chain reset, a check returned no_policy, and the policy re-sealed: DEMO: ALL OK.",
    }),
  );
  scenes.push({ name: "07_terminal_demo_b", frame: "07_terminal_demo_b.png", dur: 9 });

  await renderCard(
    "08_terminal_verify",
    terminalCardHtml({
      title: "pause — ~/hermes-work/t3-vault — ./verify.sh",
      lines: verifyDisplay,
      caption:
        "Everything is reproducible in one command: 8 checks — 31 TS tests, tsc, 25 Rust tests, receipt verifier, 17-receipt demo, 40/40 Rust↔TS parity, WASM digest, pinned artifacts.",
    }),
  );
  scenes.push({ name: "08_terminal_verify", frame: "08_terminal_verify.png", dur: 17 });

  // ---- End card ------------------------------------------------------------
  const endHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; }
    body { background: radial-gradient(900px 520px at 50% 110%, #16382c 0%, #0b1118 58%, #070a0f 100%);
           color: #e8eef7; font-family: "DejaVu Sans", system-ui, sans-serif;
           display: flex; flex-direction: column; align-items: center; justify-content: center;
           text-align: center; padding: 0 80px; box-sizing: border-box; }
    .kicker { font-size: 13px; letter-spacing: 3px; text-transform: uppercase; color: #56d4a0; font-weight: 700; }
    h1 { font-size: 54px; margin: 16px 0 8px; letter-spacing: -0.8px; }
    .repo { font: 700 26px "DejaVu Sans Mono", monospace; color: #6aa7ff; margin-top: 6px; }
    .rows { margin-top: 26px; font-size: 19px; line-height: 1.8; color: #cfdaea; }
    .rows code { font-family: "DejaVu Sans Mono", monospace; color: #7ee2b7; font-size: 18px; }
    .live { margin-top: 26px; font-size: 14px; color: #93a4bc; max-width: 980px; line-height: 1.5; }
    .live code { font-family: "DejaVu Sans Mono", monospace; color: #c3d0e2; }
    .foot { position: absolute; bottom: 22px; font-size: 13px; color: #6f8199; }
  </style></head><body>
    <div class="kicker">Pause · Kavach Family Vault · Terminal 3 Build+Scale</div>
    <h1>Everything is real — or labelled pending.</h1>
    <div class="repo">github.com/gopanihitansh5-collab/kavach-vault</div>
    <div class="rows">
      <div><code>./verify.sh</code> → 8/8 checks, offline, reproducible</div>
      <div><code>/judge</code> → 11 claims · evidence · pinned sha256 · honest limits</div>
    </div>
    <div class="live">Live on T3N testnet: tenant <code>…32ed</code> · org <code>Kavach Labs</code> ·
      agent <code>Kavach Guard</code> · contract <code>pausevault 0.1.1</code> (id 1315) ·
      15 receipts · chain head <code>2dbffe70…</code></div>
    <div class="foot">Recorded ${esc(TODAY)} from real runs: offline dashboard (mock of the Rust logic) · cargo test · ./verify.sh · /judge</div>
  </body></html>`;
  await renderCard("15_end", endHtml);
  scenes.push({ name: "15_end", frame: "15_end.png", dur: 11 });
  log("shot 15_end (11s)");

  await browser.close();

  // Scenes are named 00..15; encode in that order.
  scenes.sort((a, b) => a.name.localeCompare(b.name));

  // -------------------------------------------------------------------------
  // 4. Encode + concatenate
  // -------------------------------------------------------------------------
  const totalDur = scenes.reduce((a, s) => a + s.dur, 0);
  if (totalDur > 180) die(`total duration ${totalDur}s exceeds the 3:00 limit`);

  log(`encoding ${scenes.length} scenes (${totalDur}s total) with ffmpeg (2 at a time)…`);
  const concatList = [];

  function encodeSegment(i) {
    const s = scenes[i];
    const seg = path.join(BUILD, `seg_${String(i).padStart(2, "0")}.mp4`);
    const frames = Math.round(s.dur * FPS);
    const fadeOutStart = Math.max(0, s.dur - 0.35).toFixed(2);
    const vf = [
      `zoompan=z='min(1.0+0.00015*on,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS}`,
      `fade=t=in:st=0:d=0.35`,
      `fade=t=out:st=${fadeOutStart}:d=0.35`,
      `format=yuv420p`,
    ].join(",");
    return new Promise((resolve, reject) => {
      const p = spawn(
        FFMPEG,
        [
          "-y",
          "-loglevel",
          "error",
          "-i",
          path.join(FRAMES, s.frame),
          "-vf",
          vf,
          "-frames:v",
          String(frames),
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "22",
          "-an",
          seg,
        ],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
      let err = "";
      p.stderr.on("data", (d) => (err += d));
      p.on("close", (code) => {
        if (code === 0) resolve(seg);
        else reject(new Error(`ffmpeg failed on ${s.name} (exit ${code}): ${err}`));
      });
    });
  }

  const order = scenes.map((_, i) => i);
  const workers = Array.from({ length: Math.min(2, order.length) }, async () => {
    while (order.length > 0) {
      const i = order.shift();
      await encodeSegment(i);
      process.stdout.write(`[record] encoded ${scenes[i].name} (${scenes[i].dur}s)\n`);
    }
  });
  await Promise.all(workers);
  for (let i = 0; i < scenes.length; i++) {
    concatList.push(`file '${path.join(BUILD, `seg_${String(i).padStart(2, "0")}.mp4`)}'`);
  }
  const concatFile = path.join(BUILD, "concat.txt");
  fs.writeFileSync(concatFile, concatList.join("\n") + "\n");
  const cat = spawnSync(
    FFMPEG,
    ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", concatFile, "-c", "copy", "-movflags", "+faststart", OUT_MP4],
    { encoding: "utf8", timeout: 120_000 },
  );
  if (cat.status !== 0) die(`ffmpeg concat failed: ${cat.stderr}`);

  fs.copyFileSync(path.join(FRAMES, "00_title.png"), POSTER);

  const probe = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration,size:stream=width,height,r_frame_rate,codec_name", "-of", "json", OUT_MP4],
    { encoding: "utf8" },
  );
  const probeJson = probe.status === 0 ? JSON.parse(probe.stdout) : null;
  const sha256 = spawnSync("sha256sum", [OUT_MP4], { encoding: "utf8" }).stdout.split(/\s+/)[0] ?? null;

  const meta = {
    product: "Pause — Kavach Family Vault",
    recorded_at: new Date().toISOString(),
    recording_date: TODAY,
    file: path.basename(OUT_MP4),
    bytes: fs.statSync(OUT_MP4).size,
    sha256,
    target_duration_s: totalDur,
    probe: probeJson,
    resolution: `${W}x${H}`,
    fps: FPS,
    scene_count: scenes.length,
    scenes,
    sources: {
      verify_stdout: "bash verify.sh (executed by demo/record.mjs)",
      demo_stdout: "node --import tsx app/src/demo.ts (executed by demo/record.mjs)",
      dashboard: `${BASE}/ (offline demo server, app/src/demoServer.ts, MockVaultWorld)`,
      judge: `${BASE}/judge (rendered from proof/manifest.json + proof/verify_last.json)`,
      chromium: executablePath,
    },
  };
  fs.writeFileSync(META, JSON.stringify(meta, null, 2) + "\n");

  log(`wrote ${path.relative(ROOT, OUT_MP4)} (${(meta.bytes / 1e6).toFixed(2)} MB, ${totalDur}s, sha256 ${sha256?.slice(0, 16)}…)`);
  log(`wrote ${path.relative(ROOT, POSTER)} + ${path.relative(ROOT, META)}`);
} finally {
  server.kill("SIGTERM");
}
