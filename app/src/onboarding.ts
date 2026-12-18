/**
 * Household onboarding — org-funded user DIDs.
 *
 * A household member is a user DID attached to the Kavach Labs organisation and funded from the
 * organisation's own balance (or, as a fallback, the admin's tenant balance) so their household's
 * checks are billed to their own DID. That is the grant's traction metric: credits consumed across
 * unique DIDs.
 *
 *   admin: addOrganisationMember(orgDid, userDid)                     (org-admin gated)
 *   admin: fundAgent(userDid, toBaseUnits(credits), { fromOrg: orgDid })
 *
 * The org starts at 0 credits and only a cluster operator can top it up, so the live calls wait on
 * the next T3 test-credit top-up (see `BLOCKERS.md`). This module is transport-agnostic: the real
 * T3nClient satisfies `OrgAdminClient`; tests use a fake that records every call.
 *
 * Every step is recorded in a journal (`proof/onboarding_journal.json`) so a re-run never double
 * funds a DID: a DID that is already `funded` is skipped, and a DID that failed after the member
 * add resumes at the funding step.
 */

import fs from "node:fs";
import path from "node:path";
import { toBaseUnits } from "@terminal3/t3n-sdk";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The two org-admin operations the T3nClient exposes for onboarding a user DID. */
export interface OrgAdminClient {
  addOrganisationMember(orgDid: string, userDid: string, opts?: { setAsOriginator?: boolean }): Promise<void>;
  fundAgent(agentDid: string, amount: number, options?: { note?: string; fromOrg?: string }): Promise<{ seqNo: number }>;
}

export type FundingSource = "org" | "tenant";

export interface OnboardRequest {
  userDid: string;
  /** Human label for the dashboard (e.g. "Amma"). Defaults to "household". */
  label?: string;
  /** Whole credits to fund from the source balance. */
  credits: number;
  /** Free-form role tag stored in the journal. */
  role?: string;
}

export type OnboardingStatus = "pending" | "member-added" | "funded" | "failed";

export interface OnboardingEntry {
  userDid: string;
  label: string;
  role: string;
  credits: number;
  source: FundingSource;
  status: OnboardingStatus;
  member_added: boolean;
  funded: boolean;
  added_at?: string;
  funded_at?: string;
  seq_no?: number;
  error?: string;
}

export interface OnboardingJournal {
  org: string;
  updated: string;
  users: OnboardingEntry[];
}

export interface OnboardingPlanStep {
  call: "addOrganisationMember" | "fundAgent";
  args: Record<string, unknown>;
  note: string;
}

export interface OnboardingEvent {
  userDid: string;
  call: "addOrganisationMember" | "fundAgent";
  ok: boolean;
  detail: string;
}

export interface OnboardingRunOptions {
  orgDid: string;
  requests: OnboardRequest[];
  journal?: OnboardingJournal;
  /** Funding source: the org's own balance (`fromOrg`) or the admin's tenant balance. */
  source?: FundingSource;
  /** Ledger note for `fundAgent` (never a secret or PII — it is visible in usage feeds). */
  note?: string;
  /** ISO timestamp factory (injectable for deterministic tests). */
  now?: () => string;
  /** Stop at the first failure (default true) so a 0-balance source does not spam calls. */
  stopOnError?: boolean;
}

export interface OnboardingRunResult {
  journal: OnboardingJournal;
  events: OnboardingEvent[];
  skipped: string[];
  failed: Array<{ userDid: string; error: string }>;
  funded_credits: number;
}

export class OnboardingError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "OnboardingError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Validation + plan
// ---------------------------------------------------------------------------

const DID_RE = /^did:t3n:[0-9a-f]{40}$/;
const BARE_DID_RE = /^[0-9a-f]{40}$/;

/** Accept `did:t3n:<40 hex>` (any case) or a bare 40-hex DID; always returns the wire form. */
export function normaliseDid(input: string): string {
  const raw = String(input ?? "").trim().toLowerCase();
  if (DID_RE.test(raw)) return raw;
  if (BARE_DID_RE.test(raw)) return `did:t3n:${raw}`;
  throw new OnboardingError("invalid_did", `not a T3N DID (expected did:t3n:<40 hex>): ${String(input)}`);
}

/** Short display form: `did:t3n:6ec29eeb…32ed`. */
export function shortDid(did: string): string {
  const m = /^did:t3n:([0-9a-f]{40})$/.exec(did);
  if (!m) return did;
  return `did:t3n:${m[1].slice(0, 8)}…${m[1].slice(-4)}`;
}

