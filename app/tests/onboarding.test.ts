import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { toBaseUnits } from "@terminal3/t3n-sdk";
import {
  describePlan,
  emptyJournal,
  isAlreadyMemberError,
  normaliseDid,
  OnboardingError,
  planOnboarding,
  readJournal,
  runOnboarding,
  shortDid,
  summariseJournal,
  validateRequest,
  writeJournal,
  type OnboardRequest,
  type OrgAdminClient,
} from "../src/onboarding.ts";
import { RECORDED_IDENTITIES } from "../src/traction.ts";

const ORG = RECORDED_IDENTITIES.org.did;
const USER_A = `did:t3n:${"a".repeat(40)}`;
const USER_B = `did:t3n:${"b".repeat(40)}`;
const NOW = "2026-12-18T12:00:00.000Z";

class FakeAdmin implements OrgAdminClient {
  calls: Array<{ name: string; args: unknown[] }> = [];
  failAdd = new Map<string, Error>();
  failFund = new Map<string, Error>();
  seq = 700;

  async addOrganisationMember(orgDid: string, userDid: string, opts?: { setAsOriginator?: boolean }): Promise<void> {
    this.calls.push({ name: "addOrganisationMember", args: [orgDid, userDid, opts] });
    const err = this.failAdd.get(userDid);
    if (err) throw err;
  }

  async fundAgent(agentDid: string, amount: number, options?: { note?: string; fromOrg?: string }): Promise<{ seqNo: number }> {
    this.calls.push({ name: "fundAgent", args: [agentDid, amount, options] });
    const err = this.failFund.get(agentDid);
    if (err) throw err;
    this.seq += 1;
    return { seqNo: this.seq };
  }
}

test("onboarding: DID normalisation, validation and short form", () => {
  assert.equal(normaliseDid(USER_A.toUpperCase()), USER_A);
  assert.equal(normaliseDid(`  ${USER_A}  `), USER_A);
  assert.equal(normaliseDid("a".repeat(40)), USER_A);
  assert.equal(shortDid(USER_A), "did:t3n:aaaaaaaa…aaaa");
  assert.equal(shortDid(RECORDED_IDENTITIES.tenant.did), "did:t3n:6ec29eeb…32ed");

  assert.throws(() => normaliseDid("did:t3n:1234"), (e: unknown) => e instanceof OnboardingError && e.code === "invalid_did");
  assert.throws(() => normaliseDid("not-a-did"), (e: unknown) => e instanceof OnboardingError && e.code === "invalid_did");

  const ok = validateRequest({ userDid: USER_A, credits: 3000, label: "Amma" });
  assert.deepEqual(ok, { userDid: USER_A, label: "Amma", role: "household", credits: 3000 });
  for (const bad of [0, -5, 1.5, NaN, 2_000_000]) {
    assert.throws(
      () => validateRequest({ userDid: USER_A, credits: bad }),
      (e: unknown) => e instanceof OnboardingError && e.code === "invalid_credits",
      `credits=${String(bad)} should be rejected`,
    );
  }
});

test("onboarding: plan is exactly addOrganisationMember → fundAgent(fromOrg) in base units", () => {
  const req: OnboardRequest = { userDid: USER_A, label: "Amma", credits: 3000 };
  const plan = planOnboarding(req, ORG, { source: "org" });
  assert.equal(plan.length, 2);
  assert.equal(plan[0].call, "addOrganisationMember");
  assert.deepEqual(plan[0].args, { orgDid: ORG, userDid: USER_A });
  assert.equal(plan[1].call, "fundAgent");
  assert.deepEqual(plan[1].args, {
    agentDid: USER_A,
    amount: toBaseUnits(3000),
    options: { note: "Kavach household onboarding credit", fromOrg: ORG },
  });
  assert.equal(plan[1].args.amount, 3_000_000_000);

  const lines = describePlan(plan);
  assert.match(lines[0], /^1\. addOrganisationMember\(did:t3n:ae0f49e2…adc5, did:t3n:aaaaaaaa…aaaa\)$/);
  assert.match(lines[1], /^2\. fundAgent\(did:t3n:aaaaaaaa…aaaa, 3000000000 base units, \{ note: "Kavach household onboarding credit", fromOrg: did:t3n:ae0f49e2…adc5 \}\)$/);

  // tenant fallback: no fromOrg option (funded from the admin's own balance)
  const tenantPlan = planOnboarding(req, ORG, { source: "tenant" });
  assert.deepEqual(tenantPlan[1].args.options, { note: "Kavach household onboarding credit" });

  assert.throws(() => planOnboarding(req, "bad-org"), (e: unknown) => e instanceof OnboardingError && e.code === "invalid_did");
});

