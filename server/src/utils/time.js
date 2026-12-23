const IST_OFFSET_MS = 330 * 60 * 1000; // India is UTC+5:30 all year (no daylight saving)

// "Yesterday" as an Indian calendar day: [start, end) in real UTC instants.
export function yesterdayRangeIST(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const startOfTodayIst = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
  const start = new Date(startOfTodayIst - 24 * 60 * 60 * 1000);
  const end = new Date(startOfTodayIst);
  const date = new Date(start.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  return { start, end, date };
}
