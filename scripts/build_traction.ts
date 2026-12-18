/**
 * Write proof/traction.json — the deterministic traction artifact (unique DIDs × checks × credits)
 * derived from proof/step7_contract_run.log + proof/onboarding_journal.json.
 *
 *   npm run traction        (or: npx tsx scripts/build_traction.ts)
 *
 * Re-run after a live run or an onboarding run, then update the sha256 pin in proof/manifest.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildTractionArtifact } from "../app/src/traction.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const artifact = buildTractionArtifact(repoRoot);
const outPath = path.join(repoRoot, "proof/traction.json");
fs.writeFileSync(outPath, `${JSON.stringify(artifact, null, 2)}\n`);
console.log(
  `proof/traction.json: unique DIDs active=${artifact.unique_dids.active} (provisioned ${artifact.unique_dids.provisioned}, ` +
    `user DIDs funded ${artifact.unique_dids.user_onboarded}), checks=${artifact.receipts.total} ` +
    `(${artifact.receipts.agent} agent + ${artifact.receipts.owner} owner), verdicts ` +
    `${artifact.receipts.allow}/${artifact.receipts.hold}/${artifact.receipts.block}, ` +
    `credits=${artifact.credits.total_consumed}`,
);
