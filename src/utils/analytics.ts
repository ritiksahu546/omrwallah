/**
 * Privacy-safe Google Analytics 4 (GA4) utility for OMRWallah.
 *
 * - Connected to Google tag G-BRCKWGNR3M (Stream ID 15780011611) initialized once in index.html.
 * - Handles accurate SPA route-change `page_view` tracking with strict duplicate prevention.
 * - Enforces Google Consent Mode v2 + user opt-out preference + browser GPC/DNT signals.
 * - Strictly whitelists non-PII event parameters and strips query/hash strings from URLs so
 *   personal info, student answers, emails, and roll numbers are never sent to GA4.
 */

export const GA_MEASUREMENT_ID = 'G-BRCKWGNR3M';
export const GA_STREAM_ID = '15780011611';
export const ANALYTICS_CONSENT_STORAGE_KEY = 'omrwallah_analytics_consent';

export type AnalyticsConsentStatus = 'granted' | 'denied';

export type OMRAnalyticsEvent =
  | 'omr_created'
  | 'pdf_downloaded'
  | 'template_downloaded'
  | 'practice_started'
  | 'practice_resumed'
  | 'practice_completed'
  | 'result_viewed'
  | 'scanner_used'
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

type GtagCommand = 'event' | 'config' | 'js' | 'consent' | 'set';

declare global {
  interface Navigator {
    globalPrivacyControl?: boolean;
  }

  interface Window {
    __OMRWALLAH_GA4_INITIALIZED__?: boolean;
    dataLayer?: unknown[];
    doNotTrack?: string;
    gtag?: (
      command: GtagCommand,
      targetOrEvent: string | Date,
      params?: Record<string, string | number | boolean>
    ) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const recentEvents = new Map<string, number>();
const DEDUPE_WINDOW_MS = 1200;

let lastTrackedPagePath: string | null = null;
let lastTrackedPageAt = 0;
let hasSentInitialPageView = false;

const AI_REFERRER_DOMAINS: Array<{ match: string; source: string }> = [
  { match: 'chatgpt.com', source: 'chatgpt' },
  { match: 'chat.openai.com', source: 'chatgpt' },
  { match: 'openai.com', source: 'openai' },
  { match: 'perplexity.ai', source: 'perplexity' },
  { match: 'claude.ai', source: 'claude' },
  { match: 'gemini.google.com', source: 'gemini' },
  { match: 'copilot.microsoft.com', source: 'copilot' },
  { match: 'meta.ai', source: 'meta_ai' },
  { match: 'grok.com', source: 'grok' },
  { match: 'you.com', source: 'you' },
  { match: 'phind.com', source: 'phind' },
];

/**
 * Identifies known AI search/answer engine referrals from a referrer URL
 * without reading or transmitting any query strings or personal data.
 */
export function detectAIReferrer(referrerUrl?: string): {
  aiReferrer?: string;
  cleanReferrer?: string;
} {
  const raw =
    typeof referrerUrl === 'string'
      ? referrerUrl
      : typeof document !== 'undefined'
      ? document.referrer || ''
      : '';
  if (!raw) return {};

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    // Strip path/query/hash to avoid leaking any PII from external referrer URLs
    const cleanReferrer = `${parsed.protocol}//${host}/`;
    const matched = AI_REFERRER_DOMAINS.find(
      (entry) => host === entry.match || host.endsWith(`.${entry.match}`)
    );
    return {
      aiReferrer: matched?.source,
      cleanReferrer,
    };
  } catch {
    return {};
  }
}

/**
 * Checks whether the visitor's browser has Global Privacy Control (GPC) or
 * Do Not Track (DNT) enabled.
 */
export function isBrowserPrivacySignalEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator;
  const gpc = Boolean(nav && nav.globalPrivacyControl === true);
  const dnt =
    (nav && (nav.doNotTrack === '1' || nav.doNotTrack === 'yes')) ||
    window.doNotTrack === '1';
  return gpc || dnt;
}

/**
 * Returns the effective analytics consent status for the current visitor.
 * Priority: explicit stored user choice > browser GPC/DNT signal > default 'granted'.
 */
export function getAnalyticsConsent(): AnalyticsConsentStatus {
  if (typeof window === 'undefined') return 'denied';
  try {
    const saved = window.localStorage?.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    if (saved === 'denied') return 'denied';
    if (saved === 'granted') return 'granted';
  } catch {
    // Ignore storage access errors in restricted privacy contexts
  }
  return isBrowserPrivacySignalEnabled() ? 'denied' : 'granted';
}

/**
 * Returns true only when analytics storage is consented and GA is not disabled.
 */
export function hasAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  if (window[`ga-disable-${GA_MEASUREMENT_ID}`] === true) {
    return false;
  }
  return getAnalyticsConsent() === 'granted';
}

/**
 * Updates analytics consent preference, persists it locally, toggles Google's
 * native disable flag, and notifies Google Consent Mode v2.
 */
