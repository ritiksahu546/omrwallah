/**
 * Public display ke liye paper title saaf karo.
 * Kuch imported titles me internal source note chipki hai, jaise
 * "UPPSC PCS Prelims 2025 — GS Paper-1 (CIZU-1-23 key booklet 2471441) (OMR)".
 * Booklet code/number student ke kaam ka nahi — display se hatao,
 * data title waise ka waisa rehta hai.
 */
export function sanitizePublicPaperTitle(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\s*\([^)]*\bkey booklet\b[^)]*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
