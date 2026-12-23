import { OMRSectionConfig } from '../types/omr';

export interface PostDownloadRecommendation {
  id: string;
  name: string;
  questionsCount: number;
  optionsCount: number;
  durationMinutes: number;
  examType?: string;
  sections?: OMRSectionConfig[];
  sourcePage: string;
  filename?: string;
}

export const PDF_DOWNLOADED_EVENT = 'omrwallah:pdf-downloaded';

/**
 * Estimates a realistic default exam timer based on question count when a
 * downloaded sheet does not specify an explicit duration.
 */
export function inferPracticeDurationMinutes(questionsCount: number): number {
  if (questionsCount <= 25) return 20;
  if (questionsCount <= 50) return 45;
  if (questionsCount <= 100) return 90;
  if (questionsCount <= 120) return 120;
  if (questionsCount <= 150) return 150;
  return 180;
}

/**
 * Broadcasts a non-intrusive post-download practice recommendation after a PDF
 * download succeeds or begins. Never blocks or interrupts the download flow.
 */
export function notifyPdfDownloaded(rec: Omit<PostDownloadRecommendation, 'durationMinutes'> & { durationMinutes?: number }): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
    return;
  }
  const detail: PostDownloadRecommendation = {
    ...rec,
    durationMinutes:
      typeof rec.durationMinutes === 'number' && rec.durationMinutes > 0
        ? rec.durationMinutes
        : inferPracticeDurationMinutes(rec.questionsCount),
  };
  try {
    window.dispatchEvent(new CustomEvent<PostDownloadRecommendation>(PDF_DOWNLOADED_EVENT, { detail }));
  } catch {
    // Non-fatal in constrained environments
  }
}
