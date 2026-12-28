/**
 * Stable subject identity for aggregation.
 *
 * The same subject reaches the dashboard under slightly different names
 * (e.g. "Child Development and Pedagogy" vs "Child Development & Pedagogy",
 * different casing, extra spaces or punctuation). Aggregating by the raw
 * name splits one subject into two rows, so every aggregation keys on
 * normalizeSubjectKey() and displays canonicalSubjectName().
 */

const CANONICAL_SUBJECT_NAMES: Record<string, string> = {
  'child development and pedagogy': 'Child Development & Pedagogy',
};

/** Normalized aggregation key: "Child Development & Pedagogy" and
 *  "child development and pedagogy" both become
 *  "child development and pedagogy". */
export function normalizeSubjectKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Display name for a subject: known aliases get one canonical spelling,
 *  everything else keeps its own cleaned-up name. */
export function canonicalSubjectName(name: string): string {
  const cleaned = (name || '').trim().replace(/\s+/g, ' ').replace(/\s*&\s*/g, ' & ');
  return CANONICAL_SUBJECT_NAMES[normalizeSubjectKey(cleaned)] || cleaned;
}
