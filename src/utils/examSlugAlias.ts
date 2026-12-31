/**
 * MP TET Varg 3 ke live papers canonical 'mp-tet' slug par hain
 * (/pyq/mp-tet/... SEO URL wahi rahega). DB me alag 'mptet-varg-3'
 * exam row bhi hai jiske paas 0 papers hain — student use chun kar
 * 'Papers jald' par atak jata tha. Jab tak Varg 3 slug par asal papers
 * na aayein, khali duplicate row chhupao aur purana slug canonical
 * 'mp-tet' par le jao. Papers migrate ho jayein to alias apne aap band.
 */
export const MP_TET_CANONICAL_SLUG = 'mp-tet';
export const MP_TET_VARG3_ALIAS_SLUG = 'mptet-varg-3';

export function paperCountsByExamSlug(
  papers: Array<{ examSlug?: string | null }>
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const paper of papers || []) {
    const slug = String(paper?.examSlug || '').trim().toLowerCase();
    if (slug) counts.set(slug, (counts.get(slug) || 0) + 1);
  }
  return counts;
}

export function isMpTetVarg3AliasActive(counts?: Map<string, number>): boolean {
  if (!counts) return true;
  return (counts.get(MP_TET_CANONICAL_SLUG) || 0) > 0 && (counts.get(MP_TET_VARG3_ALIAS_SLUG) || 0) === 0;
}

export function canonicalExamSlug(
  slug: string | null | undefined,
  counts?: Map<string, number>
): string {
  const clean = String(slug || '').trim().toLowerCase();
  if (clean === MP_TET_VARG3_ALIAS_SLUG && isMpTetVarg3AliasActive(counts)) {
    return MP_TET_CANONICAL_SLUG;
  }
  return clean;
}

export function examDisplayName(slug: string | null | undefined, name: string | null | undefined, counts?: Map<string, number>): string {
  const clean = String(slug || '').trim().toLowerCase();
  if (clean === MP_TET_CANONICAL_SLUG && isMpTetVarg3AliasActive(counts)) {
    return 'MP TET Varg 3';
  }
  return String(name || slug || '');
}

/** Student-facing exam list: khali duplicate Varg 3 row hatao, canonical row ka sahi naam dikhao. */
export function visibleExamsForPaperCounts<T extends { slug?: string; name?: string; shortName?: string }>(
  exams: T[],
  counts: Map<string, number>
): T[] {
  const aliasActive = isMpTetVarg3AliasActive(counts);
  return (exams || [])
    .filter((exam) => !(aliasActive && String(exam?.slug || '').toLowerCase() === MP_TET_VARG3_ALIAS_SLUG))
    .map((exam) =>
      aliasActive && String(exam?.slug || '').toLowerCase() === MP_TET_CANONICAL_SLUG
        ? { ...exam, name: 'MP TET Varg 3', shortName: 'MP TET Varg 3' }
        : exam
    );
}
