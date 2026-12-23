#!/usr/bin/env node
// Build llms-full.txt — one flat context file for AI-assisted judges.
// Concatenates the documents a reviewer needs, in reading order, from the repo as-is.
// No network, no dependencies. Re-run after editing any source doc: npm run llms
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  ["README.md", "Project README"],
  ["SUBMISSION.md", "DoraHacks BUIDL writeup (draft until submission day)"],
  ["JUDGE.md", "Judge guide + everything-is-real proof table"],
  ["ONBOARDING.md", "T3N onboarding record (identities, delegation, invoke proof)"],
  ["STEP7_CONTRACT.md", "KavachVault 0.1.1 live contract proof (17 receipts)"],
  ["STEP8_APP.md", "Kavach Voice app integration proof (offline + live smoke)"],
  ["STEP9_ONBOARDING.md", "Household onboarding (user DIDs) + traction dashboard"],
  ["STEP10_HOUSEHOLD2.md", "Second household agent DID live proof (5 receipts)"],
  ["STEP11_ONBOARDING_ATTEMPT.md", "Live user-DID onboarding attempt (refused: wallet-only DID is not a registered user)"],
  ["STEP12_HOUSEHOLD3.md", "Third household agent DID live proof (9 receipts, teen-allowance policy)"],
  ["STEP13_HOUSEHOLD4.md", "Fourth household agent DID live proof (11 receipts, student budget, 60 s hold TTL)"],
  ["STEP14_HOUSEHOLD5.md", "Fifth household agent DID live proof (12 receipts, elder scam-shield policy)"],
  ["STEP15_HOUSEHOLD6.md", "Sixth household — shared family vault, TWO agents (15 receipts, one policy + one ledger)"],
  ["STEP16_HOUSEHOLD7.md", "Seventh household — Nani's care pot, TWO agents, 60 s hold TTL (18 receipts, minted hold id hold-1)"],
  ["STEP17_HOUSEHOLD8.md", "Eighth household — the renovation pot, ONE agent, 60 s hold TTL (17 receipts, expired-hold owner approval refused)"],
  ["STEP18_HOUSEHOLD9.md", "Ninth household — Papa's pension pot, ONE agent, first INR policy, 60 s hold TTL (18 receipts)"],
  ["STEP19_HOUSEHOLD10.md", "Tenth household — Léa's travel pot, ONE agent, first EUR policy, first live mid-run set-policy tightening (20 receipts)"],
  ["STEP20_HOUSEHOLD11.md", "Eleventh household — Sam's campus pot, ONE agent, first USD policy, first live mid-run set-policy loosening (19 receipts)"],
  ["STEP21_HOUSEHOLD12.md", "Twelfth household — Anya's share-house pot, ONE agent, first AUD policy, first policy with NO merchant allowlist, first live boundary proofs at every amount line (22 receipts)"],
  ["STEP22_HOUSEHOLD13.md", "Thirteenth household — Kiran's workshop pot, ONE agent, first CAD policy, first live default 86,400 s hold TTL, first hold-limit tightening that invalidates a pending hold, first daily-cap boundary pair (22 receipts)"],
  ["STEP23_HOUSEHOLD14.md", "Fourteenth household — Yuki's Tokyo allowance, ONE agent, first JPY policy, first live policy with NO daily_limit, first live invalid-policy rejections at set-policy, first 60 s MIN hold TTL boundary (27 receipts)"],
  ["STEP24_HOUSEHOLD15.md", "Fifteenth household — Wei's Singapore allowance, ONE agent, first SGD policy, first live APPROVAL-ONLY policy (auto_approve_cents 0 — empty auto band), first live proof the guardian's own payment is held, exact S$300.00 monthly-cap boundary pair (23 receipts)"],
  ["STEP25_HOUSEHOLD16.md", "Sixteenth household — Marco's Zurich apprenticeship pot, ONE agent, first CHF policy, first live policy with an EMPTY HOLD BAND (auto_approve_cents == hold_limit_cents == CHF 50.00 — zero HOLD receipts), first deny-wins-over-allow proof, first 7-day MAX hold TTL boundary, exact CHF 100.00 monthly-cap boundary pair (15 receipts)"],
  ["STEP26_HOUSEHOLD17.md", "Seventeenth household — Aisha's Dubai study pot, ONE agent, first AED policy (10th currency), first live TIGHTEST LEGAL POT (hold_limit_cents == monthly_limit_cents == AED 500.00), first live auto-band ALLOW that clears a pending hold, exact remaining-room boundary pair (16 receipts)"],
  ["STEP27_HOUSEHOLD18.md", "Eighteenth household — Tama's Auckland flat pot, ONE agent, first NZD policy (11th currency), first live ONE-PAYMENT POT (auto == hold == monthly == NZ$20.00), first daily_limit 1, monthly-wins-over-daily rule order, first mid-month monthly-limit raise (2,000 → 4,000, no forget) + daily loosening (1 → 2) (14 receipts)"],
  ["contract/README.md", "Contract crate README"],
  ["app/README.md", "App layer README"],
  ["demo/README.md", "Demo video scene → source table"],
  ["proof/manifest.json", "Machine-readable proof table + pinned sha256s"],
  ["proof/verify_last.json", "Last ./verify.sh run"],
];

const parts = [];
const missing = [];
for (const [rel, title] of files) {
  const path = resolve(root, rel);
  if (!existsSync(path)) {
    missing.push(rel);
    continue;
  }
  const body = readFileSync(path, "utf8").trimEnd();
  parts.push(`\n\n${"=".repeat(80)}\n## ${title} — ${rel}\n${"=".repeat(80)}\n\n${body}`);
}

const header = `# Pause — Kavach Family Vault · llms-full.txt
One-file context for AI-assisted judges. Generated $(date -u +%Y-%m-%d) by scripts/build_llms.mjs
from the repository files listed below; do not edit by hand.
Product: a family payment policy sealed inside a T3N enclave — the payment agent can only ask
check-payment and gets ALLOW | HOLD | BLOCK + reason codes + a hash-chained receipt.
Start with JUDGE.md for the proof table; run ./verify.sh to recompute every pinned hash.
Sections: ${files.map(([f]) => f).join(" · ")}`;

// Deterministic timestamp: use the date embedded in proof/verify_last.json when present so the
// output only changes when the sources change.
let stamp = "undated";
try {
  const last = JSON.parse(readFileSync(resolve(root, "proof/verify_last.json"), "utf8"));
  if (last && typeof last.finished_at === "string") stamp = last.finished_at;
} catch {}
const head = header.replace("$(date -u +%Y-%m-%d)", stamp.slice(0, 10)) + `\nLast verify run: ${stamp}\n`;

const out = head + parts.join("") + "\n";
writeFileSync(resolve(root, "llms-full.txt"), out);
console.log(`llms-full.txt: ${files.length - missing.length} sections, ${out.length} chars` + (missing.length ? ` (missing: ${missing.join(", ")})` : ""));