test("onboarding: run executes both calls, records the ledger seq and the journal", async () => {
  const client = new FakeAdmin();
  const res = await runOnboarding(client, {
    orgDid: ORG,
    requests: [{ userDid: USER_A, label: "Amma", credits: 3000 }],
    source: "org",
    now: () => NOW,
  });

  assert.deepEqual(
    client.calls.map((c) => c.name),
    ["addOrganisationMember", "fundAgent"],
  );
  assert.deepEqual(client.calls[0].args.slice(0, 2), [ORG, USER_A]);
  assert.deepEqual(client.calls[1].args, [USER_A, 3_000_000_000, { note: "Kavach household onboarding credit", fromOrg: ORG }]);

  assert.equal(res.events.length, 2);
  assert.ok(res.events.every((e) => e.ok));
  assert.equal(res.failed.length, 0);
  assert.equal(res.funded_credits, 3000);

  const entry = res.journal.users[0];
  assert.equal(entry.userDid, USER_A);
  assert.equal(entry.label, "Amma");
  assert.equal(entry.status, "funded");
  assert.equal(entry.member_added, true);
  assert.equal(entry.funded, true);
  assert.equal(entry.seq_no, 701);
  assert.equal(entry.credits, 3000);
  assert.equal(entry.source, "org");
  assert.equal(entry.added_at, NOW);
  assert.equal(entry.funded_at, NOW);
  assert.equal(res.journal.updated, NOW);
  assert.deepEqual(summariseJournal(res.journal), { total: 1, funded: 1, failed: 0, pending: 0, funded_credits: 3000 });
});

test("onboarding: idempotent — a funded DID is skipped on re-run", async () => {
  const client = new FakeAdmin();
  const first = await runOnboarding(client, {
    orgDid: ORG,
    requests: [{ userDid: USER_A, label: "Amma", credits: 3000 }],
    now: () => NOW,
  });
  assert.equal(client.calls.length, 2);

  const second = await runOnboarding(client, {
    orgDid: ORG,
    requests: [{ userDid: USER_A, label: "Amma", credits: 3000 }],
    journal: first.journal,
    now: () => "2026-12-19T00:00:00.000Z",
  });
  assert.equal(client.calls.length, 2, "no new calls for an already-funded DID");
  assert.deepEqual(second.skipped, [USER_A]);
  assert.equal(second.funded_credits, 0);
  assert.equal(second.journal.updated, NOW, "journal untouched when nothing changed");
  assert.equal(second.journal.users[0].funded_at, NOW);
});

test("onboarding: 'already a member' is tolerated and funding still runs", async () => {
  const client = new FakeAdmin();
  client.failAdd.set(USER_A, new Error("user already a member of organisation"));
  assert.equal(isAlreadyMemberError("Code: already attributed to this org"), true);
  assert.equal(isAlreadyMemberError(new Error("insufficient balance")), false);

  const res = await runOnboarding(client, {
    orgDid: ORG,
    requests: [{ userDid: USER_A, credits: 1000 }],
    now: () => NOW,
  });
  assert.equal(res.failed.length, 0);
  assert.equal(res.journal.users[0].status, "funded");
  assert.equal(res.journal.users[0].member_added, true);
  assert.equal(client.calls.filter((c) => c.name === "fundAgent").length, 1);
});

