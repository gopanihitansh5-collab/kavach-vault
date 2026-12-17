import assert from "node:assert/strict";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { ManualClock } from "../src/clock.ts";
import { buildDemoApp, createDemoServer } from "../src/demoServer.ts";
import { loadDemoPolicy } from "./helpers.ts";

const T0 = 1_797_600_000;

test("demo server: dashboard renders, check → HOLD → approve → ALLOW, reset works", async () => {
  const clock = new ManualClock(T0);
  const policy = loadDemoPolicy();
  const { app } = await buildDemoApp({ policy, clock, notify: false });
  const server = createDemoServer(app, { demoPolicy: policy, clock: clock.now });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Dashboard loads with no pending alerts.
    const html0 = await (await fetch(`${base}/`)).text();
    assert.match(html0, /Pause/);
    assert.match(html0, /Sealed policy/);
    assert.match(html0, /No payments are waiting for your approval/);
    assert.match(html0, /Offline demo mode/);

    // 2. Agent check for a HOLD-band payment (JSON API).
    const checkRes = await fetch(`${base}/api/check`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ amount_cents: 4200, currency: "GBP", merchant: "school-fees", category: "education", payment_id: "p-2" }),
    });
    assert.equal(checkRes.status, 200);
    const check = (await checkRes.json()) as { verdict: string; reasons: string[]; alert: { status: string } };
    assert.equal(check.verdict, "HOLD");
    assert.deepEqual(check.reasons, ["guardian_approval_required"]);
    assert.equal(check.alert.status, "pending");

    // 3. State + HTML show the pending alert with Approve/Decline buttons.
    const state1 = (await (await fetch(`${base}/api/state`)).json()) as any;
    assert.equal(state1.alerts.pending.length, 1);
    assert.equal(state1.alerts.pending[0].payment_id, "p-2");
    assert.equal(state1.chain.ok, true);
    const html1 = await (await fetch(`${base}/`)).text();
    assert.match(html1, /Approve payment/);
    assert.match(html1, /value="p-2"/);
    assert.match(html1, /£42\.00/);

    // 4. Form POST approve → 303 back to the dashboard.
    const approveRes = await fetch(`${base}/api/approve`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "payment_id=p-2",
      redirect: "manual",
    });
    assert.equal(approveRes.status, 303);
    assert.equal(approveRes.headers.get("location"), "/");
    const state2 = (await (await fetch(`${base}/api/state`)).json()) as any;
    assert.equal(state2.alerts.pending.length, 0);
    assert.equal(state2.alerts.resolved.length, 1);
    assert.equal(state2.alerts.resolved[0].status, "approved");
    assert.equal(state2.totals.allow, 1);
    assert.equal(state2.totals.hold, 1);
    assert.equal(state2.status.spent_cents, 4200);

    // 5. Second hold, dismissed from the dashboard.
    await fetch(`${base}/api/check`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "amount_cents=4200&merchant=school-fees&category=education&currency=GBP&payment_id=p-3",
    });
    const dismissRes = await fetch(`${base}/api/dismiss`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "payment_id=p-3",
      redirect: "manual",
    });
    assert.equal(dismissRes.status, 303);
    const state3 = (await (await fetch(`${base}/api/state`)).json()) as any;
    assert.equal(state3.alert_counts.declined, 1);
    assert.equal(state3.alerts.pending.length, 0);

    // 6. Invalid input → 400 with the contract's validation message.
    const badRes = await fetch(`${base}/api/check`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ amount_cents: 0, currency: "GBP", merchant: "tesco", category: "groceries" }),
    });
    assert.equal(badRes.status, 400);
    const bad = (await badRes.json()) as any;
    assert.equal(bad.code, "invalid_payment");
    assert.match(bad.error, /amount_cents must be between 1/);

    // 7. Reset clears receipts and alerts and re-seals the demo policy.
    const resetRes = await fetch(`${base}/api/reset`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: "{}",
    });
    assert.equal(resetRes.status, 200);
    const state4 = (await (await fetch(`${base}/api/state`)).json()) as any;
    assert.equal(state4.receipts.length, 0);
    assert.equal(state4.alerts.pending.length, 0);
    assert.equal(state4.alerts.resolved.length, 0);
    assert.equal(state4.status.has_policy, true);
    assert.equal(state4.status.chain.seq, 0);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("demo server: set-policy action seals the demo policy when none exists", async () => {
  const clock = new ManualClock(T0);
  const policy = loadDemoPolicy();
  // Build an app WITHOUT sealing a policy first.
  const { MockVaultWorld } = await import("../src/mockVault.ts");
  const { KavachVaultApp } = await import("../src/vaultClient.ts");
  const world = new MockVaultWorld({ clock: clock.now });
  const app = new KavachVaultApp({ owner: world.owner(), agent: world.agent(), clock: clock.now });
  const server = createDemoServer(app, { demoPolicy: policy, clock: clock.now });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  try {
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /No policy is sealed yet/);
    const res = await fetch(`${base}/api/set-policy`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "",
      redirect: "manual",
    });
    assert.equal(res.status, 303);
    const state = (await (await fetch(`${base}/api/state`)).json()) as any;
    assert.equal(state.status.has_policy, true);
    assert.equal(state.policy.currency, "GBP");
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
