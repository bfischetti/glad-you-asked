/** How long the owner can be away before App lock asks again. */
const AWAY_MS = 60_000;

/** Whether App lock asks again on return. If the phone's clock went back, it can't tell: it does. */
export function locksOnReturn(leftAt: Date, now: Date): boolean {
  const away = now.getTime() - leftAt.getTime();
  return away > AWAY_MS || away < 0;
}
