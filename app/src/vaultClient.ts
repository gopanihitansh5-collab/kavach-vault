/**
 * KavachVaultApp — the app-facing workflow around the TEE contract.
 *
 * One household:
 *   - the payment agent calls `checkPayment(payment)` → ALLOW / HOLD / BLOCK + receipt;
 *   - a HOLD becomes a guardian alert (pending); the guardian taps Approve, which
 *     issues an OWNER self-call to `check-payment` with `guardian_approved: true`;
 *   - every receipt is appended to the local receipt book and re-verified from genesis
 *     with the same verifier used by the live proof (`receipts.ts`).
 *
 * The contract (not this class) is the authority: the app only records what the TEE
 * returned and never sees or stores policy values it did not send itself.
 */

import { GENESIS, verifyChain } from "../../receipts.ts";
import { toVaultError } from "./invokers.ts";
import {
  VaultError,
  type AlertStatus,
  type ApproveOutcome,
  type ChainVerification,
  type CheckOutcome,
  type CheckResult,
  type ForgetResult,
  type GuardianAlert,
  type GuardianNotifier,
  type PaymentRequest,
  type Policy,
  type Receipt,
  type Role,
  type SetPolicyResult,
  type StoredReceipt,
  type VaultInvoker,
  type VaultStatus,
} from "./types.ts";

export interface KavachVaultAppOptions {
  owner: VaultInvoker;
  agent: VaultInvoker;
  notifier?: GuardianNotifier;
  /** Unix-seconds clock. Defaults to the real clock. */
  clock?: () => number;
  /** "mock" when backed by MockVaultWorld; "live" for T3N testnet contract 1315. */
  mode?: "mock" | "live";
}

export interface AppStateSnapshot {
  alerts: GuardianAlert[];
  receipts: StoredReceipt[];
}

export class KavachVaultApp {
  readonly mode: "mock" | "live";
  private readonly ownerInvoker: VaultInvoker;
  private readonly agentInvoker: VaultInvoker;
  private readonly notifier?: GuardianNotifier;
  private readonly clock: () => number;
  private alerts = new Map<string, GuardianAlert>();
  private receipts: StoredReceipt[] = [];

  constructor(opts: KavachVaultAppOptions) {
    if (opts.owner.role !== "owner") throw new VaultError("config_error", "owner invoker must have role owner");
    if (opts.agent.role !== "agent") throw new VaultError("config_error", "agent invoker must have role agent");
    this.ownerInvoker = opts.owner;
    this.agentInvoker = opts.agent;
    this.notifier = opts.notifier;
    this.clock = opts.clock ?? (() => Math.floor(Date.now() / 1000));
    this.mode = opts.mode ?? "mock";
  }

  // -------------------------------------------------------------------------
  // Owner (guardian) operations
  // -------------------------------------------------------------------------

  async setPolicy(policy: Policy): Promise<SetPolicyResult> {
    return this.owner<SetPolicyResult>("set-policy", policy);
  }

  async status(): Promise<VaultStatus> {
    return this.owner<VaultStatus>("status", {});
  }

  /**
   * Right to erasure: delete the vault on-chain and clear every local alert and
   * receipt (the enclave chain resets to genesis, so the local chain log restarts too).
   */
  async forget(): Promise<ForgetResult> {
    const res = await this.owner<ForgetResult>("forget", {});
    this.alerts.clear();
    this.receipts = [];
    return res;
  }

  /** Erase the vault, then optionally re-seal a policy. */
  async reset(policy?: Policy): Promise<void> {
    await this.forget();
    if (policy) await this.setPolicy(policy);
  }

  // -------------------------------------------------------------------------
  // Payment check (delegated agent path)
  // -------------------------------------------------------------------------

