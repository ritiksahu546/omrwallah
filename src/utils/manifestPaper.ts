import PUBLISHED_CMS_ROUTES from '../data/publishedCmsRoutes.json';
import { sanitizePublicPaperTitle } from './publicTitle';

export interface ManifestPaperEntry {
  kind: 'pyq' | 'cbt' | 'mock';
  examSlug: string;
  slug: string;
  path: string;
  routeKey: string;
  title?: string;
  examName?: string;
  isFreeDemo?: boolean;
  // Catalog se aaye real paper facts (jo na ho wo absent rehta hai).
  totalQuestions?: number;
  durationMinutes?: number;
  year?: number | string;
  language?: string;
  updatedAt?: string;
}

const MANIFEST_ROUTES: ManifestPaperEntry[] = (
  Array.isArray((PUBLISHED_CMS_ROUTES as { routes?: ManifestPaperEntry[] })?.routes)
    ? (PUBLISHED_CMS_ROUTES as { routes: ManifestPaperEntry[] }).routes
    : []
).map((entry) => ({ ...entry, title: sanitizePublicPaperTitle(entry.title) }));

/**
 * Build-time manifest lookup so prerendered paper pages show the real paper
 * title + Test Pass locked state even when the live catalog has not loaded
 * yet (instead of a misleading "Paper Unavailable").
 */
export function findManifestPaper(
  kind: 'pyq' | 'cbt' | 'mock',
  examSlug: string,
  slug: string
): ManifestPaperEntry | null {
  return (
    MANIFEST_ROUTES.find(
      (entry) => entry.kind === kind && entry.examSlug === examSlug && entry.slug === slug
    ) || null
  );
}

/**
 * Result page ke liye: usi exam ka free demo paper (pehle dusra mode —
 * PYQ result par CBT demo, CBT result par PYQ demo — fir same mode).
 * Current paper khud demo ho to use chhod kar dusra demo, na mile to null.
 */
export function findFreeDemoManifestPaper(
  examSlug: string,
  preferKind: 'pyq' | 'cbt',
  excludeSlug?: string
): ManifestPaperEntry | null {
  if (!examSlug) return null;
  const demos = MANIFEST_ROUTES.filter(
    (entry) =>
      entry.examSlug === examSlug &&
      entry.isFreeDemo === true &&
      entry.slug !== excludeSlug &&
      entry.title
  );
  return demos.find((entry) => entry.kind === preferKind) || demos[0] || null;
}

/** Same exam ke dusre published papers — related internal links ke liye. */
export function listManifestPapers(
  kind: 'pyq' | 'cbt' | 'mock',
  examSlug: string,
  excludeSlug?: string,
  limit = 8
): ManifestPaperEntry[] {
  const sameExam = MANIFEST_ROUTES.filter(
    (entry) => entry.kind === kind && entry.examSlug === examSlug && entry.title
  );
  if (sameExam.length <= limit + 1) {
    return sameExam.filter((entry) => entry.slug !== excludeSlug).slice(0, limit);
  }
  // Har page par wahi pehle 8 links na hon: current paper ke aas-paas ke
  // papers (wrap-around) do, taaki internal linking poore exam me bante.
  const currentIndex = Math.max(
    0,
    sameExam.findIndex((entry) => entry.slug === excludeSlug)
  );
  const related: ManifestPaperEntry[] = [];
  for (let step = 1; related.length < limit && step <= sameExam.length; step++) {
    const entry = sameExam[(currentIndex + step) % sameExam.length];
    if (entry.slug !== excludeSlug) related.push(entry);
  }
  return related;
}
