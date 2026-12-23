import { getClient } from "./t3.ts";
import { formatTokens } from "@terminal3/t3n-sdk";

const { t3n } = await getClient();
const bal: any = await t3n.getBalance();
console.log("tenant available:", formatTokens(bal.available));
const doc: any = await t3n.getMemberDelegation();
const grants = doc.grants ?? [];
console.log("grants:", grants.length);
for (const g of grants) {
  console.log(" -", String(g.grantee).slice(-10), "→", String(g.contract_id).split(":").pop(), "::", g.function, "v" + (g.version_req ?? "*"));
}
console.log("discover_dids:", JSON.stringify(doc.discover_dids ?? []).slice(0, 300));
const uniq = new Set(grants.map((g: any) => g.grantee));
console.log("unique delegatees:", uniq.size);
if (doc.budget !== undefined) console.log("budget:", JSON.stringify(doc.budget));
