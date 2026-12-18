/**
 * Household onboarding CLI — org-funded user DIDs.
 *
 *   npx tsx onboard_user.ts --did did:t3n:<40 hex> --label "Amma" --credits 3000
 *       → DRY RUN (default): validates, prints the exact two-call plan, no network, no credits.
 *
 *   npx tsx onboard_user.ts --did did:t3n:<40 hex> --label "Amma" --credits 3000 --live
 *       → runs addOrganisationMember(orgDid, userDid) then
 *         fundAgent(userDid, toBaseUnits(credits), { fromOrg: orgDid, note })
 *         and records each step in proof/onboarding_journal.json.
 *
 * Options: --org <did> (default T3N_ORG_DID from ~/.hermes/secrets/t3n_runtime.env),
 *          --source org|tenant (default org; tenant = fund from the admin's own balance, no fromOrg),
 *          --journal <path> (default proof/onboarding_journal.json), --note <text>,
 *          --did/--label repeatable (labels pair with --did by order).
 *
 * Live calls need credits on the source balance: the org starts at 0 and only a cluster operator
 * can top it up (see BLOCKERS.md). Nothing here prints secrets.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatTokens } from "@terminal3/t3n-sdk";
import {
  describePlan,
  emptyJournal,
  OnboardingError,
  planOnboarding,
  readJournal,
  runOnboarding,
  shortDid,
  summariseJournal,
  writeJournal,
  type FundingSource,
  type OnboardRequest,
  type OrgAdminClient,
} from "./app/src/onboarding.ts";
import { RECORDED_IDENTITIES } from "./app/src/traction.ts";

const REPO_ROOT = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME_ENV = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";

const argv = process.argv.slice(2);
function flag(name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") ? argv[i + 1] : undefined;
}
function flags(name: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}` && argv[i + 1] !== undefined) out.push(argv[i + 1]);
  }
  return out;
}
function usage(exitCode = 1): never {
  console.log(
    [
      "usage: npx tsx onboard_user.ts --did <did:t3n:40hex> [--label <name>] [--credits 3000] [--live]",
      "         [--org <org did>] [--source org|tenant] [--journal proof/onboarding_journal.json] [--note <text>]",
      "  default is a DRY RUN: prints the plan, makes no network calls.",
    ].join("\n"),
  );
  process.exit(exitCode);
}

function runtimeOrg(): string | undefined {
  if (!fs.existsSync(RUNTIME_ENV)) return undefined;
  for (const line of fs.readFileSync(RUNTIME_ENV, "utf8").split("\n")) {
    const m = line.match(/^T3N_ORG_DID=(.+)$/);
    if (m) return m[1].trim();
  }
  return undefined;
}

const live = argv.includes("--live");
const dids = flags("did");
if (dids.length === 0) usage();

const labels = flags("label");
const credits = Number(flag("credits") ?? "3000");
const source = (flag("source") ?? "org") as FundingSource;
if (source !== "org" && source !== "tenant") usage();
const note = flag("note") ?? "Kavach household onboarding credit";
const orgDid = flag("org") ?? runtimeOrg() ?? RECORDED_IDENTITIES.org.did;

const journalFile = path.resolve(REPO_ROOT, flag("journal") ?? "proof/onboarding_journal.json");

const requests: OnboardRequest[] = dids.map((did, i) => ({
  userDid: did,
  label: labels[i] ?? (dids.length === 1 ? "household" : `household-${i + 1}`),
  credits,
}));

const existing = readJournal(journalFile);
const journal = existing ?? emptyJournal(orgDid, new Date().toISOString());
const before = summariseJournal(journal);

console.log(`Pause household onboarding — ${live ? "LIVE" : "DRY RUN"}`);
console.log(`org:     ${shortDid(journal.org)} (${journal.org})`);
console.log(`journal: ${path.relative(REPO_ROOT, journalFile)} — ${before.total} entry(ies), ${before.funded} funded, ${before.funded_credits} credits`);
console.log(`source:  ${source === "org" ? "organisation balance (fundAgent fromOrg)" : "admin tenant balance (no fromOrg)"}${live ? "" : " — no network calls"} `);

try {
  for (const req of requests) {
    const plan = planOnboarding(req, journal.org, { source, note });
    const known = journal.users.find((u) => u.userDid === planRequestDid(plan[0]));
    console.log(`\n${shortDid(planRequestDid(plan[0]))} (${req.label ?? "household"}, ${credits} credits):`);
    if (known?.funded) {
      console.log("  already funded in the journal — will be skipped");
      continue;
    }
    for (const line of describePlan(plan)) console.log(`  ${line}`);
  }
} catch (err) {
  if (err instanceof OnboardingError) {
    console.error(`\nerror [${err.code}]: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

if (!live) {
  console.log("\nDry run complete — 0 network calls, 0 credits spent. Re-run with --live after a top-up (BLOCKERS.md).");
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Live path
// ---------------------------------------------------------------------------

const { getClient } = await import("./t3.ts");
const { t3n } = await getClient();

const result = await runOnboarding(t3n as unknown as OrgAdminClient, {
  orgDid: journal.org,
  requests,
  journal: existing ?? undefined,
  source,
  note,
});

writeJournal(journalFile, result.journal);
console.log("");
for (const ev of result.events) {
  console.log(`${ev.ok ? "✓" : "✗"} ${shortDid(ev.userDid)} ${ev.call} — ${ev.detail}`);
}

const after = summariseJournal(result.journal);
console.log(
  `\njournal: ${after.funded} funded / ${after.total} entries, ${after.funded_credits} credits recorded` +
    (result.skipped.length ? `, skipped ${result.skipped.length} already-funded` : ""),
);

try {
  const bal: unknown = await t3n.getBalance();
  const b = bal as { available?: number };
  if (typeof b?.available === "number") console.log(`tenant balance available: ${formatTokens(b.available)}`);
} catch {
  // balance display is best-effort; the journal is the record
}

if (result.failed.length > 0) {
  console.error(`\n${result.failed.length} onboarding step(s) failed — see the journal; re-run after fixing the cause.`);
  process.exit(1);
}
console.log("onboarding complete");

function planRequestDid(step: { args: Record<string, unknown> }): string {
  return String(step.args.userDid ?? step.args.agentDid ?? "");
}
