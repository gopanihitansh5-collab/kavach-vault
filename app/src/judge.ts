/**
 * Judge proof pack: a manifest reader, an artifact hasher and a dependency-free
 * HTML renderer for `/judge` on the offline demo server.
 *
 * The page never invents a result. It shows:
 *   - the claims in `proof/manifest.json` with a status (live / verified / pending),
 *   - the latest `proof/verify_last.json` written by `./verify.sh`,
 *   - sha256 hashes of every proof artifact recomputed at request time, compared
 *     with the digests pinned in the manifest.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { escapeHtml, formatTime } from "./dashboard.ts";

export type ProofStatus = "live" | "verified" | "pending";

export interface ProofEntry {
  id: string;
  area: string;
  claim: string;
  detail: string;
  status: ProofStatus;
  evidence: string[];
  reproduce: string;
}

export interface ProofManifest {
  product: string;
  tagline: string;
  submission: string;
  updated: string;
  network: string;
  pinned: Record<string, string>;
  entries: ProofEntry[];
  limits: string[];
}

export interface ArtifactInfo {
  path: string;
  exists: boolean;
  size: number | null;
  sha256: string | null;
  pinned: string | null;
  pinned_match: boolean | null;
}

export interface VerifyCheck {
  id: string;
  name: string;
  cmd: string;
  status: "pass" | "fail" | "skip" | "diff";
  seconds: number;
  summary: string;
  exit_code: number | null;
}

export interface VerifyRecord {
  started_at: string;
  finished_at: string;
  duration_s: number;
  ok: boolean;
  environment: Record<string, string>;
  checks: VerifyCheck[];
}

export interface JudgeModel {
  product: string;
  generated_at: number;
  manifest: ProofManifest;
  verify: VerifyRecord | null;
  artifacts: ArtifactInfo[];
  counts: { total: number; live: number; verified: number; pending: number };
  wasm: { path: string; exists: boolean; size: number | null; sha256: string | null; pinned: string; match: boolean | null };
}

export const WASM_ARTIFACT = "contract/target/wasm32-wasip2/release/kavach_vault.wasm";

export function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

export function loadProofManifest(repoRoot: string): ProofManifest {
  const file = path.join(repoRoot, "proof/manifest.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as ProofManifest;
}

export function loadVerifyRecord(repoRoot: string): VerifyRecord | null {
  const file = path.join(repoRoot, "proof/verify_last.json");
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as VerifyRecord;
    if (!parsed || !Array.isArray(parsed.checks)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function collectArtifacts(repoRoot: string, manifest: ProofManifest): ArtifactInfo[] {
  const paths = new Set<string>();
  for (const rel of Object.keys(manifest.pinned)) paths.add(rel);
  for (const entry of manifest.entries) for (const rel of entry.evidence) paths.add(rel);

  const proofDir = path.join(repoRoot, "proof");
  if (fs.existsSync(proofDir)) {
    for (const name of fs.readdirSync(proofDir).sort()) {
      const full = path.join(proofDir, name);
      if (fs.statSync(full).isFile()) paths.add(`proof/${name}`);
    }
  }

  return [...paths].sort().map((rel) => {
    const full = path.join(repoRoot, rel);
    const pinned = manifest.pinned[rel] ?? null;
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      return { path: rel, exists: false, size: null, sha256: null, pinned, pinned_match: null };
    }
    const data = fs.readFileSync(full);
    const sha256 = sha256Hex(data);
    return {
      path: rel,
      exists: true,
      size: data.length,
      sha256,
      pinned,
      pinned_match: pinned === null ? null : pinned === sha256,
    };
  });
}

export function buildJudgeModel(repoRoot: string, now?: () => number): JudgeModel {
  const manifest = loadProofManifest(repoRoot);
  const verify = loadVerifyRecord(repoRoot);
  const artifacts = collectArtifacts(repoRoot, manifest);
  const counts = { total: manifest.entries.length, live: 0, verified: 0, pending: 0 };
  for (const e of manifest.entries) counts[e.status] += 1;

  const wasmArtifact = artifacts.find((a) => a.path === WASM_ARTIFACT);
  const wasmPinned = manifest.pinned[WASM_ARTIFACT] ?? "";
  const wasm = {
    path: WASM_ARTIFACT,
    exists: wasmArtifact?.exists ?? false,
    size: wasmArtifact?.size ?? null,
    sha256: wasmArtifact?.sha256 ?? null,
    pinned: wasmPinned,
    match: wasmArtifact?.pinned_match ?? null,
  };

  return {
    product: manifest.product,
    generated_at: (now ?? (() => Math.floor(Date.now() / 1000)))(),
    manifest,
    verify,
    artifacts,
    counts,
    wasm,
  };
}

// ---------------------------------------------------------------------------
// HTML renderer
// ---------------------------------------------------------------------------

const STATUS_BADGE: Record<ProofStatus, string> = {
  live: `<span class="pbadge p-live">live on testnet</span>`,
  verified: `<span class="pbadge p-verified">verified offline</span>`,
  pending: `<span class="pbadge p-pending">pending credits</span>`,
};

const CHECK_GLYPH: Record<VerifyCheck["status"], string> = {
  pass: `<span class="ck ck-pass">✓ pass</span>`,
  fail: `<span class="ck ck-fail">✗ fail</span>`,
  skip: `<span class="ck ck-skip">– skipped</span>`,
  diff: `<span class="ck ck-diff">! differs</span>`,
};

function shortHash(h: string): string {
  return h.length > 24 ? `${h.slice(0, 12)}…${h.slice(-8)}` : h;
}

function evidenceLink(rel: string): string {
  if (rel.startsWith("proof/")) {
    const name = rel.slice("proof/".length);
    return `<a href="/proof/${encodeURIComponent(name)}"><code>${escapeHtml(rel)}</code></a>`;
  }
  return `<code>${escapeHtml(rel)}</code>`;
}

export function renderJudgeHtml(model: JudgeModel): string {
  const m = model.manifest;
  const now = model.generated_at;

  const verifyBanner = model.verify
    ? model.verify.ok
      ? `<div class="verdict-line v-ok"><span class="vbig">VERIFY: ALL OK</span><span class="dim">ran ${escapeHtml(model.verify.started_at)} · ${model.verify.checks.length} checks · ${escapeHtml(String(model.verify.duration_s))}s · record <code>proof/verify_last.json</code></span></div>`
      : `<div class="verdict-line v-bad"><span class="vbig">VERIFY: FAILED</span><span class="dim">ran ${escapeHtml(model.verify.started_at)} · ${model.verify.checks.length} checks · ${escapeHtml(String(model.verify.duration_s))}s · see <code>proof/verify_last.log</code></span></div>`
    : `<div class="verdict-line v-none"><span class="vbig">NO VERIFY RUN RECORDED</span><span class="dim">run <code>./verify.sh</code> to generate <code>proof/verify_last.json</code></span></div>`;

  const verifyRows = model.verify
    ? model.verify.checks
        .map(
          (c) => `
        <tr>
          <td>${CHECK_GLYPH[c.status]}</td>
          <td><strong>${escapeHtml(c.name)}</strong><div class="dim small"><code>${escapeHtml(c.cmd)}</code></div></td>
          <td>${escapeHtml(c.summary)}</td>
          <td class="num">${escapeHtml(String(c.seconds))}s</td>
        </tr>`,
        )
        .join("")
    : "";

  const envLine =
    model.verify && Object.keys(model.verify.environment).length
      ? `<p class="note">Environment: ${Object.entries(model.verify.environment)
          .map(([k, v]) => `${escapeHtml(k)} <code>${escapeHtml(v)}</code>`)
          .join(" · ")}</p>`
      : "";

  const claimRows = m.entries
    .map(
      (e) => `
      <tr data-entry="${escapeHtml(e.id)}">
        <td>${STATUS_BADGE[e.status]}<div class="dim small" style="margin-top:4px">${escapeHtml(e.area)}</div></td>
        <td><strong>${escapeHtml(e.claim)}</strong><div class="dim small" style="margin-top:4px">${escapeHtml(e.detail)}</div></td>
        <td>${e.evidence.map(evidenceLink).join("<br>")}</td>
        <td><code>${escapeHtml(e.reproduce)}</code></td>
      </tr>`,
    )
    .join("");

  const artifactRows = model.artifacts
    .map((a) => {
      const name = a.path.startsWith("proof/")
        ? `<a href="/proof/${encodeURIComponent(a.path.slice("proof/".length))}"><code>${escapeHtml(a.path)}</code></a>`
        : `<code>${escapeHtml(a.path)}</code>`;
      const pin = a.pinned === null
        ? `<span class="dim">—</span>`
        : !a.exists
          ? `<span class="chip chip-warn">pinned · not built here</span>`
          : a.pinned_match
            ? `<span class="chip chip-ok">pinned ✓ match</span>`
            : `<span class="chip chip-block">pinned ✗ differs</span>`;
      const sha = a.sha256
        ? `<code title="${escapeHtml(a.sha256)}">${escapeHtml(shortHash(a.sha256))}</code>`
        : `<span class="dim">missing</span>`;
      return `
        <tr>
          <td>${name}</td>
          <td class="num">${a.size === null ? "—" : escapeHtml(a.size.toLocaleString("en-US"))}</td>
          <td>${sha}</td>
          <td>${pin}</td>
        </tr>`;
    })
    .join("");

  const limitsHtml = m.limits.map((l) => `<li>${escapeHtml(l)}</li>`).join("");

  const wasmCard = model.wasm.exists
    ? `<dl class="kv">
        <dt>Artifact</dt><dd><code>${escapeHtml(model.wasm.path)}</code></dd>
        <dt>Size</dt><dd>${escapeHtml((model.wasm.size ?? 0).toLocaleString("en-US"))} bytes</dd>
        <dt>SHA-256</dt><dd><code title="${escapeHtml(model.wasm.sha256 ?? "")}">${escapeHtml(model.wasm.sha256 ?? "")}</code></dd>
        <dt>Recorded build</dt><dd>${model.wasm.match ? `<span class="chip chip-ok">matches</span>` : `<span class="chip chip-warn">differs — bytes depend on the build host's dependency paths</span>`}</dd>
      </dl>`
    : `<dl class="kv">
        <dt>Recorded build</dt><dd><code>233,156 bytes · sha256 ${escapeHtml(model.wasm.pinned)}</code></dd>
        <dt>Local artifact</dt><dd class="dim">not built here — <code>cd contract &amp;&amp; cargo build --target wasm32-wasip2 --release</code></dd>
      </dl>
      <p class="note">The host-reported <code>wasm_sha256</code> at registration matched this digest (<code>STEP7_CONTRACT.md</code>). Bytes embed dependency source paths, so a rebuild on another host hashes differently.</p>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pause — judge proof pack</title>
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
  a { color: var(--blue); }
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
  .hero { background: linear-gradient(180deg, #12202a, #141a23); border: 1px solid var(--line);
    border-radius: 14px; padding: 20px 22px; margin-bottom: 16px; }
  .hero h1 { margin: 0 0 6px; font-size: 24px; }
  .hero p { margin: 0; color: var(--dim); }
  .chips { margin-top: 12px; display: flex; gap: 8px; flex-wrap: wrap; }
  .pbadge { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.3px; text-transform: uppercase;
    border-radius: 999px; padding: 2px 9px; white-space: nowrap; }
  .p-live { background: #123326; color: #7ee2b7; }
  .p-verified { background: #14263f; color: #9cc4ff; }
  .p-pending { background: #3a2b10; color: #f4c56d; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 18px; margin-bottom: 16px; }
  .card h2 { margin: 0 0 12px; font-size: 16px; letter-spacing: 0.3px; }
  .verdict-line { display: flex; flex-wrap: wrap; gap: 10px; align-items: baseline; border-radius: 10px;
    padding: 10px 14px; margin-bottom: 12px; border: 1px solid var(--line); }
  .v-ok { background: #0f1f18; border-color: #1f4a37; }
  .v-bad { background: #2a1212; border-color: #4c2222; }
  .v-none { background: #1d1a10; border-color: #4a3c18; }
  .vbig { font-weight: 800; letter-spacing: 0.4px; }
  .v-ok .vbig { color: #7ee2b7; }
  .v-bad .vbig { color: #f59494; }
  .v-none .vbig { color: #f4c56d; }
  .table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .table th { text-align: left; color: var(--dim); font-weight: 600; font-size: 12px; text-transform: uppercase;
    letter-spacing: 0.4px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .table td { padding: 9px 8px; border-bottom: 1px solid #1b2432; vertical-align: top; }
  .table tr:last-child td { border-bottom: 0; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .dim { color: var(--dim); }
  .small { font-size: 12.5px; }
  .note { color: var(--dim); font-size: 12.5px; margin: 12px 0 0; }
  .empty { color: var(--dim); margin: 4px 0 10px; }
  .chip { display: inline-block; font-size: 12px; background: #0e141d; border: 1px solid var(--line);
    border-radius: 999px; padding: 1px 8px; color: #c3d0e2; white-space: nowrap; }
  .chip-ok { border-color: #1f4a37; color: #7ee2b7; }
  .chip-warn { border-color: #4a3c18; color: #f4c56d; }
  .chip-block { border-color: #4c2222; color: #f0a0a0; }
  .ck { font-size: 12px; font-weight: 700; white-space: nowrap; }
  .ck-pass { color: #7ee2b7; }
  .ck-fail { color: #f59494; }
  .ck-skip, .ck-diff { color: #f4c56d; }
  .cmds { margin: 0; padding-left: 20px; }
  .cmds li { margin-bottom: 8px; }
  .limits { margin: 0; padding-left: 20px; }
  .limits li { margin-bottom: 7px; color: #cfdaea; }
  dl.kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0; }
  dl.kv dt { color: var(--dim); }
  dl.kv dd { margin: 0; }
  footer { max-width: 1180px; margin: 0 auto; padding: 0 20px 36px; color: var(--dim); font-size: 12px; }
</style>
</head>
<body>
<header>
  <div class="brand"><span class="logo">◈</span>Pause <span class="sub">Kavach Family Vault · judge proof pack</span></div>
  <div class="header-right">
    <a class="navlink" href="/">← Guardian dashboard</a>
    <a class="navlink" href="/traction">Traction</a>
    <a class="navlink" href="/api/judge">JSON</a>
  </div>
</header>
<main>
  <section class="hero">
    <h1>Everything is real — claim by claim</h1>
    <p>${escapeHtml(m.tagline)}</p>
    <div class="chips">
      <span class="pbadge p-live">${model.counts.live} live on T3N testnet</span>
      <span class="pbadge p-verified">${model.counts.verified} verified offline</span>
      <span class="pbadge p-pending">${model.counts.pending} pending credits</span>
      <span class="chip">${escapeHtml(m.submission)}</span>
      <span class="chip">${escapeHtml(m.network)}</span>
      <span class="chip">manifest updated ${escapeHtml(m.updated)}</span>
    </div>
  </section>

  <section class="card" id="verify">
    <h2>One-command verification</h2>
    ${verifyBanner}
    ${model.verify ? `<table class="table"><thead><tr><th>Result</th><th>Check</th><th>Summary</th><th class="num">Time</th></tr></thead><tbody>${verifyRows}</tbody></table>${envLine}` : `<p class="empty">No recorded verify run. From the repo root run <code>./verify.sh</code> — it runs every test suite, the Rust↔TS parity check, the 17-receipt offline demo and hashes the proof artifacts.</p>`}
  </section>

  <section class="card" id="how">
    <h2>Verify it yourself</h2>
    <ol class="cmds">
      <li><code>npm ci &amp;&amp; ./verify.sh</code> — one command: TypeScript tests, <code>tsc</code>, Rust tests, 40-step Rust↔TS parity, receipt-verifier self-test, 17-receipt offline demo, pinned artifact hashes. Writes <code>proof/verify_last.json</code>.</li>
      <li><code>npm run dashboard</code> — this offline guardian dashboard on <code>http://127.0.0.1:8787</code> (plus <code>/judge</code> and <code>/api/judge</code>). Offline mock; no credits, no network.</li>
      <li><code>cd contract &amp;&amp; cargo test</code> — the contract's native tests. <code>cargo build --target wasm32-wasip2 --release</code> rebuilds the WASM.</li>
      <li>Live testnet (read-only, needs <code>T3N_API_KEY</code>): <code>npx tsx state2.ts</code> lists the tenant, its contracts and balances; <code>step7_invoke.ts</code> replays the enclave scenario (spends credits).</li>
      <li>Every claim below links to the artifact it rests on; <code>/proof/&lt;file&gt;</code> serves the raw proofs read-only.</li>
    </ol>
  </section>

  <section class="card" id="claims">
    <h2>Proof table <span class="dim small">(${m.entries.length} claims)</span></h2>
    <table class="table">
      <thead><tr><th>Status</th><th>Claim</th><th>Evidence</th><th>How to reproduce</th></tr></thead>
      <tbody>${claimRows}</tbody>
    </table>
  </section>

  <section class="card" id="artifacts">
    <h2>Proof artifacts &amp; sha256 <span class="dim small">(hashed at page load; “pinned” = matches <code>proof/manifest.json</code>)</span></h2>
    <table class="table">
      <thead><tr><th>File</th><th class="num">Bytes</th><th>SHA-256</th><th>Pin</th></tr></thead>
      <tbody>${artifactRows}</tbody>
    </table>
  </section>

  <section class="card" id="wasm">
    <h2>Contract WASM</h2>
    ${wasmCard}
  </section>

  <section class="card" id="limits">
    <h2>Honest limits</h2>
    <ul class="limits">${limitsHtml}</ul>
  </section>
</main>
<footer>
  ${escapeHtml(m.product)} · proof pack generated ${escapeHtml(formatTime(now))} · contract <code>pausevault</code> 0.1.1 (id 1315) · no secrets in this repo.
</footer>
</body>
</html>`;
}
