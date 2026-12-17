import fs from "node:fs";
import { getClient } from "./t3.ts";
import { formatTokens, toBaseUnits } from "@terminal3/t3n-sdk";

// usage: npx tsx fund_agent.ts <credits>
const credits = Number(process.argv[2] ?? "0");
if (!Number.isFinite(credits) || credits <= 0) {
  console.log("usage: npx tsx fund_agent.ts <credits>");
  process.exit(1);
}
const rt: Record<string, string> = {};
for (const l of fs.readFileSync("/home/ubuntu/.hermes/secrets/t3n_runtime.env", "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) rt[m[1]] = m[2];
}
const { t3n } = await getClient();
const before: any = await t3n.getBalance();
const seq: any = await t3n.fundAgent(rt.T3N_AGENT_DID, toBaseUnits(credits), {
  note: "KavachVault 0.1.1 agent operating credit",
});
const after: any = await t3n.getBalance();
console.log(
  `funded agent ${credits} credits (seq ${seq.seqNo ?? JSON.stringify(seq)}); tenant balance ${formatTokens(before.available)} → ${formatTokens(after.available)}`,
);
