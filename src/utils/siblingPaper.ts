/**
 * OMR paper ka sibling CBT paper dhundho (2026-12-30): OMR record aksar
 * key-only hota hai, usi paper ka CBT record full-text hota hai. Workspace
 * left panel ka paper PDF/text sibling ke questions se ban sakta hai.
 *
 * Match pakka hona chahiye — galat paper ka text dikhana key-only note se
 * zyada bura hai. Isliye sirf ye rule:
 * - same examSlug + same year
 * - slug ke tokens (mode token cbt/omr/pyq aur set/series clause hata kar)
 *   bilkul barabar; dono taraf set/series letter ho aur alag ho to reject
 *   (alag set = alag question order)
 * - exactly ek candidate; ambiguity par null
 * Live catalog (300 papers) par ye 93/205 OMR ko unique sibling deta hai,
 * jisme 89 exact slug-base match hain.
 */
export interface SiblingCandidatePaper {
  id?: string;
  slug?: string;
  examSlug?: string;
  year?: number;
}

function slugTokens(slug: string): { tokens: Set<string>; setLetter: string | null } {
  const parts = String(slug || '')
    .toLowerCase()
    .split('-')
    .filter(Boolean);
  const tokens = new Set<string>();
  let setLetter: string | null = null;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === 'set' || part === 'series') {
      const next = parts[i + 1];
      if (next && next.length === 1) {
        setLetter = next;
        i++;
      }
      continue;
    }
    if (part === 'cbt' || part === 'omr' || part === 'pyq') continue;
    tokens.add(part);
  }
  return { tokens, setLetter };
}

export function findSiblingCbtPaper<T extends SiblingCandidatePaper>(
  omrPaper: SiblingCandidatePaper,
  cbtCandidates: T[]
): T | null {
  if (!omrPaper?.slug || !omrPaper.examSlug) return null;
  const own = slugTokens(omrPaper.slug);
  if (own.tokens.size === 0) return null;
  const matches = cbtCandidates.filter((candidate) => {
    if (!candidate?.slug) return false;
    if (candidate.id && omrPaper.id && candidate.id === omrPaper.id) return false;
    if (candidate.examSlug !== omrPaper.examSlug) return false;
    if (Number(candidate.year) !== Number(omrPaper.year)) return false;
    const other = slugTokens(candidate.slug);
    if (own.setLetter && other.setLetter && own.setLetter !== other.setLetter) return false;
    if (own.tokens.size !== other.tokens.size) return false;
    for (const token of own.tokens) {
      if (!other.tokens.has(token)) return false;
    }
    return true;
  });
  return matches.length === 1 ? matches[0] : null;
}
