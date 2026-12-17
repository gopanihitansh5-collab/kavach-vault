/**
 * Shared types for the Kavach Voice → KavachVault app integration.
 *
 * The shapes mirror the deployed TEE contract `z:<tenant>:pausevault` 0.1.1
 * (contract_id 1315). See `contract/src/logic.rs` and `STEP7_CONTRACT.md`.
 */

export type Verdict = "ALLOW" | "HOLD" | "BLOCK";
export type Role = "owner" | "agent";
export type VaultFunction = "set-policy" | "check-payment" | "status" | "forget";

export interface Policy {
  currency: string;
  auto_approve_cents: number;
  hold_limit_cents: number;
  monthly_limit_cents: number;
  allowed_categories: string[];
  allowed_merchants?: string[];
  blocked_merchants?: string[];
  daily_limit?: number;
  hold_ttl_secs?: number;
}

export interface PaymentRequest {
  amount_cents: number;
  currency: string;
  merchant: string;
  category: string;
  payment_id?: string;
  guardian_approved?: boolean;
}

export interface HoldView {
  amount_cents: number;
  expires_at: number;
  merchant: string;
  category: string;
}

export interface Receipt {
  seq: number;
  at: number;
  verdict: Verdict;
  amount_cents: number;
  currency: string;
  merchant: string;
  category: string;
  payment_id: string;
  prev_head: string;
  head: string;
}

export interface CheckResult {
  verdict: Verdict;
  reasons: string[];
  payment_id: string | null;
  hold: HoldView | null;
  receipt: Receipt | null;
  custom?: { vault_op: string; verdict?: string; reason?: string };
}

export interface SetPolicyResult {
  policy_set: true;
  custom?: { vault_op: string };
}

export interface ForgetResult {
  deleted: number;
  complete: boolean;
  custom?: { vault_op: string };
}

export interface VaultStatus {
  has_policy: boolean;
  policy: Policy | null;
  month: string;
  spent_cents: number;
  txn_count: number;
  day: string;
  day_txn_count: number;
  monthly_remaining_cents: number | null;
  chain: { seq: number; head: string };
  custom?: { vault_op: string };
}

/** One caller-scoped view of the vault contract: the owner's self-calls or the delegated agent. */
export interface VaultInvoker {
  readonly role: Role;
  invoke<T = unknown>(fn: VaultFunction, input?: unknown): Promise<T>;
}

/** Error with a stable machine-readable code (contract validation, grant refusal, transport). */
export class VaultError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "VaultError";
    this.code = code;
  }
}

/** A guardian notification target (Telegram, push, console…). The app only needs `notify`. */
export interface GuardianNotifier {
  notify(alert: GuardianAlert): Promise<void> | void;
}

export type AlertStatus = "pending" | "approved" | "declined" | "blocked" | "expired";

export interface GuardianAlert {
  payment_id: string;
  amount_cents: number;
  currency: string;
  merchant: string;
  category: string;
  /** When the agent asked (unix seconds, from the first HOLD receipt). */
  requested_at: number;
  /** When the on-chain hold expires unless the owner approves (unix seconds). */
  expires_at: number;
  status: AlertStatus;
  notified: boolean;
  notifications: number;
  self_approval_attempts: number;
  resolution?: {
    at: number;
    verdict: Verdict | null;
    reasons: string[];
    receipt_seq: number | null;
    note?: string;
  };
}

export interface StoredReceipt {
  receipt: Receipt;
  reasons: string[];
  caller: Role;
  recorded_at: number;
}

export interface ChainVerification {
  ok: boolean;
  detail: string;
  count: number;
  head: string;
}

export interface CheckOutcome extends CheckResult {
  /** Guardian alert touched by this check (created/updated when verdict is HOLD). */
  alert: GuardianAlert | null;
  /** Chain verification after appending this receipt. */
  chain: ChainVerification;
  /** True when this HOLD triggered a new guardian notification. */
  notified: boolean;
}

export interface ApproveOutcome extends CheckOutcome {
  alert: GuardianAlert;
}
