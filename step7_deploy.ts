import fs from "node:fs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { getClient } from "./t3.ts";
import { TenantClient, getNodeUrl } from "@terminal3/t3n-sdk";

const WASM_PATH =
  "/home/ubuntu/hermes-work/t3-vault/contract/target/wasm32-wasip2/release/kavach_vault.wasm";
const TAIL = "pausevault";
const VERSION = "0.1.1";
const MAP_TAIL = "vault";
const STATE = "/home/ubuntu/hermes-work/t3-vault/.step7_state.json";

const { t3n, tenantDid } = await getClient();
const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid });
const tid = tenantDid.replace("did:t3n:", "");
const contractName = `z:${tid}:${TAIL}`;

const wasm = await readFile(WASM_PATH);
const sha = createHash("sha256").update(wasm).digest("hex");
console.log("tenant:", tenantDid);
console.log("contract:", contractName, VERSION, "wasm bytes:", wasm.length, "sha256:", sha);

let contractId: number | undefined;
if (fs.existsSync(STATE)) {
  const s = JSON.parse(fs.readFileSync(STATE, "utf8"));
  if (s.contractName === contractName && s.version === VERSION && s.wasmSha256 === sha) {
    contractId = s.contractId;
    console.log("reusing saved contract_id:", contractId);
  }
}

if (contractId === undefined) {
  try {
    const result = await tenant.contracts.register({ tail: TAIL, version: VERSION, wasm });
    contractId = result.contract_id;
    console.log("registered:", JSON.stringify(result));
    fs.writeFileSync(
      STATE,
      JSON.stringify({ contractName, contractId, version: VERSION, wasmBytes: wasm.length, wasmSha256: sha }) + "\n",
      { mode: 0o600 },
    );
  } catch (e: any) {
    console.log("register err:", String(e?.message ?? e).slice(0, 800), "status=", e?.status, "reason=", e?.reason);
    process.exit(1);
  }
}

if (contractId === undefined) {
  console.log("no contract_id available");
  process.exit(1);
}

// Move the private vault map's ACL to the new contract id: the 0.1.1 build is
// the only reader/writer; the 0.1.0 build (1314) loses access.
const acl = { writers: { only: [contractId] }, readers: { only: [contractId] } };
try {
  const statusBefore = await tenant.maps.getStatus(MAP_TAIL);
  console.log("map status before:", statusBefore);
  const updated = await tenant.maps.update(MAP_TAIL, acl);
  console.log("map updated:", JSON.stringify(updated));
  const statusAfter = await tenant.maps.getStatus(MAP_TAIL);
  console.log("map status after:", statusAfter);
} catch (e: any) {
  console.log("map err:", String(e?.message ?? e).slice(0, 600), "status=", e?.status, "reason=", e?.reason);
  process.exit(1);
}

try {
  const versions = await tenant.contracts.versions(TAIL);
  console.log("contract versions:", JSON.stringify(versions));
} catch (e: any) {
  console.log("versions err:", String(e?.message ?? e).slice(0, 300));
}
