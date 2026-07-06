/** User wants every listed appointment cancelled. */
export function looksLikeCancelAll(text: string): boolean {
  const t = text.trim();
  return (
    /(?:שניהם|את\s+שניהם|את\s+שתיהן|כולם|כולן|הכל|את\s+כולם|את\s+הכל)/u.test(
      t,
    ) || /^(?:1\s*[-–]\s*2|1,2|1\s+ו\s*2)$/u.test(t)
  );
}

/** 1-based indices from "1", "1 ו-2", etc. */
export function parseCancelPickIndices(
  text: string,
  max: number,
): number[] {
  const t = text.trim();
  const nums = [...t.matchAll(/(?:^|[\s,])(\d{1,2})(?:[\s,]|$)/gu)]
    .map((m) => parseInt(m[1]!, 10))
    .filter((n) => n >= 1 && n <= max);
  return [...new Set(nums)];
}

export type AwaitCancelPickSummary = {
  appointmentIds: string[];
};

export function parseAwaitCancelPickSummary(
  summary: string,
): AwaitCancelPickSummary | null {
  try {
    const parsed = JSON.parse(summary) as AwaitCancelPickSummary;
    if (
      !Array.isArray(parsed.appointmentIds) ||
      parsed.appointmentIds.length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveCancelPickIndices(
  text: string,
  count: number,
): number[] | 'all' | null {
  if (looksLikeCancelAll(text)) {
    return 'all';
  }
  const indices = parseCancelPickIndices(text, count);
  return indices.length > 0 ? indices : null;
}
