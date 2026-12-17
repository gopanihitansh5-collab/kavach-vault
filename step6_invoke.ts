import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, fanOutGrant, formatTokens } from "@terminal3/t3n-sdk";
import type { BoundGrant } from "@terminal3/t3n-sdk";

const STATE = "/home/ubuntu/hermes-work/t3-vault/.step6_state.json";
const state = JSON.parse(fs.readFileSync(STATE, "utf8"));
const contractName: string = state.contractName;
const version: string = state.version;

const rt: Record<string, string> = {};
for (const l of fs.readFileSync("/home/ubuntu/.hermes/secrets/t3n_runtime.env", "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) rt[m[1]] = m[2];
}

const { t3n, tenantDid } = await getClient();
const agentDid = rt.T3N_AGENT_DID;
const agentApiKey = rt.T3N_AGENT_API_KEY;
if (!agentDid || !agentApiKey) throw new Error("missing agent DID or API key in runtime env");

const customer = JSON.parse(fs.readFileSync("/home/ubuntu/hermes-work/agent-vault-starter/examples/customer.json", "utf8"));
const checkInput = JSON.parse(fs.readFileSync("/home/ubuntu/hermes-work/agent-vault-starter/examples/rules.json", "utf8"));

console.log("== 1. store as tenant ==");
try {
  const stored: any = await t3n.executeAndDecode({
    contract_id: contractName,
    contract_version: version,
    function_name: "store",
    input: customer,
  });
  console.log("store result:", JSON.stringify(stored));
} catch (e: any) {
  console.log("store err:", String(e?.message ?? e).slice(0, 800), "status=", e?.status, "reason=", e?.reason);
  process.exit(1);
}

console.log("== 2. check as tenant ==");
try {
  const checked: any = await t3n.executeAndDecode({
    contract_id: contractName,
    contract_version: version,
    function_name: "check",
    input: checkInput,
  });
  console.log("tenant check result:", JSON.stringify(checked));
} catch (e: any) {
  console.log("tenant check err:", String(e?.message ?? e).slice(0, 800), "status=", e?.status, "reason=", e?.reason);
  process.exit(1);
}

console.log("== 3. grant agent check only ==");
try {
  const grant = await t3n.updateMemberDelegation(
    fanOutGrant<BoundGrant>(
      {
        grantee: agentDid,
        contract_id: contractName,
        scopes: [],
        allowed_hosts: [],
        version_req: version,
      },
      ["check"],
    ),
  );
  console.log("grant ok:", JSON.stringify(grant));
} catch (e: any) {
  console.log("grant err:", String(e?.message ?? e).slice(0, 800), "status=", e?.status, "reason=", e?.reason);
  process.exit(1);
}

console.log("== 4. check as agent ==");
let agentCheck: any;
try {
  agentCheck = await invoke({
    baseUrl: getNodeUrl(),
    apiKey: agentApiKey,
    request: {
      contract_id: contractName,
      contract_version: version,
      function_name: "check",
      pii_did: tenantDid,
      input: checkInput,
    },
  });
  console.log("agent check result:", JSON.stringify(agentCheck));
} catch (e: any) {
  console.log("agent check err:", String(e?.message ?? e).slice(0, 600), "status=", e?.status, "reason=", e?.reason);
}

console.log("== 5. try store as agent (expect refusal) ==");
try {
  const res = await invoke({
    baseUrl: getNodeUrl(),
    apiKey: agentApiKey,
    request: {
      contract_id: contractName,
      contract_version: version,
      function_name: "store",
      pii_did: tenantDid,
      input: {},
    },
  });
  console.log("unexpected: store succeeded:", JSON.stringify(res));
} catch (e: any) {
  console.log("store refused:", String(e?.message ?? e).slice(0, 400), "status=", e?.status, "reason=", e?.reason);
}

console.log("== 6. activity log ==");
try {
  const pageCheck: any = await t3n.getActivityLog({ limit: 20, custom: { vault_op: "check" } });
  console.log("check log entries:", (pageCheck.entries ?? []).length);
  for (const en of pageCheck.entries ?? []) {
    console.log("log-check:", en.seq_no, en.caller_type, en.actor, "for", en.on_behalf_of, en.function, en.outcome, JSON.stringify(en.custom ?? {}));
  }
  const pageRecent: any = await t3n.getActivityLog({ limit: 10 });
  for (const en of pageRecent.entries ?? []) {
    console.log("log-recent:", en.seq_no, en.caller_type, String(en.actor).slice(-10), "for", String(en.on_behalf_of).slice(-10), en.contract, en.function, en.outcome, JSON.stringify(en.custom ?? {}));
  }
} catch (e: any) {
  console.log("log err:", String(e?.message ?? e).slice(0, 400));
}

console.log("== 7. tenant balance ==");
try {
  const bal = await t3n.getBalance();
  console.log("tenant balance available:", formatTokens(bal.available));
} catch (e: any) {
  console.log("balance err:", String(e?.message ?? e).slice(0, 300));
}
