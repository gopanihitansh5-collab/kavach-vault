import { getClient } from "./t3.ts";
import { formatTokens } from "@terminal3/t3n-sdk";

const { t3n, tenantDid } = await getClient();
console.log("tenant:", tenantDid);
const bal = await t3n.getBalance();
console.log("balance:", formatTokens(bal.available));
try {
  const orgs = await t3n.myOrgs();
  console.log("orgs:", orgs.map((d: any) => d.value ?? String(d)));
} catch (e: any) { console.log("orgs err:", e?.message); }
try {
  const c = await t3n.listContracts({ limit: 50 } as any);
  console.log("contracts:", JSON.stringify(c).slice(0, 2500));
} catch (e: any) { console.log("listContracts err:", e?.message); }