export function validateRequest(req: OnboardRequest): OnboardRequest {
  const userDid = normaliseDid(req.userDid);
  const credits = Number(req.credits);
  if (!Number.isInteger(credits) || credits <= 0) {
    throw new OnboardingError("invalid_credits", `credits must be a positive whole number, got ${String(req.credits)}`);
  }
  if (credits > 1_000_000) {
    throw new OnboardingError("invalid_credits", `credits ${credits} is above the sane onboarding cap (1,000,000)`);
  }
  return {
    userDid,
    label: (req.label ?? "household").slice(0, 64),
    role: (req.role ?? "household").slice(0, 32),
    credits,
  };
}

/**
 * The exact two-call plan for one user DID. `source: "org"` uses `fromOrg: orgDid` (the flow T3
 * documents for org-funded users); `source: "tenant"` funds from the admin's own balance after the
 * membership edge exists (fallback when the org cannot be topped up).
 */
export function planOnboarding(
  req: OnboardRequest,
  orgDid: string,
  opts: { source?: FundingSource; note?: string } = {},
): OnboardingPlanStep[] {
  const org = normaliseDid(orgDid);
  const clean = validateRequest(req);
  const source = opts.source ?? "org";
  const amount = toBaseUnits(clean.credits);
  const note = opts.note ?? "Kavach household onboarding credit";
  const fundOptions: Record<string, unknown> = { note };
  if (source === "org") fundOptions.fromOrg = org;
  return [
    {
      call: "addOrganisationMember",
      args: { orgDid: org, userDid: clean.userDid },
      note: "attach the user DID to the organisation (org-admin gated)",
    },
    {
      call: "fundAgent",
      args: { agentDid: clean.userDid, amount, options: fundOptions },
      note: `${clean.credits} credits (${amount} base units) from the ${source === "org" ? "organisation" : "admin tenant"} balance`,
    },
  ];
}

export function describePlan(steps: OnboardingPlanStep[]): string[] {
  return steps.map((s, i) => {
    const args = s.args;
    if (s.call === "addOrganisationMember") {
      return `${i + 1}. addOrganisationMember(${shortDid(String(args.orgDid))}, ${shortDid(String(args.userDid))})`;
    }
    const o = (args.options ?? {}) as Record<string, unknown>;
    const opts = Object.entries(o)
      .map(([k, v]) => `${k}: ${typeof v === "string" && k !== "fromOrg" ? JSON.stringify(v) : typeof v === "string" ? shortDid(v) : v}`)
      .join(", ");
    return `${i + 1}. fundAgent(${shortDid(String(args.agentDid))}, ${String(args.amount)} base units, { ${opts} })`;
  });
}

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

export function emptyJournal(orgDid: string, now: string): OnboardingJournal {
  return { org: normaliseDid(orgDid), updated: now, users: [] };
}

export function readJournal(file: string): OnboardingJournal | null {
  if (!fs.existsSync(file)) return null;
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as OnboardingJournal;
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.users) || typeof parsed.org !== "string") {
    throw new OnboardingError("bad_journal", `not an onboarding journal: ${file}`);
  }
  return parsed;
}

