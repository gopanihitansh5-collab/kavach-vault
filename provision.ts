import fs from "node:fs";
import { getClient } from "./t3.ts";
import { toBaseUnits, formatTokens } from "@terminal3/t3n-sdk";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";

function readRT(): Record<string, string> {
  const o: Record<string, string> = {};
  if (fs.existsSync(RT)) {
    for (const l of fs.readFileSync(RT, "utf8").split("\n")) {
      const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) o[m[1]] = m[2];
    }
  }
  return o;
}
function writeRT(o: Record<string, string>) {
  fs.writeFileSync(RT, Object.entries(o).map(([k, v]) => `${k}=${v}`).join("\n") + "\n", { mode: 0o600 });
  try { fs.chmodSync(RT, 0o600); } catch {}
}

const { t3n, tenantDid } = await getClient();
const rt = readRT();
rt.T3N_TENANT_DID = tenantDid;

const orgs = (await t3n.myOrgs()).map((d: any) => d.value ?? String(d));
let orgDid = rt.T3N_ORG_DID || orgs[0];
if (!orgDid) {
  const org: any = await t3n.createOrganisation("Kavach Labs");
  orgDid = org.value ?? String(org);
  console.log("created org:", orgDid);
} else {
  console.log("using org:", orgDid);
}
rt.T3N_ORG_DID = orgDid;

let agentDid = rt.T3N_AGENT_DID;
if (!agentDid) {
  const agent: any = await t3n.createAgent(orgDid, "Kavach Guard");
  agentDid = agent.agentDid.value ?? String(agent.agentDid);
  rt.T3N_AGENT_DID = agentDid;
  rt.T3N_AGENT_API_KEY = agent.apiKey;
  rt.T3N_AGENT_KEY_ID = agent.keyId;
  console.log("created agent:", agentDid, "keyId:", agent.keyId);
  writeRT(rt);
  const seq: any = await t3n.fundAgent(agentDid, toBaseUnits(500), { note: "initial agent credit" });
  console.log("funded 500 credits, seq:", seq.seqNo ?? JSON.stringify(seq));
} else {
  console.log("existing agent:", agentDid);
}
writeRT(rt);
const bal = await t3n.getBalance();
console.log("tenant balance now:", formatTokens(bal.available));
console.log("runtime env stored at", RT);
