---
agent:
  instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
  endpoint: https://docs.terminal3.io/.well-known/search?q={query}
  method: GET
  documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
---

> ## Documentation Index
> Fetch the complete documentation index at: https://docs.terminal3.io/llms.txt
> Use this file to discover all available pages before exploring further.

# 4. Store, grant and check

> Store your own record, grant your agent one function, and watch it get a yes/no answer billed to its own balance.

Everything on this page uses the **one key** you've had since Quickstart, plus the agent you created and funded in [Create Your Organisation](https://docs.terminal3.io/developers/adk/get-started/create-organisation.md). In this walkthrough you play two roles:

* **The customer**: you store your own record and decide what the agent may do with it.
* **The developer**: you own the contract and the agent.

In production the customer is someone else, signed in with their own key, and they make the same calls you make in steps 1 and 2.

Append each block to `quickstart.ts` and run it with `ORG_DID`, `AGENT_DID` and `AGENT_API_KEY` exported (see [Running the code samples in this guide](https://docs.terminal3.io/developers/adk/tips/running-code-samples.md)).

## 1. Store your record (as the customer)

A call you make for yourself is a self call: `calling_user_did` is you and `is_delegated` is false, so `store` accepts it. It needs no grant.

```bash theme={null}
cp ../agent-vault-starter/examples/customer.json .   # the fictional customer, or write your own

cat >> quickstart.ts << 'EOF'

import { getContractVersion, fanOutGrant, invoke, type BoundGrant } from "@terminal3/t3n-sdk";

const contractVersion = await getContractVersion(getNodeUrl(), contractName);

if (process.argv.includes("--store")) {
  const customer = JSON.parse(await readFile("customer.json", "utf8"));
  const stored = await t3n.executeAndDecode({
    contract_id: contractName,
    contract_version: contractVersion,
    function_name: "store",
    input: customer,
  });
  console.log("store:", stored); // { stored: true }
}
EOF
npx tsx quickstart.ts --store
```

The record is now sealed in `z:<tid>:vault` under your DID. Only the contract can read it, and the contract only ever answers yes or no.

## 2. Grant your agent `check` — and nothing else (as the customer)

Being created and funded doesn't let the agent call anything. The customer grants it one function of one contract:

```bash theme={null}
cat >> quickstart.ts << 'EOF'

if (process.argv.includes("--grant")) {
  await t3n.updateMemberDelegation(
    fanOutGrant<BoundGrant>(
      {
        grantee: agentDid,          // the agent from Create Your Organisation
        contract_id: contractName,  // z:<tid>:vault
        scopes: [],                 // the vault reads only its own map, no profile paths
        allowed_hosts: [],          // the vault makes no outbound calls
      },
      ["check"],                    // one function; store and forget stay off-limits
    ),
  );
  console.log(`granted ${agentDid} → ${contractName}:check`);
}
EOF
npx tsx quickstart.ts --grant
```

`updateMemberDelegation` read-merge-writes, so grants you already gave other agents survive. Grants **expire after 90 days** by default — renew them the same way. See [Member Delegation](https://docs.terminal3.io/developers/adk/get-started/member-delegation.md) for the grant shape, time-boxing and revocation.

## 3. Ask the vault a question (as the agent)

The agent doesn't open a session. It sends one request with its API key, naming the customer it acts for in `pii_did`:

```bash theme={null}
cat >> quickstart.ts << 'EOF'

if (process.argv.includes("--check")) {
  const result = await invoke({
    baseUrl: getNodeUrl(),
    apiKey: process.env.AGENT_API_KEY!,       // the agent's own credential — never your T3N_API_KEY
    request: {
      contract_id: contractName,
      contract_version: contractVersion,
      function_name: "check",
      pii_did: tenantDid,                     // the customer this call is for — you, here
      input: {
        rules: {
          min_age: 18,
          residency_in: ["GB", "IE"],
          kyc_verified: true,
          id_not_expired: true,
          min_monthly_income_cents: 300000,   // £3,000.00
          account_open_min_months: 12,
        },
      },
    },
  });
  console.log("check:", JSON.stringify(result));
}
EOF
npx tsx quickstart.ts --check
# check: {"answers":{"account_open_min_months":true,"id_not_expired":true,"kyc_verified":true,"min_age":true,"min_monthly_income_cents":true,"residency_in":true}}
```

Inside the enclave, `calling_user_did` is the customer and `authenticated_did` is the agent. The node only accepts the call because the customer granted this agent `check` on this contract. The answer has no name, date, balance or income in it — and the agent had no way to ask for one.

> [!NOTE]
>
> **The agent paid for that call, not you.** The node charges the authenticated caller — the agent — so the `check` comes out of the 5 credits you funded it with, not your balance. Each run of `quickstart.ts` still costs you its own session calls, so your balance drops a little whatever flag you run. If the call fails with an insufficient-credit error, [top the agent up](https://docs.terminal3.io/developers/adk/get-started/create-organisation.md).

## 4. Confirm the boundary

The agent wasn't granted `store`, so it can't change the record:

```bash theme={null}
cat >> quickstart.ts << 'EOF'

if (process.argv.includes("--try-store")) {
  try {
    await invoke({
      baseUrl: getNodeUrl(),
      apiKey: process.env.AGENT_API_KEY!,
      request: { contract_id: contractName, contract_version: contractVersion, function_name: "store", pii_did: tenantDid, input: {} },
    });
    console.log("unexpected: store succeeded");
  } catch (err) {
    console.log("store refused, as expected:", (err as Error).message);
  }
}
EOF
npx tsx quickstart.ts --try-store
# store refused, as expected: invoke request failed: server returned HTTP 403
```

The node refuses it before your contract runs. `invoke()` throws an `InvokeError` with `err.status` `403` and a fixed message: the SDK deliberately drops the response body, so a key can never leak through an error. The 403 response body, which the SDK drops, carries the node's reason: `Forbidden (function_not_delegated): <agent> not permitted to act on behalf of <you> for z:<tid>:vault store`. Had the customer granted `store` by mistake, the contract would still refuse it: `store` rejects every delegated call. An agent that has run out of credit gets the same bare 403 from `invoke()`, so if a call you did grant fails this way, [top the agent up](https://docs.terminal3.io/developers/adk/get-started/create-organisation.md).

## 5. See the call in your activity log

As your organisation's admin you can read every member's activity, including your agent's. The `custom` labels the vault returned are on each entry, so you can filter by them:

```bash theme={null}
cat >> quickstart.ts << 'EOF'

if (process.argv.includes("--log")) {
  const page = await t3n.getActivityLog({ limit: 20, custom: { vault_op: "check" } });
  for (const e of page.entries) {
    console.log(e.caller_type, e.actor, "for", e.on_behalf_of, e.function, e.outcome, e.custom);
  }
}
EOF
npx tsx quickstart.ts --log
# agent did:t3n:1a2b3c... for did:t3n:9f2a... check success { all_passed: 'true', rules_asked: '6', vault_op: 'check' }
```

`actor` is the agent and `on_behalf_of` is the customer. See [Read your organization's activity log](https://docs.terminal3.io/developers/adk/tips/get-activity-log.md) for paging (`next_seq`) and every field.

## You're done

You now have one key, one organisation, one agent created through it and funded with 5 credits from your own balance, and a contract that agent can call — billed to the agent, and limited to yes/no answers. Next, [test your contract](https://docs.terminal3.io/developers/adk/get-started/walkthrough/test.md). Then build on the same setup: let your agent check real documents with the [Private Doc Scanner](https://docs.terminal3.io/developers/adk/use-cases/private-doc-scanner.md), or book flights through an outside API with [Flight Booking](https://docs.terminal3.io/developers/adk/use-cases/flight-booking.md).


This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.