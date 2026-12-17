import assert from "node:assert/strict";
import { test } from "node:test";
import { ManualClock } from "../src/clock.ts";
import { MockVaultWorld } from "../src/mockVault.ts";
import { MemoryNotifier } from "../src/notifiers.ts";
import { KavachVaultApp } from "../src/vaultClient.ts";
import { VaultError, type CheckOutcome, type VaultInvoker } from "../src/types.ts";
import { loadDemoPolicy } from "./helpers.ts";

const T0 = 1_797_600_000;
const HOLD_REQ = { amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2" };

async function setup() {
  const clock = new ManualClock(T0);
  const world = new MockVaultWorld({ clock: clock.now });
  const notifier = new MemoryNotifier();
  const app = new KavachVaultApp({
    owner: world.owner(),
    agent: world.agent(),
    notifier,
    clock: clock.now,
    mode: "mock",
  });
  await app.setPolicy(loadDemoPolicy());
  return { clock, world, notifier, app };
}

test("HOLD creates a guardian alert, notifies once, and owner approval resolves it", async () => {
  const { app, notifier } = await setup();

  const check = await app.checkPayment(HOLD_REQ);
  assert.equal(check.verdict, "HOLD");
  assert.deepEqual(check.reasons, ["guardian_approval_required"]);
  assert.equal(check.notified, true);
  assert.ok(check.alert);
  assert.equal(check.alert.payment_id, "p-2");
  assert.equal(check.alert.status, "pending");
  assert.equal(check.alert.amount_cents, 4200);
  assert.equal(check.alert.expires_at, T0 + 86_400);
  assert.equal(check.alert.notifications, 1);
  assert.equal(notifier.messages.length, 1);
  assert.match(notifier.messages[0], /£42\.00 at school-fees/);
  assert.equal(check.chain.ok, true);
  assert.equal(check.chain.count, 1);

  // The agent tries to approve its own hold: still HOLD, no second notification.
  const selfApprove = await app.checkPayment({ ...HOLD_REQ, guardian_approved: true });
  assert.equal(selfApprove.verdict, "HOLD");
  assert.deepEqual(selfApprove.reasons, ["guardian_approval_required", "approval_requires_owner"]);
  assert.equal(selfApprove.alert?.self_approval_attempts, 1);
  assert.equal(selfApprove.notified, false);
  assert.equal(notifier.messages.length, 1);

  // Guardian approves in the app: OWNER self-call → ALLOW, alert resolved.
  const approved = await app.approveHold("p-2");
  assert.equal(approved.verdict, "ALLOW");
  assert.deepEqual(approved.reasons, ["guardian_approved"]);
  assert.equal(approved.alert.status, "approved");
  assert.equal(approved.alert.resolution?.verdict, "ALLOW");
  assert.equal(approved.alert.resolution?.receipt_seq, 3);
  assert.equal(approved.chain.ok, true);
  assert.equal(approved.chain.count, 3);
  assert.equal(app.listAlerts({ includeResolved: false }).length, 0);

  const st = await app.status();
  assert.equal(st.spent_cents, 4200);
  assert.equal(st.txn_count, 1);
  assert.equal(st.chain.seq, 3);
  assert.equal(st.chain.head, approved.chain.head);

  // Approving the same hold again is refused by the app.
  await assert.rejects(() => app.approveHold("p-2"), (e: unknown) => e instanceof VaultError && e.code === "already_resolved");
  await assert.rejects(() => app.approveHold("nope"), (e: unknown) => e instanceof VaultError && e.code === "unknown_hold");
});

test("a declined hold is local-only: the contract keeps the hold until TTL", async () => {
  const { app, clock } = await setup();
  await app.checkPayment(HOLD_REQ);
  const declined = await app.declineHold("p-2", "I did not ask for this transfer.");
  assert.equal(declined.status, "declined");
  assert.deepEqual(declined.resolution?.reasons, ["declined_by_guardian"]);
  await assert.rejects(() => app.approveHold("p-2"), (e: unknown) => e instanceof VaultError && e.code === "already_resolved");

  // Honest limit: on-chain the hold still exists, so another agent check returns HOLD.
  const again = await app.checkPayment(HOLD_REQ);
  assert.equal(again.verdict, "HOLD");
  assert.deepEqual(again.reasons, ["guardian_approval_required"]);
  assert.equal(again.alert?.status, "declined");

  // After the TTL, the contract reports hold_expired and refreshes the hold window;
  // the app re-opens the alert for the guardian.
  clock.advance(86_401);
  const expired = await app.listAlerts().find((a) => a.payment_id === "p-2");
  assert.equal(expired?.status, "declined"); // a resolved alert stays resolved locally
  const refreshed = await app.checkPayment(HOLD_REQ);
  assert.deepEqual(refreshed.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(refreshed.alert?.status, "declined");
});

test("pending alerts expire with the hold TTL and are re-notified when the contract refreshes them", async () => {
  const { app, clock, notifier } = await setup();
  await app.checkPayment(HOLD_REQ);
  assert.equal(notifier.messages.length, 1);

  clock.advance(86_401);
  const alerts = app.listAlerts();
  assert.equal(alerts[0].status, "expired");
  assert.equal(alerts[0].resolution?.reasons[0], "hold_expired");

  const refreshed = await app.checkPayment(HOLD_REQ);
  assert.deepEqual(refreshed.reasons, ["guardian_approval_required", "hold_expired"]);
  assert.equal(refreshed.alert?.status, "pending");
  assert.equal(refreshed.alert?.notifications, 2);
  assert.equal(refreshed.alert?.expires_at, T0 + 86_401 + 86_400);
  assert.equal(notifier.messages.length, 2);

  // Approving an expired hold does not work in one tap: the contract refreshes the
  // window and returns HOLD hold_expired, so the alert stays pending.
  clock.advance(86_402);
  const late = await app.approveHold("p-2");
  assert.equal(late.verdict, "HOLD");
  assert.ok(late.reasons.includes("hold_expired"));
  assert.equal(late.alert.status, "pending");
});

test("ALLOW/BLOCK flows, chain verification, tamper detection and state round-trip", async () => {
  const { app } = await setup();
  const allow = await app.checkPayment({ amount_cents: 1250, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-1" });
  assert.equal(allow.verdict, "ALLOW");
  assert.equal(allow.alert, null);
  const blocked = await app.checkPayment({ amount_cents: 12000, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-3" });
  assert.equal(blocked.verdict, "BLOCK");
  assert.deepEqual(blocked.reasons, ["amount_above_hold_limit"]);
  await app.checkPayment(HOLD_REQ);
  await app.approveHold("p-2");
  const replay = await app.checkPayment(HOLD_REQ); // replay → duplicate
  assert.deepEqual(replay.reasons, ["duplicate_payment"]);

  const check = app.verify();
  assert.equal(check.ok, true, check.detail);
  assert.equal(check.count, 5);
  assert.equal(app.listReceipts().length, 5);
  assert.equal(app.listReceipts()[0].caller, "agent");
  assert.equal(app.listReceipts()[3].caller, "owner"); // the guardian approval

  // Export → tamper → import: the verifier catches the edit.
  const snapshot = app.exportState();
  snapshot.receipts[1].receipt.amount_cents = 1;
  const freshWorld = new MockVaultWorld({ clock: () => T0 });
  const restored = new KavachVaultApp({ owner: freshWorld.owner(), agent: freshWorld.agent(), clock: () => T0 });
  restored.importState(snapshot);
  const tamperedCheck = restored.verify();
  assert.equal(tamperedCheck.ok, false);
  assert.match(tamperedCheck.detail, /head .* != recomputed/);

  // Clean round-trip keeps the alert state and the chain.
  const restored2 = new KavachVaultApp({ owner: freshWorld.owner(), agent: freshWorld.agent(), clock: () => T0 });
  restored2.importState(app.exportState());
  assert.equal(restored2.verify().ok, true);
  assert.equal(restored2.getAlert("p-2")?.status, "approved");
});

test("forget clears both the enclave vault and the local alert/receipt state", async () => {
  const { app } = await setup();
  await app.checkPayment(HOLD_REQ);
  await app.approveHold("p-2");
  assert.equal(app.listReceipts().length, 2);

  const res = await app.forget();
  assert.equal(res.complete, true);
  assert.ok(res.deleted >= 4);
  assert.equal(app.listReceipts().length, 0);
  assert.equal(app.listAlerts().length, 0);
  const st = await app.status();
  assert.equal(st.has_policy, false);
  assert.equal(st.chain.seq, 0);

  const after = await app.checkPayment({ amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries", payment_id: "p-9" });
  assert.equal(after.verdict, "BLOCK");
  assert.deepEqual(after.reasons, ["no_policy"]);
  assert.equal(after.chain.count, 0);
});

test("transport errors are normalised to VaultError with a stable code", async () => {
  const okOwner: VaultInvoker = {
    role: "owner",
    async invoke<T = unknown>(): Promise<T> {
      return { policy_set: true } as T;
    },
  };
  const failingAgent: VaultInvoker = {
    role: "agent",
    async invoke() {
      const err = new Error("invoke request failed: server returned HTTP 403") as Error & { status: number; reason: string };
      err.status = 403;
      err.reason = "insufficient_credit";
      throw err;
    },
  };
  const app = new KavachVaultApp({ owner: okOwner, agent: failingAgent, clock: () => T0 });
  await assert.rejects(
    () => app.checkPayment({ amount_cents: 500, currency: "GBP", merchant: "tesco", category: "groceries" }),
    (e: unknown) => e instanceof VaultError && e.code === "insufficient_credit",
  );
});

test("notification failures never lose a verdict", async () => {
  const clock = new ManualClock(T0);
  const world = new MockVaultWorld({ clock: clock.now });
  const app = new KavachVaultApp({
    owner: world.owner(),
    agent: world.agent(),
    notifier: {
      notify() {
        throw new Error("telegram offline");
      },
    },
    clock: clock.now,
  });
  await app.setPolicy(loadDemoPolicy());
  const res: CheckOutcome = await app.checkPayment(HOLD_REQ);
  assert.equal(res.verdict, "HOLD");
  assert.equal(res.notified, false);
  assert.equal(res.alert?.status, "pending");
  assert.equal(res.alert?.notified, false);
});

test("owner invoker role is validated", () => {
  const world = new MockVaultWorld({ clock: () => T0 });
  assert.throws(
    () => new KavachVaultApp({ owner: world.agent(), agent: world.agent(), clock: () => T0 }),
    (e: unknown) => e instanceof VaultError && e.code === "config_error",
  );
});
