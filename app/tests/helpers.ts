import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ManualClock } from "../src/clock.ts";
import { MockVaultWorld } from "../src/mockVault.ts";
import { MockVaultWorld as _W } from "../src/mockVault.ts";
import { VaultError, type Policy, type VaultFunction } from "../src/types.ts";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const fixturesDir = path.join(repoRoot, "app/tests/fixtures");

export function loadDemoPolicy(): Policy {
  return JSON.parse(fs.readFileSync(path.join(repoRoot, "contract/examples/policy.json"), "utf8")) as Policy;
}

export interface ScenarioStep {
  call: VaultFunction;
  caller: "owner" | "agent";
  now: number;
  input?: unknown;
}

export interface ScenarioOutcome {
  ok: boolean;
  result?: unknown;
  error?: { code: string; message: string };
}

/** Run a scenario against a fresh MockVaultWorld, returning the same `{ok, result|error}` shape as the Rust simulator. */
export async function runScenarioOnMock(steps: ScenarioStep[]): Promise<ScenarioOutcome[]> {
  const clock = new ManualClock(0);
  const world: _W = new MockVaultWorld({ clock: clock.now });
  const owner = world.owner();
  const agent = world.agent();
  const out: ScenarioOutcome[] = [];
  for (const step of steps) {
    clock.set(step.now);
    const invoker = step.caller === "agent" ? agent : owner;
    try {
      const result = await invoker.invoke(step.call, step.input ?? {});
      out.push({ ok: true, result });
    } catch (e) {
      if (e instanceof VaultError) out.push({ ok: false, error: { code: e.code, message: e.message } });
      else throw e;
    }
  }
  return out;
}

export function readFixture<T = unknown>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, name), "utf8")) as T;
}
