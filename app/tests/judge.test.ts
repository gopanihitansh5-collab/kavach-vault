import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { ManualClock } from "../src/clock.ts";
import { buildDemoApp, createDemoServer } from "../src/demoServer.ts";
import {
  buildJudgeModel,
  loadProofManifest,
  renderJudgeHtml,
  WASM_ARTIFACT,
  type VerifyRecord,
} from "../src/judge.ts";
import { loadDemoPolicy, repoRoot } from "./helpers.ts";

const T0 = 1_797_600_000;

test("proof manifest: entries are complete, evidence exists, statuses are honest", () => {
  const manifest = loadProofManifest(repoRoot);
  assert.ok(manifest.entries.length >= 10, `expected >= 10 proof entries, got ${manifest.entries.length}`);
  assert.ok(manifest.limits.length >= 3);

  const ids = new Set<string>();
  for (const entry of manifest.entries) {
    assert.ok(entry.id && !ids.has(entry.id), `duplicate or empty entry id ${entry.id}`);
    ids.add(entry.id);
    assert.ok(["live", "verified", "pending"].includes(entry.status), `bad status on ${entry.id}`);
    assert.ok(entry.claim.length > 30, `claim too short on ${entry.id}`);
    assert.ok(entry.detail.length > 30, `detail too short on ${entry.id}`);
    assert.ok(entry.reproduce.length > 5, `no reproduce command on ${entry.id}`);
    assert.ok(entry.evidence.length > 0, `no evidence on ${entry.id}`);
    for (const rel of entry.evidence) {
      assert.ok(fs.existsSync(path.join(repoRoot, rel)), `evidence file missing for ${entry.id}: ${rel}`);
    }
  }

  assert.ok(manifest.entries.some((e) => e.status === "live"), "should have live testnet evidence");
  assert.ok(manifest.entries.some((e) => e.status === "verified"), "should have offline-verified evidence");
  assert.ok(manifest.entries.some((e) => e.status === "pending"), "should label pending proofs honestly");

  // Every pinned artifact except the uncommitted WASM build must exist and be pinned to a 64-hex digest.
  for (const [rel, digest] of Object.entries(manifest.pinned)) {
    assert.match(digest, /^[0-9a-f]{64}$/, `pin for ${rel} is not a sha256`);
    if (rel !== WASM_ARTIFACT) {
      assert.ok(fs.existsSync(path.join(repoRoot, rel)), `pinned artifact missing: ${rel}`);
    }
  }
  assert.ok(Object.keys(manifest.pinned).length >= 7);
});

test("judge model: artifact hashes are recomputed and match the manifest pins", () => {
  const model = buildJudgeModel(repoRoot, () => T0);
  assert.equal(model.product, "Pause — Kavach Family Vault");
  assert.equal(model.counts.total, model.manifest.entries.length);
  assert.equal(model.counts.live + model.counts.verified + model.counts.pending, model.counts.total);

  const pinnedArtifacts = model.artifacts.filter((a) => a.pinned !== null);
  assert.ok(pinnedArtifacts.length >= 7);
  for (const a of pinnedArtifacts) {
    // The WASM is a local build artifact (gitignored): absent on clean checkouts and CI.
    // Its pinned digest is still asserted below via model.wasm.pinned.
    if (a.path === WASM_ARTIFACT && !a.exists) continue;
    assert.match(a.sha256 ?? "", /^[0-9a-f]{64}$/);
    assert.equal(a.exists, true, `${a.path} should exist`);
    assert.equal(a.pinned_match, true, `${a.path} sha256 should match the manifest pin`);
  }

  // Proof logs are listed as artifacts even though they are not all pinned.
  assert.ok(model.artifacts.some((a) => a.path === "proof/step7_contract_run.log"));

  // WASM section mirrors the pinned digest; absent on machines that did not build the contract.
  assert.equal(model.wasm.pinned, model.manifest.pinned[WASM_ARTIFACT]);
  if (model.wasm.exists) {
    assert.equal(model.wasm.match, true, "local WASM should match the recorded build digest");
  }
});

