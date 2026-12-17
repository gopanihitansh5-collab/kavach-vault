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

setEnvironment("testnet");

const T3N_API_KEY = process.env.T3N_API_KEY;
if (!T3N_API_KEY) throw new Error("T3N_API_KEY is not set");

const wasmComponent = await loadWasmComponent();
const address = eth_get_address(T3N_API_KEY);

const t3n = new T3nClient({
  trustAnchor: await resolveTrustAnchor("testnet"),
  wasmComponent,
  handlers: { EthSign: metamask_sign(address, undefined, T3N_API_KEY) },
});

await t3n.handshake();
const did = await t3n.authenticate(createEthAuthInput(address));
const tenantDid = (did as any).value ?? String(did);
console.log("Connected as:", tenantDid);
console.log("address:", address);

try {
  const bal = await t3n.getBalance();
  console.log("balance available:", formatTokens(bal.available), "reserved:", formatTokens((bal as any).reserved ?? 0));
} catch (e: any) {
  console.log("balance error:", e?.message ?? String(e));
}

try {
  const orgs = await t3n.myOrgs();
  console.log("orgs:", orgs.map((d: any) => d.value ?? String(d)));
} catch (e: any) {
  console.log("myOrgs error:", e?.message ?? String(e));
}
