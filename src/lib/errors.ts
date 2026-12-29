/**
 * Error text for the screen. Sentences written for people (from our own database functions and forms)
 * are shown as they are; technical database or network text is replaced by a general sentence.
 */
const TECHNICAL = /violates |suitable key|wrong key type|duplicate key|invalid input|syntax error|relation "|column |schema cache|function .*(does not exist|not unique)|operator does not|JSON object|statement timeout|deadlock|lock timeout|out of range|null value in|JWT|PGRST|unexpected token|Unexpected token/i;

export function publicError(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const m = (typeof e === 'string' ? e : (e as { message?: string } | null)?.message ?? '').replace(/^.*?ERROR:\s*/, '').trim();
  if (!m) return fallback;
  if (/Failed to fetch|NetworkError|Load failed|network request failed/i.test(m)) return 'Could not reach the server. Check your internet connection and try again.';
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do that.';
  return TECHNICAL.test(m) ? fallback : m;
}