test("demo server serves /judge, /api/judge and the raw proof files safely", async () => {
  const clock = new ManualClock(T0);
  const policy = loadDemoPolicy();
  const { app } = await buildDemoApp({ policy, clock, notify: false });
  const server = createDemoServer(app, { demoPolicy: policy, clock: clock.now });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // Dashboard links to the judge page.
    const dash = await (await fetch(`${base}/`)).text();
    assert.match(dash, /href="\/judge"/);

    // Judge page renders claims, verify section, artifacts and honest limits.
    const judgeRes = await fetch(`${base}/judge`);
    assert.equal(judgeRes.status, 200);
    assert.match(judgeRes.headers.get("content-type") ?? "", /text\/html/);
    const html = await judgeRes.text();
    assert.match(html, /Everything is real/);
    assert.match(html, /One-command verification/);
    assert.match(html, /Proof table/);
    assert.match(html, /Honest limits/);
    assert.match(html, /href="\/proof\/step7_contract_run\.log"/);
    assert.match(html, /live on testnet/);
    assert.match(html, /pending credits/);
    assert.match(html, /href="\/"/);

    // /api/judge returns the same model as JSON with recomputed hashes.
    const api = (await (await fetch(`${base}/api/judge`)).json()) as any;
    assert.equal(api.product, "Pause — Kavach Family Vault");
    assert.equal(api.manifest.entries.length, api.counts.total);
    assert.ok(Array.isArray(api.artifacts) && api.artifacts.length >= 7);
    const logArtifact = api.artifacts.find((a: any) => a.path === "proof/step7_contract_run.log");
    assert.ok(logArtifact && logArtifact.exists && /^[0-9a-f]{64}$/.test(logArtifact.sha256));

    // Raw proof files are served read-only.
    const logRes = await fetch(`${base}/proof/step7_contract_run.log`);
    assert.equal(logRes.status, 200);
    assert.match(logRes.headers.get("content-type") ?? "", /text\/plain/);
    assert.match(await logRes.text(), /pausevault/);

    const manifestRes = await fetch(`${base}/proof/manifest.json`);
    assert.equal(manifestRes.status, 200);
    assert.equal(((await manifestRes.json()) as any).product, "Pause — Kavach Family Vault");

    // Path traversal, dotfiles, disallowed extensions and unknown files are refused.
    for (const bad of [
      "/proof/..%2Fpackage.json",
      "/proof/%2e%2e%2fpackage.json",
      "/proof/..%5Cpackage.json",
      "/proof/.secret",
      "/proof/package.json",
      "/proof/step7_contract_run.txt",
      "/proof/nope.log",
    ]) {
      const res = await fetch(`${base}${bad}`);
      assert.equal(res.status, 404, `${bad} should be 404, got ${res.status}`);
    }
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("judge renderer: missing verify record hints at ./verify.sh, records render check statuses", () => {
  const base = buildJudgeModel(repoRoot, () => T0);
  const noVerify = renderJudgeHtml({ ...base, verify: null });
  assert.match(noVerify, /NO VERIFY RUN RECORDED/);
  assert.match(noVerify, /\.\/verify\.sh/);

  const record: VerifyRecord = {
    started_at: "2026-12-18T00:00:00.000Z",
    finished_at: "2026-12-18T00:00:12.000Z",
    duration_s: 12,
    ok: false,
    environment: { node: "v26.12.1", cargo: "cargo 1.100.1" },
    checks: [
      { id: "ts-tests", name: "TypeScript test suite", cmd: "npm test", status: "pass", seconds: 1.5, summary: "31 passed, 0 failed", exit_code: 0 },
      { id: "rust-ts-parity", name: "Rust ↔ TS parity", cmd: "cargo run --example simulate", status: "diff", seconds: 0.4, summary: "differs from committed fixture", exit_code: 0 },
      { id: "wasm-digest", name: "Contract WASM digest", cmd: "sha256", status: "skip", seconds: 0, summary: "not built here", exit_code: null },
      { id: "pinned-artifacts", name: "Pinned artifacts", cmd: "sha256 pins", status: "fail", seconds: 0.1, summary: "1 mismatched", exit_code: null },
    ],
  };
  const html = renderJudgeHtml({ ...base, verify: record });
  assert.match(html, /VERIFY: FAILED/);
  assert.match(html, /31 passed, 0 failed/);
  assert.match(html, /✓ pass/);
  assert.match(html, /! diff/);
  assert.match(html, /– skip/);
  assert.match(html, /✗ fail/);
  assert.match(html, /cargo 1\.100\.1/);
  assert.match(html, /2026-12-18T00:00:00\.000Z/);
});