/** Atomic write: temp file in the same directory, then rename. */
export function writeJournal(file: string, journal: OnboardingJournal): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(journal, null, 2)}\n`, { mode: 0o644 });
  fs.renameSync(tmp, file);
}

export interface JournalSummary {
  total: number;
  funded: number;
  failed: number;
  pending: number;
  funded_credits: number;
}

export function summariseJournal(journal: OnboardingJournal): JournalSummary {
  const out: JournalSummary = { total: journal.users.length, funded: 0, failed: 0, pending: 0, funded_credits: 0 };
  for (const u of journal.users) {
    if (u.funded) {
      out.funded += 1;
      out.funded_credits += u.credits;
    } else if (u.status === "failed") out.failed += 1;
    else out.pending += 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

/** A re-run against an existing membership edge is fine: treat "already a member" as done. */
export function isAlreadyMemberError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message ?? err);
  return /already\s+(a\s+)?member|already\s+attribut|membership\s+.*exists|attribution\s+.*exists|duplicate\s+member/i.test(msg);
}

function errorText(err: unknown): string {
  const e = err as { message?: string; code?: string; reason?: string };
  const parts = [e?.code, e?.reason, e?.message].filter((x) => typeof x === "string" && x !== "");
  return (parts.join(": ") || String(err)).slice(0, 300);
}

/**
 * Run the two-call onboarding for every request against an injected org-admin client.
 * Idempotent through the journal: funded DIDs are skipped, failed DIDs resume at the step that
 * failed. Never throws for a client error — it is recorded on the entry and returned in `failed`.
 */
export async function runOnboarding(
  client: OrgAdminClient,
  opts: OnboardingRunOptions,
): Promise<OnboardingRunResult> {
  const orgDid = normaliseDid(opts.orgDid);
  const source: FundingSource = opts.source ?? "org";
  const now = opts.now ?? (() => new Date().toISOString());
  const stopOnError = opts.stopOnError ?? true;
  const note = opts.note ?? "Kavach household onboarding credit";

  // Validate everything up front so a bad request cannot leave a half-onboarded batch.
  const requests = opts.requests.map(validateRequest);
  // Work on a copy so the caller's journal object is never mutated in place.
  const journal: OnboardingJournal = opts.journal
    ? {
        org: opts.journal.org || orgDid,
        updated: opts.journal.updated,
        users: opts.journal.users.map((u) => ({ ...u })),
      }
    : emptyJournal(orgDid, now());

  const events: OnboardingEvent[] = [];
  const skipped: string[] = [];
  const failed: Array<{ userDid: string; error: string }> = [];
  let fundedCredits = 0;
  let mutated = false;

  for (const req of requests) {
    let entry = journal.users.find((u) => u.userDid === req.userDid);
    if (entry?.funded) {
      skipped.push(req.userDid);
      events.push({ userDid: req.userDid, call: "fundAgent", ok: true, detail: "skipped — already funded in the journal" });
      continue;
    }
    if (!entry) {
      entry = {
        userDid: req.userDid,
        label: req.label ?? "household",
        role: req.role ?? "household",
        credits: req.credits,
        source,
        status: "pending",
        member_added: false,
        funded: false,
      };
      journal.users.push(entry);
      mutated = true;
    } else {
      entry.label = req.label ?? entry.label;
      entry.role = req.role ?? entry.role;
      entry.credits = req.credits;
      entry.source = source;
      delete entry.error;
    }

    // Step 1 — organisation membership edge.
    if (!entry.member_added) {
      try {
        await client.addOrganisationMember(orgDid, req.userDid);
        entry.member_added = true;
        entry.added_at = now();
        entry.status = "member-added";
        mutated = true;
        events.push({ userDid: req.userDid, call: "addOrganisationMember", ok: true, detail: "member added to org" });
      } catch (err) {
        if (isAlreadyMemberError(err)) {
          entry.member_added = true;
          entry.added_at = entry.added_at ?? now();
          entry.status = "member-added";
          mutated = true;
          events.push({
            userDid: req.userDid,
            call: "addOrganisationMember",
            ok: true,
            detail: "already a member — continuing to funding",
          });
        } else {
          const error = errorText(err);
          entry.status = "failed";
          entry.error = `addOrganisationMember: ${error}`;
          mutated = true;
          failed.push({ userDid: req.userDid, error: entry.error });
          events.push({ userDid: req.userDid, call: "addOrganisationMember", ok: false, detail: error });
          if (stopOnError) break;
          continue;
        }
      }
    }

    // Step 2 — fund the user DID from the org (or tenant) balance.
    const fundOptions: { note: string; fromOrg?: string } = { note };
    if (source === "org") fundOptions.fromOrg = orgDid;
    try {
      const res = await client.fundAgent(req.userDid, toBaseUnits(req.credits), fundOptions);
      entry.funded = true;
      entry.status = "funded";
      entry.funded_at = now();
      entry.seq_no = res?.seqNo;
      delete entry.error;
      mutated = true;
      fundedCredits += req.credits;
      events.push({
        userDid: req.userDid,
        call: "fundAgent",
        ok: true,
        detail: `${req.credits} credits from the ${source} balance (ledger seq ${String(res?.seqNo ?? "?")})`,
      });
    } catch (err) {
      const error = errorText(err);
      entry.status = "failed";
      entry.error = `fundAgent: ${error}`;
      mutated = true;
      failed.push({ userDid: req.userDid, error: entry.error });
      events.push({ userDid: req.userDid, call: "fundAgent", ok: false, detail: error });
      if (stopOnError) break;
    }
  }

  if (mutated) journal.updated = now();
  return { journal, events, skipped, failed, funded_credits: fundedCredits };
}
