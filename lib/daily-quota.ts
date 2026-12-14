export type QuotaBucket = { day: string; count: number };

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// One bucket per visitor. A new UTC day starts the count over.
export function nextDailyCount(stored: QuotaBucket | undefined, day: string, limit: number) {
  const count = stored?.day === day ? stored.count : 0;
  if (!Number.isInteger(limit) || limit < 1 || count >= limit) {
    return { result: "daily" as const, stored: stored?.day === day ? stored : { day, count } };
  }
  const next = { day, count: count + 1 };
  return { result: "allowed" as const, stored: next };
}
