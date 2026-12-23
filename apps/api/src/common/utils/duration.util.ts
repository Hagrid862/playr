const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/**
 * Parses a duration such as "15m", "7d" or "3600" (plain number = seconds, like jsonwebtoken)
 * into milliseconds. Throws on anything it cannot read, so a typo fails at startup/first use.
 */
export function parseDurationMs(value: string): number {
  const match = /^\s*(\d+)\s*(ms|s|m|h|d|w)?\s*$/i.exec(value);
  if (!match) {
    throw new Error(`Invalid duration: "${value}"`);
  }
  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase() ?? 's';
  return amount * UNIT_MS[unit];
}