export function setAnalyticsConsent(status: AnalyticsConsentStatus): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(ANALYTICS_CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore storage write errors
  }

  window[`ga-disable-${GA_MEASUREMENT_ID}`] = status === 'denied';

  if (typeof window.gtag === 'function') {
    try {
      window.gtag('consent', 'update', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: status,
      });
    } catch {
      // Never interrupt user actions if analytics fails
    }
  }
}

/**
 * Normalizes a route/path for GA4 while stripping query parameters and hash
 * fragments so sensitive parameters can never leak.
 */
export function sanitizePagePath(rawPath: string): string {
  const withoutQueryOrHash = String(rawPath || '/')
    .split(/[?#]/)[0]
    .trim();
  const withLeadingSlash = withoutQueryOrHash.startsWith('/')
    ? withoutQueryOrHash
    : `/${withoutQueryOrHash}`;
  const collapsed = withLeadingSlash.replace(/\/{2,}/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1).slice(0, 120);
  }
  return collapsed.slice(0, 120) || '/';
}

function sanitizeSafeLabel(value: string, maxLen: number): string | undefined {
  const cleaned = String(value).trim();
  if (!cleaned) return undefined;
  // Never allow email-like strings or obvious PII patterns into GA parameters
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(cleaned)) {
    return undefined;
  }
  return cleaned.slice(0, maxLen);
}

/**
 * Sends a single deduplicated GA4 `page_view` event for SPA route changes
 * (including initial load, since `send_page_view: false` is configured in index.html).
 */
export function trackPageView(pagePath: string, pageTitle?: string): void {
  if (
    typeof window === 'undefined' ||
    typeof window.gtag !== 'function' ||
    !hasAnalyticsConsent()
  ) {
    return;
  }

  const cleanPath = sanitizePagePath(pagePath);
  const now = Date.now();

  // Prevent duplicate page views for identical consecutive route renders (e.g. React StrictMode)
  if (lastTrackedPagePath === cleanPath && now - lastTrackedPageAt < 3000) {
    return;
  }
  if (lastTrackedPagePath === cleanPath) {
    return;
  }

  lastTrackedPagePath = cleanPath;
  lastTrackedPageAt = now;

  const origin =
    window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://omrwallah.in';
  const safeTitle = sanitizeSafeLabel(
    pageTitle || (typeof document !== 'undefined' ? document.title : '') || 'OMRWallah',
    120
  );

  const isInitialLanding = !hasSentInitialPageView;
  hasSentInitialPageView = true;

  const referralMeta = isInitialLanding ? detectAIReferrer() : {};
  const pageViewParams: Record<string, string | number | boolean> = {
    send_to: GA_MEASUREMENT_ID,
    page_path: cleanPath,
    page_location: `${origin}${cleanPath}`,
    ...(safeTitle ? { page_title: safeTitle } : {}),
  };

  // Attach sanitized landing referrer & AI engine label directly to the existing initial page_view
  // (never fires a separate or duplicate analytics event)
  if (isInitialLanding && referralMeta.cleanReferrer) {
    pageViewParams.page_referrer = referralMeta.cleanReferrer;
  }
  if (isInitialLanding && referralMeta.aiReferrer) {
    pageViewParams.ai_referrer = referralMeta.aiReferrer;
  }

  try {
    window.gtag('event', 'page_view', pageViewParams);
  } catch {
    // Never interrupt navigation if analytics fails
  }
}

/**
 * Dispatches a privacy-safe custom GA4 event with strictly whitelisted
 * non-PII scalar parameters and short-window deduplication.
 */
export function trackOMREvent(
  eventName: OMRAnalyticsEvent,
  params: OMRAnalyticsParams = {}
): void {
  if (
    typeof window === 'undefined' ||
    typeof window.gtag !== 'function' ||
    !hasAnalyticsConsent()
  ) {
    return;
  }

  // Whitelist strictly non-PII scalar attributes
  const safeParams: Record<string, string | number> = {};
  if (params.exam_type) {
    const val = sanitizeSafeLabel(params.exam_type, 60);
    if (val) safeParams.exam_type = val;
  }
  if (params.template_id) {
    const val = sanitizeSafeLabel(params.template_id, 60);
    if (val) safeParams.template_id = val;
  }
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
  if (params.source_page) {
    const val = sanitizeSafeLabel(params.source_page, 60);
    if (val) safeParams.source_page = val;
  }
  if (params.action_type) {
    const val = sanitizeSafeLabel(params.action_type, 40);
    if (val) safeParams.action_type = val;
  }

  const dedupeKey = `${eventName}:${JSON.stringify(safeParams)}`;
  const now = Date.now();
  const lastFired = recentEvents.get(dedupeKey);
  if (lastFired && now - lastFired < DEDUPE_WINDOW_MS) {
    return;
  }
  recentEvents.set(dedupeKey, now);

  try {
    window.gtag('event', eventName, {
      send_to: GA_MEASUREMENT_ID,
      ...safeParams,
    });
  } catch {
    // Never interrupt user actions if analytics fails
  }
}

/**
 * Resets internal deduplication memory (intended for automated verification tests).
 */
export function resetAnalyticsTrackerState(): void {
  recentEvents.clear();
  lastTrackedPagePath = null;
  lastTrackedPageAt = 0;
  hasSentInitialPageView = false;
}
