/** Deterministic unix-seconds clock for offline demos and tests. */
export class ManualClock {
  private secs: number;

  constructor(startSecs: number) {
    this.secs = startSecs;
  }

  now = (): number => this.secs;

  advance(secs: number): void {
    this.secs += secs;
  }

  set(secs: number): void {
    this.secs = secs;
  }
}
