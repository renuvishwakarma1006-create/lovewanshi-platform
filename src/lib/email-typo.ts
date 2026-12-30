/**
 * Finds a slip of the finger in an email address: name@gamil.com, name@gmailcom, name@23gmail.com. An email to such an
 * address never arrives, and the person waits for nothing. It only asks; the address can always be kept as it is.
 */
const KNOWN = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'rediffmail.com', 'icloud.com'];
/** Real providers that look like one of the above. */
const REAL = new Set([...KNOWN, 'googlemail.com', 'ymail.com', 'yahoo.in', 'yahoo.co.in', 'yahoo.co.uk', 'outlook.in', 'live.com', 'live.in', 'msn.com', 'mail.com', 'email.com', 'gmx.com', 'aol.com', 'me.com', 'rediff.com', 'zoho.com', 'zohomail.in', 'zohomail.com', 'proton.me', 'protonmail.com']);

/** How many letters are wrong, missing, too many or swapped with the next one. */
function slips(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** The address the person most likely meant, or null when nothing looks wrong. */
export function likelyEmail(typed: string): string | null {
  const [name, domain, more] = typed.trim().toLowerCase().split('@');
  if (!name || !domain || more !== undefined || REAL.has(domain)) return null;
  const digits = domain.match(/^(\d+)(.+)$/); // the @ was typed before the last numbers: name@23gmail.com
  if (digits && REAL.has(digits[2])) return `${name}${digits[1]}@${digits[2]}`;
  if (/^gmail(\.|$)/.test(domain)) return `${name}@gmail.com`;
  const best = KNOWN.map((k) => ({ k, n: slips(domain, k) })).sort((a, b) => a.n - b.n)[0];
  return best.n <= 2 ? `${name}@${best.k}` : null;
}
