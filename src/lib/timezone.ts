/**
 * Convert a hotel's local wall-clock date and time into a UTC ISO timestamp.
 * Uses the IANA timezone database exposed by Intl, including DST offsets.
 */
export function localDateTimeToUtc(date: string, time: string, timezone: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  if (![year, month, day, hour, minute].every(Number.isFinite) ||
      month < 1 || month > 12 || day < 1 || day > 31 ||
      hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error("The local date or time is invalid.");
  }

  const targetUtc = Date.UTC(year, month - 1, day, hour, minute);
  const normalized = new Date(targetUtc);
  if (normalized.getUTCFullYear() !== year || normalized.getUTCMonth() !== month - 1 ||
      normalized.getUTCDate() !== day) {
    throw new Error("The local date is invalid.");
  }
  let guess = targetUtc;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone || "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  // Checkout times are daytime values, avoiding DST's ambiguous midnight edge.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(guess))
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, Number(part.value)]),
    ) as Record<string, number>;
    const representedUtc = Date.UTC(
      parts.year, parts.month - 1, parts.day, parts.hour, parts.minute,
    );
    const correction = targetUtc - representedUtc;
    guess += correction;
    if (correction === 0) break;
  }
  return new Date(guess).toISOString();
}
