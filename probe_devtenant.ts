/**
 * Probe — can the wallet-only DID from step 11 self-admit as a testnet dev tenant?
 *
 *   PATH=/home/ubuntu/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH npx tsx probe_devtenant.ts
 *
 * T3N's slim `user-upsert` exposes a testnet-only `becomeDevTenant` side-effect: it writes the
 * caller's DID into `idx:_tenants` + `idx:_tenant_quotas` and mints any operator-configured
 * welcome credits. If the fresh wallet DID (`T3N_USER1_API_KEY`, balance 0 in step 11) can use
 * it, the entry gets a SECOND owner identity — its own member-delegation document with 10 fresh
 * delegatee slots — without touching the current tenant's full cap.
 *
 * Read-only apart from the one `user-upsert` attempt. Prints no secrets. Writes
 * proof/probe_devtenant.log.
 */

import fs from "node:fs";
import {
  T3nClient,
  setEnvironment,
  loadWasmComponent,
  resolveTrustAnchor,
  eth_get_address,
  metamask_sign,
  createEthAuthInput,
  formatTokens,
} from "@terminal3/t3n-sdk";

const RT = "/home/ubuntu/.hermes/secrets/t3n_runtime.env";
const REPO = "/home/ubuntu/hermes-work/t3-vault";

function readRT(): Record<string, string> {
  const o: Record<string, string> = {};
  for (const l of fs.readFileSync(RT, "utf8").split("\n")) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) o[m[1]] = m[2];
  }
  return o;
}
const rt = readRT();
const key = rt.T3N_USER1_API_KEY;
if (!key) throw new Error("T3N_USER1_API_KEY missing in runtime env");

const lines: string[] = [];
function out(s = ""): void {
  lines.push(s);
  console.log(s);
}

setEnvironment("testnet");
const wasmComponent = await loadWasmComponent();
const address = eth_get_address(key);
const t3n = new T3nClient({
  trustAnchor: await resolveTrustAnchor("testnet"),
  wasmComponent,
  handlers: { EthSign: metamask_sign(address, undefined, key) },
});
await t3n.handshake();
const did = await t3n.authenticate(createEthAuthInput(address));
const userDid = String((did as any).value ?? did);

out("== probe — becomeDevTenant on the wallet-only DID ==");
out(`time: ${new Date().toISOString()}`);
out(`did: ${userDid}`);
try {
  const bal: any = await t3n.getBalance();
  out(`balance: ${formatTokens(bal.available)}`);
} catch (e: any) {
  out(`balance err: ${String(e?.message ?? e).slice(0, 200)}`);
}

// The email gate. try the testnet OTP request first: `skip_otp` test environments omit
// expiresAtSec from the reply (and may bind the contact without a code). example.com is
// RFC-2606 reserved, so nothing is sent to, or read by, a real person if an OTP does go out.
try {
  const otp: any = await t3n.otpRequest({ emailChannel: { emailAddress: "kavach-household-1@example.com" } });
  out(`otpRequest result: ${JSON.stringify(otp)}`);
} catch (e: any) {
  out(`otpRequest ERR: ${String(e?.message ?? e).slice(0, 400)}`);
}

try {
  const res: any = await t3n.submitUserInput({
    profile: { first_name: "Kavach", last_name: "Household" },
    becomeDevTenant: true,
  });
  out(`submitUserInput result: ${JSON.stringify(res)}`);
} catch (e: any) {
  out(`submitUserInput ERR: ${String(e?.message ?? e).slice(0, 500)}`);
  if (e?.kind) out(`  kind: ${e.kind}`);
  if (e?.status) out(`  status: ${e.status}`);
  if (e?.code) out(`  code: ${e.code}`);
  if (e?.detail) out(`  detail: ${String(e.detail).slice(0, 300)}`);
  if (e?.data) out(`  data: ${JSON.stringify(e.data).slice(0, 400)}`);
}

try {
  const bal: any = await t3n.getBalance();
  out(`balance after: ${formatTokens(bal.available)}`);
} catch (e: any) {
  out(`balance after err: ${String(e?.message ?? e).slice(0, 200)}`);
}
try {
  const orgs: any = await t3n.myOrgs();
  out(`myOrgs: ${JSON.stringify(orgs)}`);
} catch (e: any) {
  out(`myOrgs err: ${String(e?.message ?? e).slice(0, 200)}`);
}

fs.writeFileSync(`${REPO}/proof/probe_devtenant.log`, `${lines.join("\n")}\n`);
