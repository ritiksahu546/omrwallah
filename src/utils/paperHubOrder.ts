/**
 * Hub card order (2026-12-30): pehle koi sorting thi hi nahi, card order
 * catalog ke order par chalta tha — har load par badal jata tha aur FREE
 * DEMO kabhi page 2 par chala jata tha. Ab deterministic: demo pehle,
 * fir latest year, fir latest examDate/createdAt, fir title/slug.
 */
export interface HubOrderPaper {
  id?: string;
  slug?: string;
  title?: string;
  year?: number;
  examDate?: string;
  createdAt?: string;
  isFreeDemo?: boolean;
}

function parseMs(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

export function sortPapersForHub<T extends HubOrderPaper>(
  papers: T[],
  demoIds?: Set<string> | null
): T[] {
  // demoIds diya gaya ho to wahi sach hai: cached payload ka baked
  // isFreeDemo flag sample par atka ho to bhi sample pehla card nahi
  // banega (CTET OMR demo re-test bug, 30 Dec).
  const isDemo = (p: T) =>
    demoIds
      ? typeof p.id === 'string' && demoIds.has(p.id)
      : p.isFreeDemo === true;
  return [...papers].sort((a, b) => {
    const aDemo = isDemo(a);
    const bDemo = isDemo(b);
    if (aDemo !== bDemo) return aDemo ? -1 : 1;
    const aYear = Number(a.year) || 0;
    const bYear = Number(b.year) || 0;
    if (aYear !== bYear) return bYear - aYear;
    const aExam = parseMs(a.examDate);
    const bExam = parseMs(b.examDate);
    if (aExam !== bExam) return bExam - aExam;
    const aCreated = parseMs(a.createdAt);
    const bCreated = parseMs(b.createdAt);
    if (aCreated !== bCreated) return bCreated - aCreated;
    const aTitle = String(a.title || '');
    const bTitle = String(b.title || '');
    if (aTitle !== bTitle) return aTitle < bTitle ? -1 : 1;
    const aKey = String(a.slug || a.id || '');
    const bKey = String(b.slug || b.id || '');
    if (aKey !== bKey) return aKey < bKey ? -1 : 1;
    return 0;
  });
}
