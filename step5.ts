import fs from "node:fs";
import { getClient } from "./t3.ts";
import { invoke, getNodeUrl, fanOutGrant, formatTokens } from "@terminal3/t3n-sdk";
import type { BoundGrant } from "@terminal3/t3n-sdk";

const rt: Record<string, string> = {};
for (const l of fs.readFileSync("/home/ubuntu/.hermes/secrets/t3n_runtime.env", "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) rt[m[1]] = m[2];
}

const { t3n, tenantDid } = await getClient();
const tid = tenantDid.replace("did:t3n:", "");
const contractName = `z:${tid}:voicepay`;
const agentDid = rt.T3N_AGENT_DID;

try {
  await t3n.submitUserInput({ profile: { first_name: "Raj", last_name: "Kavach" } });
  console.log("profile submitted");
} catch (e: any) {
  console.log("profile err:", String(e?.message ?? e).slice(0, 300));
}

try {
  await t3n.updateMemberDelegation(
    fanOutGrant<BoundGrant>(
      {
        grantee: agentDid,
        contract_id: contractName,
        scopes: [],
        allowed_hosts: ["postman-echo.com"],
        version_req: "0.2.0",
      },
      ["authorize-payment"],
    ),
  );
  console.log("grant ok: agent -> voicepay:authorize-payment (host postman-echo.com)");
} catch (e: any) {
  console.log("grant err:", String(e?.message ?? e).slice(0, 600));
}

try {
  const result: any = await invoke({
    baseUrl: getNodeUrl(),
    apiKey: rt.T3N_AGENT_API_KEY,
    request: {
      contract_id: contractName,
      contract_version: "0.2.0",
      function_name: "authorize-payment",
      pii_did: tenantDid,
      input: {
        amount_cents: 4250,
        currency: "GBP",
        idempotency_key: "kavach-step5-1",
        endpoint: "https://postman-echo.com/post",
      },
    },
  });
  console.log("invoke result:", JSON.stringify(result));
} catch (e: any) {
  console.log("invoke err:", String(e?.message ?? e).slice(0, 400), "status=", e?.status, "reason=", e?.reason);
}

try {
  const page: any = await t3n.getActivityLog({ limit: 8 });
  for (const en of page.entries ?? []) {
    console.log("log:", en.seq_no, en.caller_type, String(en.actor).slice(-10), "for", String(en.on_behalf_of).slice(-10), en.function, en.outcome, JSON.stringify(en.custom ?? {}));
  }
} catch (e: any) {
  console.log("log err:", String(e?.message ?? e).slice(0, 400));
}

const bal = await t3n.getBalance();
console.log("tenant balance:", formatTokens(bal.available));
