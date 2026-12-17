import { getClient } from "./t3.ts";
import { formatTokens, TenantClient, getNodeUrl } from "@terminal3/t3n-sdk";

const { t3n, tenantDid } = await getClient();
const bal = await t3n.getBalance();
console.log("tenant balance available:", formatTokens(bal.available), "reserved:", formatTokens(bal.reserved ?? 0));
console.log("credit_exhausted:", bal.credit_exhausted);
try {
  const usage: any = await t3n.getUsage({ limit: 12 });
  console.log("usage entries:", (usage.entries ?? []).length);
  for (const e of usage.entries ?? []) {
    console.log("usage:", e.seq_no, e.kind, e.direction, formatTokens(e.amount), JSON.stringify(e.reason ?? null), e.note ?? "");
  }
} catch (e: any) {
  console.log("usage err:", String(e?.message ?? e).slice(0, 400));
}
const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid });
try {
  console.log("contracts:", JSON.stringify(await tenant.contracts.list()));
} catch (e: any) {
  console.log("list err:", String(e?.message ?? e).slice(0, 300));
}