  /**
   * Ask the vault about one payment. On HOLD this creates (or refreshes) a guardian
   * alert and notifies the guardian once per hold window.
   */
  async checkPayment(payment: PaymentRequest): Promise<CheckOutcome> {
    let res: CheckResult;
    try {
      res = await this.agentInvoker.invoke<CheckResult>("check-payment", payment);
    } catch (err) {
      throw toVaultError(err, "check-payment");
    }
    const chain = this.record(res, "agent");
    let alert: GuardianAlert | null = null;
    let notified = false;

    if (res.payment_id !== null) {
      const existing = this.alerts.get(res.payment_id) ?? null;
      if (res.verdict === "HOLD" && res.reasons.includes("guardian_approval_required")) {
        const at = res.receipt?.at ?? this.clock();
        if (existing === null) {
          alert = {
            payment_id: res.payment_id,
            amount_cents: res.receipt?.amount_cents ?? payment.amount_cents,
            currency: res.receipt?.currency ?? payment.currency,
            merchant: res.receipt?.merchant ?? payment.merchant,
            category: res.receipt?.category ?? payment.category,
            requested_at: at,
            expires_at: res.hold?.expires_at ?? at,
            status: "pending",
            notified: false,
            notifications: 0,
            self_approval_attempts: 0,
          };
          this.alerts.set(res.payment_id, alert);
          notified = await this.notify(alert);
        } else {
          alert = existing;
          if (existing.status === "expired" && res.hold) {
            // The contract refreshed an expired hold; the guardian must look again.
            existing.status = "pending";
            existing.expires_at = res.hold.expires_at;
            delete existing.resolution;
            notified = await this.notify(existing);
          } else if (existing.status === "pending" && res.hold && res.hold.expires_at !== existing.expires_at) {
            existing.expires_at = res.hold.expires_at;
            notified = await this.notify(existing);
          }
          if (res.reasons.includes("approval_requires_owner")) existing.self_approval_attempts += 1;
        }
      } else if (res.verdict === "ALLOW" && existing !== null) {
        if (existing.status === "pending" || existing.status === "expired") {
          existing.status = "approved";
          existing.resolution = {
            at: res.receipt?.at ?? this.clock(),
            verdict: "ALLOW",
            reasons: res.reasons,
            receipt_seq: res.receipt?.seq ?? null,
          };
          alert = existing;
        }
      }
    }

    return { ...res, alert, chain, notified };
  }

  // -------------------------------------------------------------------------
  // Guardian approval / decline
  // -------------------------------------------------------------------------

  /**
   * Approve a pending hold: an OWNER self-call to `check-payment` with
   * `guardian_approved: true` for the exact same payment details.
   */
  async approveHold(paymentId: string): Promise<ApproveOutcome> {
    const alert = this.alerts.get(paymentId);
    if (!alert) throw new VaultError("unknown_hold", `unknown hold: no guardian alert for payment_id ${paymentId}`);
    if (alert.status === "approved") throw new VaultError("already_resolved", `hold ${paymentId} was already approved`);
    if (alert.status === "declined") throw new VaultError("already_resolved", `hold ${paymentId} was declined by the guardian`);
    if (alert.status === "blocked") throw new VaultError("already_resolved", `hold ${paymentId} was blocked by the vault`);

    const req: PaymentRequest = {
      amount_cents: alert.amount_cents,
      currency: alert.currency,
      merchant: alert.merchant,
      category: alert.category,
      payment_id: alert.payment_id,
      guardian_approved: true,
    };
    let res: CheckResult;
    try {
      res = await this.ownerInvoker.invoke<CheckResult>("check-payment", req);
    } catch (err) {
      throw toVaultError(err, "check-payment");
    }
    const chain = this.record(res, "owner");
    const at = res.receipt?.at ?? this.clock();

    if (res.verdict === "ALLOW") {
      alert.status = "approved";
      alert.resolution = { at, verdict: "ALLOW", reasons: res.reasons, receipt_seq: res.receipt?.seq ?? null };
    } else if (res.verdict === "HOLD") {
      // Typically the stored hold had expired: the contract refreshed the window, so the
      // guardian has to approve once more. The alert stays pending with the new expiry.
      alert.status = "pending";
      if (res.hold) alert.expires_at = res.hold.expires_at;
    } else {
      alert.status = "blocked";
      alert.resolution = { at, verdict: "BLOCK", reasons: res.reasons, receipt_seq: res.receipt?.seq ?? null };
    }
    return { ...res, alert, chain, notified: false };
  }

