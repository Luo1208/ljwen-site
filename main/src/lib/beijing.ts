// Current civil time in UTC+8. Read the shifted date with UTC accessors only.
export function beijingDate(now = Date.now()): Date {
  return new Date(now + 8 * 60 * 60 * 1000);
}

export function beijingTime(): string {
  return beijingDate().toISOString().slice(11, 16);
}
