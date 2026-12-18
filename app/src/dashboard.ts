/**
 * Guardian dashboard: a model builder + a dependency-free HTML renderer.
 *
 * The page is the "guardian alert screen" of Kavach Voice: pending holds with
 * Approve / Decline buttons, the sealed policy summary, the monthly ledger, the
 * receipt hash chain, and a feed of every verdict. It is served offline by
 * `demoServer.ts` against the mock vault for demos/judging, and can be rendered
 * from a live app instance once credits are back.
 */

import type { KavachVaultApp } from "./vaultClient.ts";
import { alertCounts } from "./vaultClient.ts";
import type {
  AlertStatus,
  ChainVerification,
  GuardianAlert,
  Policy,
  StoredReceipt,
  VaultStatus,
  Verdict,
} from "./types.ts";

export interface DashboardModel {
  generated_at: number;
  product: "Pause";
  mode: "mock" | "live";
  policy: Policy | null;
  status: VaultStatus;
  chain: ChainVerification;
  alerts: { pending: GuardianAlert[]; resolved: GuardianAlert[] };
  alert_counts: Record<AlertStatus, number>;
  receipts: StoredReceipt[];
  totals: { checks: number; allow: number; hold: number; block: number };
}

export async function buildDashboardModel(app: KavachVaultApp, clock?: () => number): Promise<DashboardModel> {
  const status = await app.status();
  const chain = app.verify();
  const allAlerts = app.listAlerts({ includeResolved: true });
  const receipts = app.listReceipts();
  const totals = { checks: receipts.length, allow: 0, hold: 0, block: 0 };
  for (const r of receipts) {
    if (r.receipt.verdict === "ALLOW") totals.allow += 1;
    else if (r.receipt.verdict === "HOLD") totals.hold += 1;
    else totals.block += 1;
  }
  return {
    generated_at: (clock ?? (() => Math.floor(Date.now() / 1000)))(),
    product: "Pause",
    mode: app.mode,
    policy: status.policy,
    status,
    chain,
    alerts: {
      pending: allAlerts.filter((a) => a.status === "pending"),
      resolved: allAlerts.filter((a) => a.status !== "pending"),
    },
    alert_counts: alertCounts(allAlerts),
    receipts,
    totals,
  };
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

const SYMBOLS: Record<string, string> = { GBP: "£", USD: "$", EUR: "€", INR: "₹" };

export function formatMoney(cents: number, currency: string): string {
  const sym = SYMBOLS[currency];
  const whole = (cents / 100).toFixed(2);
  return sym ? `${sym}${whole}` : `${currency} ${whole}`;
}

export function formatTime(secs: number): string {
  if (!secs) return "—";
  return `${new Date(secs * 1000).toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

function formatIn(secs: number, now: number): string {
  const d = secs - now;
  if (d <= 0) return "expired";
  if (d < 3600) return `in ${Math.max(1, Math.round(d / 60))} min`;
  if (d < 86_400) return `in ${(d / 3600).toFixed(1)} h`;
  return `in ${(d / 86_400).toFixed(1)} days`;
}

export function escapeHtml(s: unknown): string {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function shortHead(h: string): string {
  return h.length > 20 ? `${h.slice(0, 12)}…${h.slice(-6)}` : h;
}

const VERDICT_CLASS: Record<Verdict, string> = { ALLOW: "v-allow", HOLD: "v-hold", BLOCK: "v-block" };
const STATUS_CLASS: Record<AlertStatus, string> = {
  pending: "s-pending",
  approved: "s-approved",
  declined: "s-declined",
  expired: "s-expired",
  blocked: "s-blocked",
};

// ---------------------------------------------------------------------------
// HTML renderer
// ---------------------------------------------------------------------------

export function renderDashboardHtml(model: DashboardModel): string {
  const now = model.generated_at;
  const p = model.policy;
  const st = model.status;

  const pendingHtml =
    model.alerts.pending.length === 0
      ? `<p class="empty">No payments are waiting for your approval.</p>`
      : model.alerts.pending
          .map((a) => {
            const selfAttempts =
              a.self_approval_attempts > 0
                ? `<span class="chip chip-warn">agent self-approval blocked ×${a.self_approval_attempts}</span>`
                : "";
            return `
        <article class="alert" data-payment="${escapeHtml(a.payment_id)}">
          <div class="alert-main">
            <div class="alert-amount">${escapeHtml(formatMoney(a.amount_cents, a.currency))}</div>
            <div class="alert-meta">
              <strong>${escapeHtml(a.merchant)}</strong> · ${escapeHtml(a.category)} · ref <code>${escapeHtml(a.payment_id)}</code>
              ${selfAttempts}
            </div>
            <div class="alert-time">requested ${escapeHtml(formatTime(a.requested_at))} · hold expires ${escapeHtml(formatTime(a.expires_at))} (${escapeHtml(formatIn(a.expires_at, now))})</div>
          </div>
          <div class="alert-actions">
            <form method="post" action="/api/approve">
              <input type="hidden" name="payment_id" value="${escapeHtml(a.payment_id)}">
              <button class="btn btn-approve" type="submit">Approve payment</button>
            </form>
            <form method="post" action="/api/dismiss">
              <input type="hidden" name="payment_id" value="${escapeHtml(a.payment_id)}">
              <button class="btn btn-ghost" type="submit">Decline</button>
            </form>
          </div>
        </article>`;
          })
          .join("\n");

  const resolvedRows =
    model.alerts.resolved.length === 0
      ? ""
      : `<details class="resolved"><summary>Resolved alerts (${model.alerts.resolved.length})</summary>
         <table class="table">
           <thead><tr><th>Ref</th><th>Merchant</th><th>Amount</th><th>Outcome</th><th>Reasons</th><th>When</th></tr></thead>
           <tbody>
           ${model.alerts.resolved
             .map(
               (a) => `<tr>
                 <td><code>${escapeHtml(a.payment_id)}</code></td>
                 <td>${escapeHtml(a.merchant)} <span class="dim">· ${escapeHtml(a.category)}</span></td>
                 <td>${escapeHtml(formatMoney(a.amount_cents, a.currency))}</td>
                 <td><span class="badge ${STATUS_CLASS[a.status]}">${escapeHtml(a.status)}</span></td>
                 <td class="dim">${escapeHtml((a.resolution?.reasons ?? []).join(", "))}</td>
                 <td class="dim">${escapeHtml(formatTime(a.resolution?.at ?? a.requested_at))}</td>
               </tr>`,
             )
             .join("\n")}
           </tbody>
         </table>
       </details>`;

  const policyHtml = p
    ? `<dl class="kv">
        <dt>Currency</dt><dd>${escapeHtml(p.currency)}</dd>
        <dt>Auto-approve up to</dt><dd>${escapeHtml(formatMoney(p.auto_approve_cents, p.currency))}</dd>
        <dt>Guardian approval up to</dt><dd>${escapeHtml(formatMoney(p.hold_limit_cents, p.currency))}</dd>
        <dt>Monthly budget</dt><dd>${escapeHtml(formatMoney(p.monthly_limit_cents, p.currency))}</dd>
        <dt>Daily transactions</dt><dd>${p.daily_limit === undefined ? "no cap" : escapeHtml(p.daily_limit)}</dd>
        <dt>Allowed categories</dt><dd>${p.allowed_categories.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join(" ")}</dd>
        <dt>Allowed merchants</dt><dd>${p.allowed_merchants ? p.allowed_merchants.map((m) => `<span class="chip">${escapeHtml(m)}</span>`).join(" ") : `<span class="dim">any</span>`}</dd>
        <dt>Blocked merchants</dt><dd>${(p.blocked_merchants ?? []).length > 0 ? p.blocked_merchants!.map((m) => `<span class="chip chip-block">${escapeHtml(m)}</span>`).join(" ") : `<span class="dim">none</span>`}</dd>
        <dt>Hold window</dt><dd>${escapeHtml(Math.round((p.hold_ttl_secs ?? 86_400) / 3600))} h</dd>
      </dl>
      <p class="note">These values live in the T3N enclave (private map <code>z:…:vault</code>, contract-only). The payment agent can only call <code>check-payment</code> and never receives them.</p>`
    : `<p class="empty">No policy is sealed yet.</p>
       <form method="post" action="/api/set-policy"><button class="btn" type="submit">Seal the demo family policy</button></form>`;

  const spentPct =
    p && p.monthly_limit_cents > 0 ? Math.min(100, Math.round((st.spent_cents / p.monthly_limit_cents) * 100)) : 0;

  const ledgerHtml = p
    ? `<div class="ledger-line"><span class="big">${escapeHtml(formatMoney(st.spent_cents, p.currency))}</span>
         <span class="dim">of ${escapeHtml(formatMoney(p.monthly_limit_cents, p.currency))} this month (${escapeHtml(st.month)})</span></div>
       <div class="bar"><div class="bar-fill" style="width:${spentPct}%"></div></div>
       <dl class="kv">
         <dt>Remaining</dt><dd>${escapeHtml(formatMoney(st.monthly_remaining_cents ?? 0, p.currency))}</dd>
         <dt>Charged payments</dt><dd>${st.txn_count}</dd>
         <dt>Today</dt><dd>${escapeHtml(st.day || "—")} · ${st.day_txn_count}${p.daily_limit === undefined ? "" : ` / ${p.daily_limit}`} charge(s)</dd>
       </dl>`
    : `<p class="empty">Nothing to show until a policy is sealed.</p>`;

  const chainPill = model.chain.ok
    ? `<span class="badge s-approved">✓ chain verified from genesis</span>`
    : `<span class="badge s-blocked">✗ chain check failed</span>`;

  const receiptsRows =
    model.receipts.length === 0
      ? `<p class="empty">No receipts yet. Run a payment check to add the first one.</p>`
      : `<table class="table">
          <thead><tr><th>#</th><th>When</th><th>Caller</th><th>Ref</th><th>Merchant · category</th><th>Amount</th><th>Verdict</th><th>Reasons</th><th>Head</th></tr></thead>
          <tbody>
          ${model.receipts
            .slice()
            .reverse()
            .map((s) => {
              const r = s.receipt;
              return `<tr>
                <td>${r.seq}</td>
                <td class="dim">${escapeHtml(formatTime(r.at))}</td>
                <td>${escapeHtml(s.caller)}</td>
                <td><code>${escapeHtml(r.payment_id || "—")}</code></td>
                <td>${escapeHtml(r.merchant)} <span class="dim">· ${escapeHtml(r.category)}</span></td>
                <td>${escapeHtml(formatMoney(r.amount_cents, r.currency))}</td>
                <td><span class="badge ${VERDICT_CLASS[r.verdict]}">${escapeHtml(r.verdict)}</span></td>
                <td class="dim">${escapeHtml(s.reasons.join(", "))}</td>
                <td><code title="${escapeHtml(r.head)}">${escapeHtml(shortHead(r.head))}</code></td>
              </tr>`;
            })
            .join("\n")}
          </tbody>
        </table>`;

  const modeBanner =
    model.mode === "mock"
      ? `<div class="banner banner-mock"><strong>Offline demo mode.</strong> Verdicts on this page come from the local TypeScript mock of the contract. The live contract is <code>z:…:pausevault</code> 0.1.1 (id 1315) inside a T3N enclave; the mock is checked against the Rust logic by the test suite.</div>`
      : `<div class="banner banner-live"><strong>Live testnet.</strong> Every verdict on this page came from the T3N enclave contract <code>z:…:pausevault</code> 0.1.1 (id 1315).</div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pause — guardian dashboard</title>
<style>
  :root {
    --bg: #0c1016; --panel: #141a23; --panel-2: #1a2230; --line: #253041;
    --txt: #e8eef7; --dim: #8fa0b8; --accent: #56d4a0; --hold: #f2b455; --block: #f26d6d; --blue: #6aa7ff;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--txt);
    font: 15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.88em;
    background: #0a0e14; border: 1px solid var(--line); border-radius: 5px; padding: 1px 5px; }
  header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between;
    padding: 18px 28px; border-bottom: 1px solid var(--line); background: #0e131b; }
  .brand { font-size: 22px; font-weight: 700; letter-spacing: 0.2px; }
  .brand .logo { color: var(--accent); }
  .brand .sub { font-size: 13px; font-weight: 400; color: var(--dim); margin-left: 10px; }
  .mode { font-size: 12px; border: 1px solid var(--line); border-radius: 999px; padding: 4px 10px; color: var(--dim); }
  .header-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .navlink { color: var(--blue); text-decoration: none; font-size: 13px; border: 1px solid var(--line);
    border-radius: 999px; padding: 4px 10px; }
  .navlink:hover { border-color: var(--blue); }
  main { max-width: 1180px; margin: 0 auto; padding: 22px 20px 60px; }
  .banner { border-radius: 10px; padding: 10px 14px; font-size: 13px; margin-bottom: 18px; border: 1px solid var(--line); }
  .banner-mock { background: #1d1a10; border-color: #4a3c18; color: #f3d99c; }
  .banner-live { background: #0f1f18; border-color: #1f4a37; color: #a7edcb; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 18px; }
  .stat { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
  .stat .label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; color: var(--dim); }
  .stat .value { font-size: 24px; font-weight: 700; margin-top: 4px; }
  .stat .hint { font-size: 12px; color: var(--dim); margin-top: 2px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 860px) { .grid { grid-template-columns: 1fr; } }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 18px; }
  .card.wide { grid-column: 1 / -1; }
  .card h2 { margin: 0 0 12px; font-size: 16px; letter-spacing: 0.3px; }
  .card h2 .count { color: var(--dim); font-weight: 400; margin-left: 6px; }
  .alert { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px;
    background: var(--panel-2); border: 1px solid #4a3c18; border-left: 4px solid var(--hold);
    border-radius: 10px; padding: 14px 16px; margin-bottom: 10px; }
  .alert-amount { font-size: 26px; font-weight: 700; }
  .alert-meta { color: var(--txt); margin-top: 2px; }
  .alert-time { color: var(--dim); font-size: 12.5px; margin-top: 4px; }
  .alert-actions { display: flex; gap: 8px; align-items: center; }
  .btn { background: var(--accent); color: #06130d; border: 0; border-radius: 9px; padding: 9px 14px;
    font-weight: 650; font-size: 14px; cursor: pointer; }
  .btn:hover { filter: brightness(1.07); }
  .btn-ghost { background: transparent; color: var(--dim); border: 1px solid var(--line); }
  .btn-ghost:hover { color: var(--txt); border-color: var(--dim); }
  .badge { display: inline-block; font-size: 11.5px; font-weight: 700; letter-spacing: 0.4px;
    border-radius: 999px; padding: 2px 9px; text-transform: uppercase; }
  .v-allow, .s-approved { background: #123326; color: #7ee2b7; }
  .v-hold, .s-pending { background: #3a2b10; color: #f4c56d; }
  .v-block, .s-blocked { background: #3b1616; color: #f59494; }
  .s-declined, .s-expired { background: #222b38; color: #a9b8cc; }
  .chip { display: inline-block; font-size: 12px; background: #0e141d; border: 1px solid var(--line);
    border-radius: 999px; padding: 1px 8px; margin: 1px 2px; color: #c3d0e2; }
  .chip-block { border-color: #4c2222; color: #f0a0a0; }
  .chip-warn { border-color: #4a3c18; color: #f4c56d; margin-left: 6px; }
  dl.kv { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0; }
  dl.kv dt { color: var(--dim); }
  dl.kv dd { margin: 0; }
  .ledger-line { margin-bottom: 8px; }
  .ledger-line .big { font-size: 24px; font-weight: 700; margin-right: 6px; }
  .bar { height: 8px; background: #0e141d; border-radius: 999px; overflow: hidden; margin-bottom: 12px; }
  .bar-fill { height: 100%; background: linear-gradient(90deg, var(--accent), var(--hold)); }
  .table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .table th { text-align: left; color: var(--dim); font-weight: 600; font-size: 12px; text-transform: uppercase;
    letter-spacing: 0.4px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .table td { padding: 8px; border-bottom: 1px solid #1b2432; vertical-align: top; }
  .table tr:last-child td { border-bottom: 0; }
  .dim { color: var(--dim); }
  .empty { color: var(--dim); margin: 4px 0 10px; }
  .note { color: var(--dim); font-size: 12.5px; margin: 12px 0 0; }
  .sim { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; align-items: end; }
  .sim label { display: flex; flex-direction: column; font-size: 12px; color: var(--dim); gap: 4px; }
  .sim input { background: #0a0e14; border: 1px solid var(--line); color: var(--txt); border-radius: 8px;
    padding: 8px 10px; font-size: 14px; width: 100%; }
  .presets { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .presets form { display: inline; }
  .preset { background: #0e141d; color: #c3d0e2; border: 1px solid var(--line); border-radius: 999px;
    padding: 6px 12px; font-size: 12.5px; cursor: pointer; }
  .preset:hover { border-color: var(--accent); color: var(--txt); }
  .resolved { margin-top: 14px; }
  .resolved summary { cursor: pointer; color: var(--dim); margin-bottom: 8px; }
  footer { max-width: 1180px; margin: 0 auto; padding: 0 20px 36px; color: var(--dim); font-size: 12px; }
  .row-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
</style>
</head>
<body>
<header>
  <div class="brand"><span class="logo">◈</span>Pause <span class="sub">Kavach Family Vault · guardian dashboard</span></div>
  <div class="header-right">
    <a class="navlink" href="/traction">Traction →</a>
    <a class="navlink" href="/judge">Judge proof pack →</a>
    <div class="mode">${model.mode === "mock" ? "offline mock" : "T3N testnet · contract 1315"}</div>
  </div>
</header>
<main>
  ${modeBanner}

  <div class="stats">
    <div class="stat">
      <div class="label">Pending approvals</div>
      <div class="value" style="color:${model.alerts.pending.length ? "var(--hold)" : "var(--accent)"}">${model.alerts.pending.length}</div>
      <div class="hint">holds waiting for the guardian</div>
    </div>
    <div class="stat">
      <div class="label">Spent this month</div>
      <div class="value">${p ? escapeHtml(formatMoney(st.spent_cents, p.currency)) : "—"}</div>
      <div class="hint">${p ? `of ${escapeHtml(formatMoney(p.monthly_limit_cents, p.currency))} · remaining ${escapeHtml(formatMoney(st.monthly_remaining_cents ?? 0, p.currency))}` : "no policy sealed"}</div>
    </div>
    <div class="stat">
      <div class="label">Verdicts</div>
      <div class="value">${model.totals.checks}</div>
      <div class="hint"><span class="badge v-allow">ALLOW ${model.totals.allow}</span> <span class="badge v-hold">HOLD ${model.totals.hold}</span> <span class="badge v-block">BLOCK ${model.totals.block}</span></div>
    </div>
    <div class="stat">
      <div class="label">Receipt chain</div>
      <div class="value">#${st.chain.seq}</div>
      <div class="hint">${chainPill}</div>
    </div>
  </div>

  <div class="grid">
    <section class="card wide" id="alerts">
      <h2>Guardian approvals <span class="count">${model.alerts.pending.length} pending</span></h2>
      ${pendingHtml}
      ${resolvedRows}
    </section>

    <section class="card" id="policy">
      <h2>Sealed policy</h2>
      ${policyHtml}
    </section>

    <section class="card" id="ledger">
      <h2>Monthly ledger</h2>
      ${ledgerHtml}
    </section>

    <section class="card" id="chain">
      <h2>Receipt chain</h2>
      <dl class="kv">
        <dt>Chain seq</dt><dd>${st.chain.seq}</dd>
        <dt>Head</dt><dd><code id="chain-head" title="${escapeHtml(st.chain.head)}">${escapeHtml(shortHead(st.chain.head))}</code></dd>
        <dt>Verification</dt><dd>${chainPill}</dd>
        <dt>Detail</dt><dd class="dim">${escapeHtml(model.chain.detail)}</dd>
      </dl>
      <p class="note">Each receipt: <code>head = SHA-256(prev_head + canonical_body)</code>. Recompute with <code>receipts.ts</code>; the enclave keeps the same head at <code>c:&lt;did&gt;</code>.</p>
    </section>

    <section class="card" id="simulate">
      <h2>Ask the vault about a payment <span class="count">agent path</span></h2>
      <form class="sim" method="post" action="/api/check">
        <label>Amount (cents)<input name="amount_cents" type="number" min="1" value="4200" required></label>
        <label>Merchant<input name="merchant" value="school-fees" required></label>
        <label>Category<input name="category" value="education" required></label>
        <label>Currency<input name="currency" value="GBP" maxlength="3" required></label>
        <label>Payment id<input name="payment_id" placeholder="auto" pattern="[a-z0-9][a-z0-9_-]*"></label>
        <button class="btn" type="submit">Check payment</button>
      </form>
      <div class="presets">
        <form method="post" action="/api/check"><input type="hidden" name="amount_cents" value="1250"><input type="hidden" name="merchant" value="tesco"><input type="hidden" name="category" value="groceries"><input type="hidden" name="currency" value="GBP"><button class="preset" type="submit">£12.50 groceries → ALLOW</button></form>
        <form method="post" action="/api/check"><input type="hidden" name="amount_cents" value="4200"><input type="hidden" name="merchant" value="school-fees"><input type="hidden" name="category" value="education"><input type="hidden" name="currency" value="GBP"><button class="preset" type="submit">£42 school fees → HOLD</button></form>
        <form method="post" action="/api/check"><input type="hidden" name="amount_cents" value="12000"><input type="hidden" name="merchant" value="tesco"><input type="hidden" name="category" value="groceries"><input type="hidden" name="currency" value="GBP"><button class="preset" type="submit">£120 groceries → BLOCK</button></form>
        <form method="post" action="/api/check"><input type="hidden" name="amount_cents" value="900"><input type="hidden" name="merchant" value="bet365"><input type="hidden" name="category" value="groceries"><input type="hidden" name="currency" value="GBP"><button class="preset" type="submit">£9 at bet365 → BLOCK</button></form>
      </div>
    </section>

    <section class="card wide" id="receipts">
      <div class="row-actions">
        <h2>Verdicts &amp; receipts <span class="count">${model.receipts.length} total</span></h2>
        <form method="post" action="/api/reset"><button class="btn btn-ghost" type="submit">Reset demo vault</button></form>
      </div>
      ${receiptsRows}
    </section>
  </div>
</main>
<footer>
  Pause · Kavach Family Vault — the AI can't see your money, your rules, or your family's safe word. It can only ask, and get a receipt.
  Contract <code>pausevault</code> 0.1.1 (id 1315) · receipt verifier <code>receipts.ts</code> · page generated ${escapeHtml(formatTime(now))}.
</footer>
</body>
</html>`;
}