test("onboarding: fund failure is recorded and a re-run resumes at the funding step only", async () => {
  const client = new FakeAdmin();
  client.failFund.set(USER_A, new Error("InsufficientCredit: org balance 0"));

  const first = await runOnboarding(client, {
    orgDid: ORG,
    requests: [{ userDid: USER_A, credits: 3000 }],
    now: () => NOW,
  });
  assert.equal(first.failed.length, 1);
  assert.equal(first.funded_credits, 0);
  const entry = first.journal.users[0];
  assert.equal(entry.status, "failed");
  assert.equal(entry.member_added, true);
  assert.equal(entry.funded, false);
  assert.match(entry.error ?? "", /fundAgent: InsufficientCredit: org balance 0/);
  assert.equal(client.calls.filter((c) => c.name === "addOrganisationMember").length, 1);
  assert.deepEqual(summariseJournal(first.journal), { total: 1, funded: 0, failed: 1, pending: 0, funded_credits: 0 });

  // Source topped up → retry: no second addOrganisationMember call, funding succeeds.
  client.failFund.clear();
  const second = await runOnboarding(client, {
    orgDid: ORG,
    requests: [{ userDid: USER_A, credits: 3000 }],
    journal: first.journal,
    now: () => "2026-12-19T00:00:00.000Z",
  });
  assert.equal(second.failed.length, 0);
  assert.equal(client.calls.filter((c) => c.name === "addOrganisationMember").length, 1, "member add not repeated");
  assert.equal(client.calls.filter((c) => c.name === "fundAgent").length, 2);
  assert.equal(second.journal.users[0].funded, true);
  assert.equal(second.journal.users[0].status, "funded");
  assert.equal(second.journal.users[0].seq_no, 701);
  assert.equal(second.journal.users[0].error, undefined);
});

test("onboarding: stopOnError stops the batch; continue mode processes the rest", async () => {
  const stopping = new FakeAdmin();
  stopping.failFund.set(USER_A, new Error("insufficient_credit"));
  const stopRes = await runOnboarding(stopping, {
    orgDid: ORG,
    requests: [
      { userDid: USER_A, credits: 1000 },
      { userDid: USER_B, credits: 1000 },
    ],
    now: () => NOW,
  });
  assert.equal(stopRes.failed.length, 1);
  assert.equal(stopRes.journal.users.length, 1);
  assert.equal(stopping.calls.filter((c) => c.args[0] === USER_B || c.args[1] === USER_B).length, 0);

  const continuing = new FakeAdmin();
  continuing.failFund.set(USER_A, new Error("insufficient_credit"));
  const contRes = await runOnboarding(continuing, {
    orgDid: ORG,
    requests: [
      { userDid: USER_A, credits: 1000 },
      { userDid: USER_B, credits: 1000 },
    ],
    now: () => NOW,
    stopOnError: false,
  });
  assert.equal(contRes.failed.length, 1);
  assert.equal(contRes.journal.users.length, 2);
  assert.equal(contRes.journal.users[1].userDid, USER_B);
  assert.equal(contRes.journal.users[1].funded, true);
  assert.equal(contRes.funded_credits, 1000);
});

test("onboarding: a bad request rejects the whole batch before any call", async () => {
  const client = new FakeAdmin();
  await assert.rejects(
    runOnboarding(client, {
      orgDid: ORG,
      requests: [
        { userDid: USER_A, credits: 1000 },
        { userDid: USER_B, credits: 0 },
      ],
      now: () => NOW,
    }),
    (e: unknown) => e instanceof OnboardingError && e.code === "invalid_credits",
  );
  assert.equal(client.calls.length, 0, "no partial onboarding on a validation error");
});

test("onboarding: journal file round-trip is atomic and validates its shape", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kavach-onboarding-"));
  try {
    const file = path.join(dir, "nested/onboarding_journal.json");
    assert.equal(readJournal(file), null);

    const journal = emptyJournal(ORG, NOW);
    journal.users.push({
      userDid: USER_A,
      label: "Amma",
      role: "household",
      credits: 3000,
      source: "org",
      status: "funded",
      member_added: true,
      funded: true,
      added_at: NOW,
      funded_at: NOW,
      seq_no: 701,
    });
    writeJournal(file, journal);
    const raw = fs.readFileSync(file, "utf8");
    assert.match(raw, /\n$/, "file ends with a newline");
    assert.deepEqual(readJournal(file), journal);
    assert.equal(fs.readdirSync(path.dirname(file)).length, 1, "no temp file left behind");

    fs.writeFileSync(file, JSON.stringify({ org: ORG, users: "nope" }));
    assert.throws(() => readJournal(file), (e: unknown) => e instanceof OnboardingError && e.code === "bad_journal");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