  /**
   * Decline a pending hold locally. Honest limit: contract 0.1.1 has no on-chain
   * "decline" — the hold simply expires at `expires_at` (a later agent check of the
   * same payment still sees HOLD until then). Decline records the guardian's intent
   * so the app stops showing it.
   */
  async declineHold(paymentId: string, note?: string): Promise<GuardianAlert> {
    const alert = this.alerts.get(paymentId);
    if (!alert) throw new VaultError("unknown_hold", `unknown hold: no guardian alert for payment_id ${paymentId}`);
    if (alert.status === "approved") throw new VaultError("already_resolved", `hold ${paymentId} was already approved`);
    alert.status = "declined";
    alert.resolution = {
      at: this.clock(),
      verdict: null,
      reasons: ["declined_by_guardian"],
      receipt_seq: null,
      note:
        note ??
        "Declined in the guardian app. Contract 0.1.1 has no on-chain decline: the hold expires at its TTL unless approved.",
    };
    return alert;
  }

  // -------------------------------------------------------------------------
  // Local views
  // -------------------------------------------------------------------------

  /** Alerts with expiry refreshed against the clock; pending first, newest first. */
  listAlerts(opts: { includeResolved?: boolean } = {}): GuardianAlert[] {
    this.refreshExpiredAlerts();
    const all = [...this.alerts.values()];
    const pending = all.filter((a) => a.status === "pending").sort((a, b) => b.requested_at - a.requested_at);
    const resolved = all
      .filter((a) => a.status !== "pending")
      .sort((a, b) => (b.resolution?.at ?? b.requested_at) - (a.resolution?.at ?? a.requested_at));
    return opts.includeResolved === false ? pending : [...pending, ...resolved];
  }

  getAlert(paymentId: string): GuardianAlert | null {
    return this.alerts.get(paymentId) ?? null;
  }

  /** Reset every `pending` alert whose hold window has elapsed to `expired`. */
  refreshExpiredAlerts(): void {
    const now = this.clock();
    for (const alert of this.alerts.values()) {
      if (alert.status === "pending" && alert.expires_at <= now) {
        alert.status = "expired";
        alert.resolution = {
          at: alert.expires_at,
          verdict: null,
          reasons: ["hold_expired"],
          receipt_seq: null,
          note: "The hold window elapsed before the guardian approved.",
        };
      }
    }
  }

  listReceipts(): StoredReceipt[] {
    return [...this.receipts];
  }

  /** Recompute the SHA-256 chain over every receipt this app has recorded since genesis. */
  verify(): ChainVerification {
    const list = this.receipts.map((s) => s.receipt);
    const check = verifyChain(list);
    return {
      ok: check.ok,
      detail: check.detail,
      count: list.length,
      head: list.length > 0 ? list[list.length - 1].head : GENESIS,
    };
  }

  exportState(): AppStateSnapshot {
    return JSON.parse(
      JSON.stringify({ alerts: [...this.alerts.values()], receipts: this.receipts }),
    ) as AppStateSnapshot;
  }

  importState(snapshot: AppStateSnapshot): void {
    this.alerts = new Map(snapshot.alerts.map((a) => [a.payment_id, a]));
    this.receipts = [...snapshot.receipts];
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  private async owner<T>(fn: "set-policy" | "status" | "forget", input: unknown): Promise<T> {
    try {
      return await this.ownerInvoker.invoke<T>(fn, input);
    } catch (err) {
      throw toVaultError(err, fn);
    }
  }

  private record(res: CheckResult, caller: Role): ChainVerification {
    if (res.receipt !== null) {
      const receipt: Receipt = res.receipt;
      this.receipts.push({
        receipt,
        reasons: [...res.reasons],
        caller,
        recorded_at: this.clock(),
      });
    }
    return this.verify();
  }

  private async notify(alert: GuardianAlert): Promise<boolean> {
    if (!this.notifier) return false;
    try {
      await this.notifier.notify({ ...alert });
      alert.notified = true;
      alert.notifications += 1;
      return true;
    } catch {
      // A failed notification must never lose the verdict; the alert stays visible.
      return false;
    }
  }
}

/** Count alerts by status — used by the dashboard. */
export function alertCounts(alerts: GuardianAlert[]): Record<AlertStatus, number> {
  const counts: Record<AlertStatus, number> = { pending: 0, approved: 0, declined: 0, blocked: 0, expired: 0 };
  for (const a of alerts) counts[a.status] += 1;
  return counts;
}
