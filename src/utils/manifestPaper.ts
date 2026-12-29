import PUBLISHED_CMS_ROUTES from '../data/publishedCmsRoutes.json';

export interface ManifestPaperEntry {
  kind: 'pyq' | 'cbt' | 'mock';
  examSlug: string;
  slug: string;
  path: string;
  routeKey: string;
  title?: string;
  examName?: string;
  isFreeDemo?: boolean;
}

const MANIFEST_ROUTES: ManifestPaperEntry[] = Array.isArray(
  (PUBLISHED_CMS_ROUTES as { routes?: ManifestPaperEntry[] })?.routes
)
  ? (PUBLISHED_CMS_ROUTES as { routes: ManifestPaperEntry[] }).routes
  : [];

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
