/**
 * Privacy-safe analytics event helper for OMRWallah.
 *
 * - Only dispatches events if Google Analytics 4 (`window.gtag`) is already loaded.
 * - Never invents a measurement ID or loads external scripts.
 * - Strips/forbids any personal information (names, answers, emails, roll numbers).
 * - Deduplicates rapid identical events within a short window to prevent double-counting.
 */

export type OMRAnalyticsEvent =
  | 'practice_started'
  | 'practice_completed'
  | 'pdf_downloaded'
  | 'omr_generated'
  | 'template_selected';

export interface OMRAnalyticsParams {
  exam_type?: string;
  template_id?: string;
  question_count?: number;
  options_count?: number;
  attempted_count?: number;
  accuracy_pct?: number;
  source_page?: string;
  action_type?: string;
}

declare global {
  interface Window {
    gtag?: (
      command: 'event' | 'config' | 'js',
      targetOrEvent: string | Date,
      params?: Record<string, string | number | boolean>
    ) => void;
  }
}

const recentEvents = new Map<string, number>();
const DEDUPE_WINDOW_MS = 1200;

export function trackOMREvent(
  eventName: OMRAnalyticsEvent,
  params: OMRAnalyticsParams = {}
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }

  // Whitelist strictly non-PII scalar attributes
  const safeParams: Record<string, string | number> = {};
  if (params.exam_type) safeParams.exam_type = String(params.exam_type).slice(0, 60);
  if (params.template_id) safeParams.template_id = String(params.template_id).slice(0, 60);
  if (typeof params.question_count === 'number' && Number.isFinite(params.question_count)) {
    safeParams.question_count = Math.round(params.question_count);
  }
  if (typeof params.options_count === 'number' && Number.isFinite(params.options_count)) {
    safeParams.options_count = Math.round(params.options_count);
  }
  if (typeof params.attempted_count === 'number' && Number.isFinite(params.attempted_count)) {
    safeParams.attempted_count = Math.round(params.attempted_count);
  }
  if (typeof params.accuracy_pct === 'number' && Number.isFinite(params.accuracy_pct)) {
    safeParams.accuracy_pct = Math.round(params.accuracy_pct);
  }
  if (params.source_page) safeParams.source_page = String(params.source_page).slice(0, 60);
  if (params.action_type) safeParams.action_type = String(params.action_type).slice(0, 40);

  const dedupeKey = `${eventName}:${JSON.stringify(safeParams)}`;
  const now = Date.now();
  const lastFired = recentEvents.get(dedupeKey);
  if (lastFired && now - lastFired < DEDUPE_WINDOW_MS) {
    return;
  }
  recentEvents.set(dedupeKey, now);

  try {
    window.gtag('event', eventName, safeParams);
  } catch {
    // Never interrupt user actions if analytics fails
  }
}
