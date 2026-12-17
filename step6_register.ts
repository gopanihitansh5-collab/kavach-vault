import fs from "node:fs";
import { readFile } from "node:fs/promises";
import { getClient } from "./t3.ts";
import { TenantClient, getNodeUrl } from "@terminal3/t3n-sdk";

const WASM_PATH = "/home/ubuntu/hermes-work/agent-vault-starter/target/wasm32-wasip2/release/agent_vault_starter.wasm";
const TAIL = "pausevault";
const VERSION = "0.1.0";
const MAP_TAIL = "vault";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step6_state.json";

const { t3n, tenantDid } = await getClient();
const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid });
const tid = tenantDid.replace("did:t3n:", "");
const contractName = `z:${tid}:${TAIL}`;

console.log("tenant:", tenantDid);
console.log("contract:", contractName, VERSION);

let contractId: number | undefined;
if (fs.existsSync(STATE)) {
  const s = JSON.parse(fs.readFileSync(STATE, "utf8"));
  if (s.contractName === contractName && s.version === VERSION) {
    contractId = s.contractId;
    console.log("reusing saved contract_id:", contractId);
  }
}

if (contractId === undefined) {
  try {
    const versions = await tenant.contracts.versions(TAIL);
    console.log("existing versions:", JSON.stringify(versions));
  } catch (e: any) {
    console.log("versions err:", String(e?.message ?? e).slice(0, 300));
  }
  try {
    const wasm = await readFile(WASM_PATH);
    console.log("wasm bytes:", wasm.length);
    const result = await tenant.contracts.register({ tail: TAIL, version: VERSION, wasm });
    contractId = result.contract_id;
    console.log("registered:", JSON.stringify(result));
    fs.writeFileSync(STATE, JSON.stringify({ contractName, contractId, version: VERSION, wasmBytes: wasm.length }) + "\n", { mode: 0o600 });
  } catch (e: any) {
    console.log("register err:", String(e?.message ?? e).slice(0, 800), "status=", e?.status, "reason=", e?.reason);
    process.exit(1);
  }
}

if (contractId === undefined) {
  console.log("no contract_id available");
  process.exit(1);
}

const acl = { writers: { only: [contractId] }, readers: { only: [contractId] } };
try {
  const status = await tenant.maps.getStatus(MAP_TAIL);
  console.log("map status before:", status);
  if (status === "absent") {
    const created = await tenant.maps.create({ tail: MAP_TAIL, visibility: "private", ...acl });
    console.log("map created:", JSON.stringify(created));
  } else if (status === "deleting") {
    throw new Error("map is still deleting; retry later");
  } else {
    const updated = await tenant.maps.update(MAP_TAIL, acl);
    console.log("map updated:", JSON.stringify(updated));
  }
} catch (e: any) {
  console.log("map err:", String(e?.message ?? e).slice(0, 600), "status=", e?.status, "reason=", e?.reason);
  process.exit(1);
}

try {
  const status = await tenant.maps.getStatus(MAP_TAIL);
  console.log("map status after:", status);
} catch (e: any) {
  console.log("map status err:", String(e?.message ?? e).slice(0, 300));
}

try {
  const versions = await tenant.contracts.versions(TAIL);
  console.log("contract versions:", JSON.stringify(versions));
} catch (e: any) {
  console.log("versions err:", String(e?.message ?? e).slice(0, 300));
}
