/** Guardian notification helpers (console/memory today; Telegram/push later). */

import { formatMoney } from "./dashboard.ts";
import type { GuardianAlert, GuardianNotifier } from "./types.ts";

export function formatAlertMessage(a: GuardianAlert): string {
  return (
    `PAUSE — approval needed: ${formatMoney(a.amount_cents, a.currency)} at ${a.merchant} (${a.category}), ` +
    `ref ${a.payment_id}. The hold expires at ${new Date(a.expires_at * 1000).toISOString()}. ` +
    `Approve or decline in the guardian dashboard.`
  );
}

export class MemoryNotifier implements GuardianNotifier {
  readonly messages: string[] = [];
  readonly alerts: GuardianAlert[] = [];

  notify(alert: GuardianAlert): void {
    this.alerts.push(JSON.parse(JSON.stringify(alert)) as GuardianAlert);
    this.messages.push(formatAlertMessage(alert));
  }
}

export class ConsoleNotifier implements GuardianNotifier {
  readonly messages: string[] = [];
  private log: (line: string) => void;

  constructor(log: (line: string) => void = (l) => console.log(l)) {
    this.log = log;
  }

  notify(alert: GuardianAlert): void {
    const msg = formatAlertMessage(alert);
    this.messages.push(msg);
    this.log(`[guardian-notify] ${msg}`);
  }
}
