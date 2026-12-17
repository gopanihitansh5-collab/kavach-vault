import { getClient } from "./t3.ts";
import { formatTokens, TenantClient, getNodeUrl } from "@terminal3/t3n-sdk";

const { t3n, tenantDid } = await getClient();
console.log("tenant:", tenantDid);
const bal = await t3n.getBalance();
console.log("balance:", formatTokens(bal.available));

const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid });
try {
  const me = await tenant.tenant.me();
  console.log("tenant.me:", JSON.stringify(me).slice(0, 500));
} catch (e: any) { console.log("me err:", e?.message); }

try {
  const list = await tenant.contracts.list();
  console.log("z-contracts:", JSON.stringify(list));
} catch (e: any) { console.log("contracts.list err:", e?.message); }

try {
  const det = await tenant.contracts.listDetailed({} as any);
  console.log("contracts detailed:", JSON.stringify(det).slice(0, 2000));
} catch (e: any) { console.log("listDetailed err:", e?.message); }

try {
  const orgs = await t3n.myOrgs();
  console.log("orgs:", orgs.map((d: any) => d.value ?? String(d)));
} catch (e: any) { console.log("orgs err:", e?.message); }
