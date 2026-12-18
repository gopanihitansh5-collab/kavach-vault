/**
 * Offline demo server for the Pause guardian dashboard.
 *
 *   npx tsx app/src/demoServer.ts        → http://127.0.0.1:8787
 *
 * Runs the app workflow against MockVaultWorld (no credits, no network), seeded with
 * the demo family policy from contract/examples/policy.json. Every verdict, alert and
 * receipt is produced by the same KavachVaultApp code that talks to the live TEE
 * contract — only the invoker differs.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ManualClock } from "./clock.ts";
import { buildDashboardModel, renderDashboardHtml } from "./dashboard.ts";
import { buildJudgeModel, renderJudgeHtml } from "./judge.ts";
import { buildTractionModel, renderTractionHtml } from "./traction.ts";
import { MockVaultWorld } from "./mockVault.ts";
import { ConsoleNotifier } from "./notifiers.ts";
import { KavachVaultApp } from "./vaultClient.ts";
import { VaultError, type PaymentRequest, type Policy } from "./types.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const PROOF_CONTENT_TYPES: Record<string, string> = {
  ".log": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

export interface DemoServerOptions {
  /** Policy used by the "Seal the demo family policy" and "Reset" actions. */
  demoPolicy?: Policy;
  clock?: () => number;
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(data) });
  res.end(data);
}

function sendHtml(res: http.ServerResponse, status: number, html: string): void {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "content-length": Buffer.byteLength(html) });
  res.end(html);
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 64 * 1024) throw new VaultError("payload_too_large", "request body too large");
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  const type = String(req.headers["content-type"] ?? "");
  if (type.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new VaultError("bad_request", "JSON body must be an object");
      }
      return parsed as Record<string, unknown>;
    } catch (e) {
      if (e instanceof VaultError) throw e;
      throw new VaultError("bad_request", "invalid JSON body");
    }
  }
  return Object.fromEntries(new URLSearchParams(raw).entries());
}

export function createDemoServer(app: KavachVaultApp, opts: DemoServerOptions = {}): http.Server {
  const clock = opts.clock ?? (() => Math.floor(Date.now() / 1000));

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const accept = String(req.headers.accept ?? "");
      const contentType = String(req.headers["content-type"] ?? "");
      const wantsJson = accept.includes("application/json") || contentType.includes("application/json");

      if (req.method === "GET" && url.pathname === "/") {
        const model = await buildDashboardModel(app, clock);
        sendHtml(res, 200, renderDashboardHtml(model));
        return;
      }
      if (req.method === "GET" && url.pathname === "/judge") {
        const model = buildJudgeModel(REPO_ROOT, clock);
        sendHtml(res, 200, renderJudgeHtml(model));
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/judge") {
        sendJson(res, 200, buildJudgeModel(REPO_ROOT, clock));
        return;
      }
      if (req.method === "GET" && url.pathname === "/traction") {
        const model = buildTractionModel(REPO_ROOT, { now: clock() });
        sendHtml(res, 200, renderTractionHtml(model));
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/traction") {
        sendJson(res, 200, buildTractionModel(REPO_ROOT, { now: clock() }));
        return;
      }
      if (req.method === "GET" && url.pathname.startsWith("/proof/")) {
        let name = "";
        try {
          name = decodeURIComponent(url.pathname.slice("/proof/".length));
        } catch {
          sendJson(res, 404, { error: "not_found" });
          return;
        }
        const ext = path.extname(name).toLowerCase();
        if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith(".") || name.includes("..") || !PROOF_CONTENT_TYPES[ext]) {
          sendJson(res, 404, { error: "not_found" });
          return;
        }
        const file = path.join(REPO_ROOT, "proof", name);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          sendJson(res, 404, { error: "not_found" });
          return;
        }
        const data = fs.readFileSync(file);
        res.writeHead(200, { "content-type": PROOF_CONTENT_TYPES[ext], "content-length": data.length });
        res.end(data);
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/state") {
        sendJson(res, 200, await buildDashboardModel(app, clock));
        return;
      }
      if (req.method === "GET" && url.pathname === "/health") {
        sendJson(res, 200, { ok: true, mode: app.mode, product: "Pause" });
        return;
      }

      if (req.method === "POST") {
        const body = await readBody(req);
        let result: unknown;
        let status = 200;

        if (url.pathname === "/api/check") {
          const payment: PaymentRequest = {
            amount_cents: Number(body.amount_cents),
            currency: String(body.currency ?? "GBP").toUpperCase(),
            merchant: String(body.merchant ?? "tesco").toLowerCase(),
            category: String(body.category ?? "groceries").toLowerCase(),
          };
          if (typeof body.payment_id === "string" && body.payment_id.trim() !== "") {
            payment.payment_id = body.payment_id.trim();
          }
          result = await app.checkPayment(payment);
        } else if (url.pathname === "/api/approve") {
          result = await app.approveHold(String(body.payment_id ?? ""));
        } else if (url.pathname === "/api/dismiss") {
          result = await app.declineHold(String(body.payment_id ?? ""));
        } else if (url.pathname === "/api/set-policy") {
          const policy = (body.policy as Policy | undefined) ?? opts.demoPolicy;
          if (!policy) throw new VaultError("bad_request", "no policy supplied and no demo policy configured");
          result = await app.setPolicy(typeof policy === "string" ? (JSON.parse(policy) as Policy) : policy);
        } else if (url.pathname === "/api/reset") {
          await app.reset(opts.demoPolicy);
          result = { reset: true, policy_sealed: Boolean(opts.demoPolicy) };
        } else {
          sendJson(res, 404, { error: "not_found" });
          return;
        }

        if (wantsJson) {
          sendJson(res, status, result);
        } else {
          res.writeHead(303, { Location: "/" });
          res.end();
        }
        return;
      }

      sendJson(res, 404, { error: "not_found" });
    } catch (err) {
      const e = err as VaultError & { status?: number };
      const status =
        e instanceof VaultError && ["invalid_payment", "invalid_policy", "bad_request", "unknown_hold", "already_resolved"].includes(e.code)
          ? 400
          : 500;
      sendJson(res, status, { error: String(e?.message ?? err), code: e?.code ?? "error" });
    }
  });
}

/** Build an offline demo app (mock vault + console notifier) with the demo policy sealed. */
export async function buildDemoApp(opts: { policy: Policy; clock?: ManualClock; notify?: boolean }): Promise<{
  app: KavachVaultApp;
  world: MockVaultWorld;
}> {
  const clock = opts.clock ?? new ManualClock(Math.floor(Date.now() / 1000));
  const world = new MockVaultWorld({ clock: clock.now });
  const notifier = opts.notify === false ? undefined : new ConsoleNotifier();
  const app = new KavachVaultApp({
    owner: world.owner(),
    agent: world.agent(),
    notifier,
    clock: clock.now,
    mode: "mock",
  });
  await app.setPolicy(opts.policy);
  return { app, world };
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const policy = JSON.parse(fs.readFileSync(path.join(repoRoot, "contract/examples/policy.json"), "utf8")) as Policy;
  const { app } = await buildDemoApp({ policy });
  const server = createDemoServer(app, { demoPolicy: policy });
  const port = Number(process.env.PORT ?? 8787);
  server.listen(port, "127.0.0.1", () => {
    console.log(`Pause guardian dashboard (offline mock): http://127.0.0.1:${port}`);
  });
}
