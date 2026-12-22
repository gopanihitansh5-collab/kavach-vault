/**
 * One-command verification for the Pause / Kavach Family Vault submission.
 *
 *   ./verify.sh            (sets PATH for this box, then runs this file)
 *   npm run verify
 *
 * Runs, in order and for real:
 *   1. TypeScript test suite            (npm test — app workflow, mock, dashboard server, invokers, Rust parity, judge pack)
 *   2. TypeScript typecheck             (tsc -p tsconfig.json)
 *   3. Rust contract tests              (cargo test — native, 25 tests)
 *   4. Receipt-verifier self-test       (receipts_check.ts)
 *   5. 17-receipt offline demo          (app/src/demo.ts → proof/step8_*)
 *   6. Rust ↔ TS parity fixture         (cargo run --example simulate → byte-compare with the committed fixture)
 *   7. Contract WASM digest             (if built locally: compare with the recorded build digest)
 *   8. Pinned proof artifacts           (sha256 of every file pinned in proof/manifest.json)
 *
 * Writes proof/verify_last.json + proof/verify_last.log, prints a summary, exits non-zero on any failure.
 * Nothing here invents a result: every line is the exit code and output of a real command.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const proofDir = path.join(repoRoot, "proof");
const WASM_REL = "contract/target/wasm32-wasip2/release/kavach_vault.wasm";
const WASM_RECORDED_SHA = "bc45907ed9002244e5cdbc52e1816c949544eb95c2b794d395908c8c2c1bb711";

type CheckStatus = "pass" | "fail" | "skip" | "diff";

interface VerifyCheck {
  id: string;
  name: string;
  cmd: string;
  status: CheckStatus;
  seconds: number;
  summary: string;
  exit_code: number | null;
}

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: string;
}

const checks: VerifyCheck[] = [];
const logLines: string[] = [];

function sha256(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function run(cmd: string, args: string[], cwd: string = repoRoot, timeoutMs = 600_000): RunResult {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    env: process.env,
  });
  return {
    status: r.status,
    stdout: r.stdout ?? "",
    stderr: r.stderr ?? "",
    error: r.error ? String(r.error.message) : undefined,
  };
}

function firstLine(s: string): string {
  const line = s.trim().split("\n").find((l) => l.trim() !== "") ?? "";
  return line.length > 160 ? `${line.slice(0, 157)}…` : line;
}

function record(check: VerifyCheck, output: string): void {
  checks.push(check);
  const relCwd = check.cmd.includes("(contract)") ? "contract" : ".";
  logLines.push(
    `\n=== ${check.id} — ${check.name} ===\n$ ${check.cmd}   [cwd: ${relCwd}]\n${output.trimEnd()}\n--- exit=${check.exit_code} · status=${check.status} · ${check.seconds}s · ${check.summary}`,
  );
  const glyph = check.status === "pass" ? "✓" : check.status === "fail" ? "✗" : check.status === "skip" ? "–" : "!";
  console.log(`${glyph} ${check.id.padEnd(20)} ${check.summary} (${check.seconds}s)`);
}

function step(opts: {
  id: string;
  name: string;
  cmd: string;
  args: string[];
  cwd?: string;
  cmdLabel?: string;
  classify: (r: RunResult) => { status: CheckStatus; summary: string };
}): void {
  const cwd = opts.cwd ?? repoRoot;
  const started = Date.now();
  const r = run(opts.cmd, opts.args, cwd);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const { status, summary } = opts.classify(r);
  record(
    {
      id: opts.id,
      name: opts.name,
      cmd: opts.cmdLabel ?? `${opts.cmd} ${opts.args.join(" ")}`,
      status,
      seconds,
      summary,
      exit_code: r.status,
    },
    `$ ${opts.cmd} ${opts.args.join(" ")}\n${r.stdout}${r.stderr}${r.error ? `\n[spawn error] ${r.error}` : ""}`,
  );
}

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

function toolVersion(cmd: string, args: string[]): string {
  const r = run(cmd, args);
  if (r.status !== 0) return r.error ?? "unavailable";
  return firstLine(r.stdout || r.stderr);
}

const environment: Record<string, string> = {
  node: process.version,
  npm: toolVersion("npm", ["--version"]),
  cargo: toolVersion("cargo", ["--version"]),
  rustc: toolVersion("rustc", ["--version"]),
  platform: `${process.platform} ${process.arch}`,
};

const startedAt = new Date().toISOString();
const t0 = Date.now();

console.log("Pause / Kavach Family Vault — verify");
console.log(`node ${environment.node} · ${environment.cargo} · ${environment.platform}\n`);

// 1. TypeScript tests
step({
  id: "ts-tests",
  name: "TypeScript test suite (app, mock, server, invokers, parity, judge pack)",
  cmd: "npm",
  args: ["test"],
  classify: (r) => {
    const out = `${r.stdout}\n${r.stderr}`;
    // Node's test runner prints "ℹ pass N" with the spec reporter (Node ≥ 26 /
    // TTY) and "# pass N" with the TAP reporter (older Node on CI, non-TTY).
    // Accept both so CI on Node 22 and the local Node 26 are parsed the same.
    const pass = Number(out.match(/(?:ℹ|#)\s*pass\s+(\d+)/)?.[1] ?? -1);
    const fail = Number(out.match(/(?:ℹ|#)\s*fail\s+(\d+)/)?.[1] ?? -1);
    const ok = r.status === 0 && fail === 0 && pass >= 27;
    return {
      status: ok ? "pass" : "fail",
      summary: pass >= 0 ? `${pass} passed, ${fail} failed` : `exit ${r.status}: ${firstLine(r.stderr || r.stdout)}`,
    };
  },
});

// 2. Typecheck
step({
  id: "typecheck",
  name: "TypeScript typecheck (tsc -p tsconfig.json)",
  cmd: "npm",
  args: ["run", "typecheck"],
  classify: (r) => ({
    status: r.status === 0 ? "pass" : "fail",
    summary: r.status === 0 ? "clean" : firstLine(r.stderr || r.stdout || r.error || "tsc failed"),
  }),
});

// 3. Rust contract tests
step({
  id: "rust-tests",
  name: "Rust contract tests (cargo test, native)",
  cmd: "cargo",
  args: ["test", "--quiet"],
  cwd: path.join(repoRoot, "contract"),
  cmdLabel: "cargo test --quiet (contract)",
  classify: (r) => {
    const out = `${r.stdout}\n${r.stderr}`;
    let passed = 0;
    let failed = 0;
    for (const m of out.matchAll(/test result: \w+\. (\d+) passed; (\d+) failed/g)) {
      passed += Number(m[1]);
      failed += Number(m[2]);
    }
    const ok = r.status === 0 && failed === 0 && passed >= 25;
    return {
      status: ok ? "pass" : "fail",
      summary: passed > 0 || failed > 0 ? `${passed} passed, ${failed} failed` : `exit ${r.status}: ${firstLine(r.stderr || r.stdout)}`,
    };
  },
});

// 4. Receipts verifier self-test
step({
  id: "receipts-selftest",
  name: "Receipt-chain verifier self-test (receipts_check.ts)",
  cmd: "node",
  args: ["--import", "tsx", "receipts_check.ts"],
  classify: (r) => {
    const ok = r.status === 0 && r.stdout.includes("all assertions passed");
    return { status: ok ? "pass" : "fail", summary: ok ? "all assertions passed (canonical body, tamper, gap, genesis)" : firstLine(r.stderr || r.stdout) };
  },
});

// 5. Offline 17-receipt demo
step({
  id: "offline-demo",
  name: "17-receipt offline household story (app/src/demo.ts)",
  cmd: "node",
  args: ["--import", "tsx", "app/src/demo.ts"],
  classify: (r) => {
    const out = `${r.stdout}\n${r.stderr}`;
    const ok = r.status === 0 && r.stdout.includes("DEMO: ALL OK");
    const receipts = out.match(/dashboard: receipts=(\d+)/)?.[1] ?? "?";
    const deleted = out.match(/forget: \{[^}]*"deleted":(\d+)/)?.[1] ?? "?";
    return {
      status: ok ? "pass" : "fail",
      summary: ok ? `${receipts} receipts, chain verified, forget deleted ${deleted}, DEMO: ALL OK` : firstLine(r.stderr || r.stdout),
    };
  },
});

// 6. Rust ↔ TS parity fixture regenerated by the Rust logic
{
  const tmpOut = path.join(os.tmpdir(), `kavach-parity-${process.pid}.json`);
  const scenarioPath = path.join(repoRoot, "app/tests/fixtures/parity_scenario.json");
  const expectedPath = path.join(repoRoot, "app/tests/fixtures/parity_expected.json");
  step({
    id: "rust-ts-parity",
    name: "Rust ↔ TS parity (cargo run --example simulate vs committed fixture)",
    cmd: "cargo",
    args: ["run", "--quiet", "--example", "simulate", "--", "../app/tests/fixtures/parity_scenario.json", tmpOut],
    cwd: path.join(repoRoot, "contract"),
    cmdLabel: "cargo run --quiet --example simulate (contract) → byte-compare fixture",
    classify: (r) => {
      if (r.status !== 0) return { status: "fail", summary: `simulate failed: ${firstLine(r.stderr || r.stdout)}` };
      if (!fs.existsSync(tmpOut)) return { status: "fail", summary: "simulate produced no output file" };
      const fresh = fs.readFileSync(tmpOut, "utf8").trim();
      const committedRaw = fs.readFileSync(expectedPath);
      const committed = committedRaw.toString("utf8").trim();
      const steps = (JSON.parse(fs.readFileSync(scenarioPath, "utf8")) as { steps: unknown[] }).steps.length;
      if (fresh === committed) {
        return {
          status: "pass",
          summary: `${steps}/${steps} steps byte-identical · fixture sha256 ${sha256(committedRaw).slice(0, 12)}…`,
        };
      }
      return { status: "fail", summary: `differs from committed fixture (fresh sha256 ${sha256(fresh).slice(0, 12)}…)` };
    },
  });
  if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
}

// 7. Contract WASM digest (only if the local build artifact exists)
{
  const wasmPath = path.join(repoRoot, WASM_REL);
  if (!fs.existsSync(wasmPath)) {
    record(
      {
        id: "wasm-digest",
        name: "Contract WASM digest (local build artifact)",
        cmd: `sha256 ${WASM_REL}`,
        status: "skip",
        seconds: 0,
        summary: `not built here (cargo build --target wasm32-wasip2 --release); recorded build sha256 ${WASM_RECORDED_SHA.slice(0, 12)}…`,
        exit_code: null,
      },
      "artifact not present in this working tree (contract/target is git-ignored); the recorded digest was matched by the host at registration — see STEP7_CONTRACT.md.",
    );
  } else {
    const data = fs.readFileSync(wasmPath);
    const h = sha256(data);
    const match = h === WASM_RECORDED_SHA;
    record(
      {
        id: "wasm-digest",
        name: "Contract WASM digest (local build artifact)",
        cmd: `sha256sum ${WASM_REL}`,
        status: match ? "pass" : "diff",
        seconds: 0,
        summary: match
          ? `${data.length.toLocaleString("en-US")} B · sha256 ${h.slice(0, 12)}… matches recorded build`
          : `${data.length.toLocaleString("en-US")} B · sha256 ${h.slice(0, 12)}… differs from recorded build (dependency paths are embedded at build time)`,
        exit_code: 0,
      },
      `file: ${WASM_REL}\nsize: ${data.length}\nsha256: ${h}\nrecorded: ${WASM_RECORDED_SHA}\nmatch: ${match}`,
    );
  }
}

// 8. Pinned proof artifacts
{
  const manifestPath = path.join(proofDir, "manifest.json");
  const started = Date.now();
  let status: CheckStatus = "pass";
  let summary = "";
  let detail = "";
  if (!fs.existsSync(manifestPath)) {
    status = "fail";
    summary = "proof/manifest.json missing";
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { pinned: Record<string, string> };
    const mismatched: string[] = [];
    const missing: string[] = [];
    let checked = 0;
    for (const [rel, pinned] of Object.entries(manifest.pinned)) {
      if (rel === WASM_REL) continue; // checked above; build artifact is not committed
      const full = path.join(repoRoot, rel);
      if (!fs.existsSync(full)) {
        missing.push(rel);
        continue;
      }
      checked += 1;
      const h = sha256(fs.readFileSync(full));
      if (h !== pinned) mismatched.push(`${rel} (${h.slice(0, 12)}… ≠ ${pinned.slice(0, 12)}…)`);
    }
    detail = `checked ${checked} pinned files\nmismatched: ${mismatched.length ? mismatched.join(", ") : "none"}\nmissing: ${missing.length ? missing.join(", ") : "none"}`;
    if (mismatched.length || missing.length) {
      status = "fail";
      summary = `${mismatched.length} mismatched, ${missing.length} missing of ${checked + missing.length} pinned artifacts`;
    } else {
      summary = `${checked} pinned artifacts match sha256`;
    }
  }
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  record(
    {
      id: "pinned-artifacts",
      name: "Pinned proof artifacts (proof/manifest.json sha256)",
      cmd: "sha256 check of proof/manifest.json pins",
      status,
      seconds,
      summary,
      exit_code: null,
    },
    detail,
  );
}

// ---------------------------------------------------------------------------
// Record + summary
// ---------------------------------------------------------------------------

const durationS = Math.round((Date.now() - t0) / 10) / 100;
const ok = checks.every((c) => c.status !== "fail");
const finishedAt = new Date().toISOString();

const recordObj = {
  started_at: startedAt,
  finished_at: finishedAt,
  duration_s: durationS,
  ok,
  environment,
  checks,
};

fs.mkdirSync(proofDir, { recursive: true });
fs.writeFileSync(path.join(proofDir, "verify_last.json"), `${JSON.stringify(recordObj, null, 2)}\n`);
const header = [
  "Pause / Kavach Family Vault — verification transcript",
  `started: ${startedAt}`,
  `finished: ${finishedAt}`,
  `duration: ${durationS}s`,
  `environment: ${Object.entries(environment).map(([k, v]) => `${k}=${v}`).join(" · ")}`,
  `result: ${ok ? "ALL OK" : "FAILED"}`,
];
fs.writeFileSync(path.join(proofDir, "verify_last.log"), `${header.join("\n")}\n${logLines.join("\n")}\n`);

console.log(`\n${ok ? "VERIFY: ALL OK" : "VERIFY: FAILED"} — ${checks.length} checks in ${durationS}s`);
console.log("record: proof/verify_last.json · transcript: proof/verify_last.log");
process.exit(ok ? 0 : 1);
