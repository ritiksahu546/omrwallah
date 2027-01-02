/**
 * Privacy-safe Google Analytics 4 (GA4) utility for OMRWallah.
 *
 * - Connected to Google tag G-BRCKWGNR3M (Stream ID 15780011611) initialized once in index.html.
 * - Handles accurate SPA route-change `page_view` tracking with strict duplicate prevention.
 * - Enforces Google Consent Mode v2 + user opt-out preference + browser GPC/DNT signals.
 * - Strictly whitelists non-PII event parameters and strips query/hash strings from URLs so
 *   personal info, student answers, emails, and roll numbers are never sent to GA4.
 */

import { isProductionHost } from '../config/platformConfig';

export const GA_MEASUREMENT_ID = 'G-BRCKWGNR3M';
export const GA_STREAM_ID = '15780011611';
export const ANALYTICS_CONSENT_STORAGE_KEY = 'omrwallah_analytics_consent';
export const INTERNAL_TRAFFIC_STORAGE_KEY = 'omrwallah_internal_traffic';

/**
 * Internal (own-team) visit marker for GA4's internal-traffic data filter.
 * Ritik/team ek baar kisi bhi page par ?internal=1 kholein to ye browser
 * hamesha ke liye internal flag ho jata hai (?internal=0 se hat jata hai);
 * fir har page_view/event ke saath traffic_type:'internal' jata hai, jise
 * GA4 Admin > Data filters > Internal traffic rule alag kar deta hai.
 */
export function isInternalTraffic(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const flag = new URLSearchParams(window.location.search).get('internal');
    if (flag === '1') window.localStorage?.setItem(INTERNAL_TRAFFIC_STORAGE_KEY, '1');
    if (flag === '0') window.localStorage?.removeItem(INTERNAL_TRAFFIC_STORAGE_KEY);
    return window.localStorage?.getItem(INTERNAL_TRAFFIC_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export type AnalyticsConsentStatus = 'granted' | 'denied';

export type OMRAnalyticsEvent =
  | 'omr_created'
  | 'pdf_downloaded'
  | 'template_downloaded'
  | 'practice_started'
  | 'practice_resumed'
  | 'practice_completed'
  | 'result_viewed'
  | 'omr_generated'
  | 'template_selected'
  | 'pyq_viewed'
  | 'pyq_started'
  | 'pyq_completed'
  | 'cbt_viewed'
  | 'cbt_started'
  | 'cbt_completed'
  | 'mock_viewed'
  | 'mock_started'
  | 'mock_completed'
  | 'custom_test_created'
  | 'homepage_interaction'
  | 'tool_started'
  | 'tool_completed'
  | 'calculator_used'
  | 'pdf_processed'
  | 'image_processed'
  | 'worksheet_generated'
  | 'worksheet_downloaded'
  | 'resource_downloaded'
  | 'planner_viewed'
  | 'planner_sample_downloaded'
  | 'planner_pricing_viewed'
  | 'pyq_bundle_viewed'
  | 'pyq_bundle_cta_clicked'
  | 'test_pass_viewed'
  | 'test_pass_cta_clicked'
  | 'free_kit_viewed'
  | 'free_kit_downloaded'
  | 'local_practice_cta_clicked'
  | 'local_pdf_uploaded'
  | 'local_practice_started'
  | 'local_practice_completed'
  | 'post_download_practice_clicked'
  // Revenue / account funnel events (GA4 recommended names where applicable)
  | 'view_item'
  | 'checkout_started'
  | 'begin_checkout'
  | 'login'
  | 'purchase'
  | 'payment_failed'
  | 'payment_cancelled'
  | 'purchase_recovered'
  | 'paid_pdf_downloaded'
  | 'hero_banner_view'
  | 'hero_banner_autoplay_view'
  | 'hero_banner_click'
  | 'hero_banner_swipe'
  | 'free_demo_cta_clicked'
  | 'resume_checkout_clicked'
  // Free-to-paid funnel: sample/card viewed -> CTA -> begin_checkout -> purchase
  | 'sample_viewed'
  | 'product_cta_clicked';

export interface OMRAnalyticsParams {
  exam_type?: string;
  template_id?: string;
  question_count?: number;
  options_count?: number;
  attempted_count?: number;
  accuracy_pct?: number;
  source?: string;
  source_page?: string;
  action_type?: string;
  // Phase 2, 3 & 4 PYQ / CBT / Mock privacy-safe whitelisted parameters
  exam_id?: string;
  exam_slug?: string;
  paper_slug?: string;
  exam_category?: string;
  paper_id?: string;
  paper_type?: string;
  mock_type?: string;
  subject_count?: number;
  difficulty_mix?: string;
  exam_mode?: string;
  score_percentage?: number;
  score_pct?: number;
  duration_seconds?: number;
  duration_minutes?: number;
  file_size_kb?: number;
  has_answer_key?: boolean | string;
  has_score?: boolean | string;
  is_demo?: string;
  resumed?: string;
  reason?: string;
  // Phase 5 Homepage privacy-safe section interaction parameters
  section_name?: string;
  target_route?: string;
  // Educational expansion privacy-safe category/name/status only (never file data/names/PII)
  tool_category?: string;
  tool_name?: string;
  tool_status?: string;
  /** Name of free kit or downloadable file (whitelisted, non-PII) */
  file_name?: string;
  /** Coarse viewport category for mobile vs desktop conversion analysis (never PII) */
  device_type?: 'mobile' | 'tablet' | 'desktop';
  /** Internal-only deduplication key (NEVER transmitted to GA4) */
  attempt_id?: string;
  // Revenue funnel parameters (privacy-safe scalars only; never email/phone/payment ids)
  /** ISO currency code, e.g. 'INR' */
  currency?: string;
  /** Order/item value in `currency` units, e.g. 149 */
  value?: number;
  /** Stable product/plan id, e.g. 'test_pass_teaching' (never a payment/order id) */
  item_id?: string;
  /** Human-readable product/plan name, e.g. 'Teaching Test Pass' */
  item_name?: string;
  /** Coarse method label only, e.g. 'google' | 'email' | 'razorpay' | 'upi' */
  method?: string;
  /** Coarse failure category only, e.g. 'declined' | 'timeout' | 'dismissed' */
  failure_reason?: string;
  /**
   * Raw order id is accepted here ONLY as input: it is always hashed with
   * hashTransactionId() before transmission, so the raw order/payment id
   * never reaches GA4. Also used as the permanent purchase dedupe key.
   */
  transaction_id?: string;
  // Hero banner carousel (non-PII)
  banner_id?: string;
  banner_title?: string;
  banner_position?: number;
  banner_destination?: string;
  banner_surface?: string;
  /** GA4 internal-traffic marker; set automatically for flagged internal visits */
  traffic_type?: 'internal';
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
const completedAttemptEventIds = new Set<string>();
// Session dedupe: hero slide / view_item ek browser session me ek hi baar
// count ho (remount/home revisit/autoplay loop se dobara nahi). sessionStorage
// tab band hone par saaf ho jata hai; na mile to in-memory fallback.
const SESSION_DEDUPE_KEY = 'omr_analytics_session_dedupe_v1';
const sessionDedupedKeys = new Set<string>();
function claimSessionEvent(key: string): boolean {
  if (sessionDedupedKeys.has(key)) return false;
  try {
    const raw = window.sessionStorage.getItem(SESSION_DEDUPE_KEY);
    const stored: string[] = raw ? JSON.parse(raw) : [];
    if (Array.isArray(stored) && stored.includes(key)) {
      sessionDedupedKeys.add(key);
      return false;
    }
    sessionDedupedKeys.add(key);
    window.sessionStorage.setItem(
      SESSION_DEDUPE_KEY,
      JSON.stringify([...(Array.isArray(stored) ? stored : []), key].slice(-100))
    );
    return true;
  } catch {
    sessionDedupedKeys.add(key);
    return true;
  }
}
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
 * Identifies child-directed routes where behavioural analytics, ads, and
 * identifying tracking must remain strictly disabled.
 */
export function isChildDirectedRoute(rawPath?: string): boolean {
  const pathToCheck =
    typeof rawPath === 'string'
      ? rawPath
      : typeof window !== 'undefined' && window.location
      ? window.location.pathname
      : '';
  const cleaned = String(pathToCheck || '')
    .split(/[?#]/)[0]
    .trim()
    .toLowerCase();
  return (
    cleaned === '/kids-games' ||
    cleaned.startsWith('/kids-games/') ||
    cleaned === 'kids-games' ||
    cleaned.startsWith('kids-games/')
  );
}

/**
 * Returns true only when analytics storage is consented, current route is not
 * child-directed, and GA is not disabled.
 */
export function hasAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') return false;
  if (isChildDirectedRoute()) {
    return false;
  }
  if (!isProductionHost()) {
    return false;
  }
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
  // Never allow email addresses, phone numbers, Aadhaar/roll numbers, or obvious PII patterns into GA4
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(cleaned)) {
    return undefined;
  }
  if (/(?:\+?\d[\d\s-]{8,}\d)/.test(cleaned)) {
    return undefined;
  }
  // Never allow raw payment/order identifiers (e.g. Razorpay pay_.../order_...) into GA4
  if (/\b(?:pay|order|rzp)_[A-Za-z0-9]{6,}\b/i.test(cleaned)) {
    return undefined;
  }
  return cleaned.slice(0, maxLen);
}

/**
 * Deterministic non-reversible-enough pseudonym for an order id, used as the
 * GA4 `transaction_id`. Raw order/payment ids must never be sent to GA4;
 * this cyrb53-style hash keeps purchase deduplication stable across retries
 * and page reloads (same order id -> same transaction_id) without exposing
 * the underlying identifier.
 */
export function hashTransactionId(rawOrderId: string): string {
  const input = String(rawOrderId || '').trim();
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  return `txn_${hex}`;
}

/**
 * Derives a coarse viewport category without reading or transmitting user-agent strings.
 */
export function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const width = window.innerWidth || 0;
  if (width > 0 && width < 768) return 'mobile';
  if (width >= 768 && width < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Sends a single deduplicated GA4 `page_view` event for SPA route changes
 * (including initial load, since `send_page_view: false` is configured in index.html).
 */
export function trackPageView(pagePath: string, pageTitle?: string): void {
  if (isChildDirectedRoute(pagePath)) {
    return;
  }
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
    device_type: getDeviceType(),
    ...(isInternalTraffic() ? { traffic_type: 'internal' } : {}),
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
  if (params.source) {
    const val = sanitizeSafeLabel(params.source, 60);
    if (val) safeParams.source = val;
  }
  if (params.action_type) {
    const val = sanitizeSafeLabel(params.action_type, 40);
    if (val) safeParams.action_type = val;
  }
  if (params.exam_id) {
    const val = sanitizeSafeLabel(params.exam_id, 60);
    if (val) safeParams.exam_id = val;
  }
  if (params.exam_slug) {
    const val = sanitizeSafeLabel(params.exam_slug, 60);
    if (val) safeParams.exam_slug = val;
  }
  if (params.paper_slug) {
    const val = sanitizeSafeLabel(params.paper_slug, 80);
    if (val) safeParams.paper_slug = val;
  }
  if (params.exam_category) {
    const val = sanitizeSafeLabel(params.exam_category, 60);
    if (val) safeParams.exam_category = val;
  }
  if (params.paper_id) {
    const val = sanitizeSafeLabel(params.paper_id, 80);
    if (val) safeParams.paper_id = val;
  }
  if (params.paper_type) {
    const val = sanitizeSafeLabel(params.paper_type, 30);
    if (val) safeParams.paper_type = val;
  }
  if (params.mock_type) {
    const val = sanitizeSafeLabel(params.mock_type, 30);
    if (val) safeParams.mock_type = val;
  }
  if (typeof params.subject_count === 'number' && Number.isFinite(params.subject_count)) {
    safeParams.subject_count = Math.max(0, Math.round(params.subject_count));
  }
  if (params.difficulty_mix) {
    const val = sanitizeSafeLabel(params.difficulty_mix, 30);
    if (val) safeParams.difficulty_mix = val;
  }
  if (params.exam_mode) {
    const val = sanitizeSafeLabel(params.exam_mode, 20);
    if (val) safeParams.exam_mode = val;
  }
  if (typeof params.score_percentage === 'number' && Number.isFinite(params.score_percentage)) {
    safeParams.score_percentage = Math.round(params.score_percentage * 100) / 100;
  }
  if (typeof params.score_pct === 'number' && Number.isFinite(params.score_pct)) {
    safeParams.score_pct = Math.round(params.score_pct);
  }
  if (typeof params.duration_seconds === 'number' && Number.isFinite(params.duration_seconds)) {
    safeParams.duration_seconds = Math.max(0, Math.round(params.duration_seconds));
  }
  if (params.is_demo) {
    const val = sanitizeSafeLabel(params.is_demo, 10);
    if (val) safeParams.is_demo = val;
  }
  if (params.resumed) {
    const val = sanitizeSafeLabel(params.resumed, 10);
    if (val) safeParams.resumed = val;
  }
  if (params.reason) {
    const val = sanitizeSafeLabel(params.reason, 20);
    if (val) safeParams.reason = val;
  }
  if (params.section_name) {
    const val = sanitizeSafeLabel(params.section_name, 50);
    if (val) safeParams.section_name = val;
  }
  if (params.target_route) {
    const val = sanitizeSafeLabel(params.target_route, 80);
    if (val) safeParams.target_route = val;
  }
  if (params.tool_category) {
    const val = sanitizeSafeLabel(params.tool_category, 40);
    if (val) safeParams.tool_category = val;
  }
  if (params.tool_name) {
    const val = sanitizeSafeLabel(params.tool_name, 60);
    if (val) safeParams.tool_name = val;
  }
  if (params.tool_status) {
    const val = sanitizeSafeLabel(params.tool_status, 30);
    if (val) safeParams.tool_status = val;
  }
  if (params.file_name) {
    const val = sanitizeSafeLabel(params.file_name, 80);
    if (val) safeParams.file_name = val;
  }
  if (typeof params.file_size_kb === 'number' && Number.isFinite(params.file_size_kb)) {
    safeParams.file_size_kb = Math.max(0, Math.round(params.file_size_kb));
  }
  if (typeof params.duration_minutes === 'number' && Number.isFinite(params.duration_minutes)) {
    safeParams.duration_minutes = Math.max(0, Math.round(params.duration_minutes));
  }
  if (params.has_answer_key !== undefined) {
    safeParams.has_answer_key = params.has_answer_key ? 'yes' : 'no';
  }
  if (params.has_score !== undefined) {
    safeParams.has_score = params.has_score ? 'yes' : 'no';
  }
  if (params.currency) {
    const currency = String(params.currency).trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(currency)) {
      safeParams.currency = currency;
    }
  }
  if (typeof params.value === 'number' && Number.isFinite(params.value) && params.value >= 0) {
    safeParams.value = Math.round(params.value * 100) / 100;
  }
  if (params.item_id) {
    const val = sanitizeSafeLabel(params.item_id, 60);
    if (val) safeParams.item_id = val;
  }
  if (params.item_name) {
    const val = sanitizeSafeLabel(params.item_name, 80);
    if (val) safeParams.item_name = val;
  }
  if (params.method) {
    const val = sanitizeSafeLabel(params.method, 30);
    if (val) safeParams.method = val;
  }
  if (params.failure_reason) {
    const val = sanitizeSafeLabel(params.failure_reason, 40);
    if (val) safeParams.failure_reason = val;
  }
  // transaction_id is transmitted ONLY as a hash; the raw order id never leaves the browser
  const hashedTransactionId = params.transaction_id
    ? hashTransactionId(params.transaction_id)
    : undefined;
  if (hashedTransactionId) {
    safeParams.transaction_id = hashedTransactionId;
  }
  if (params.banner_id) {
    const val = sanitizeSafeLabel(params.banner_id, 60);
    if (val) safeParams.banner_id = val;
  }
  if (params.banner_title) {
    const val = sanitizeSafeLabel(params.banner_title, 80);
    if (val) safeParams.banner_title = val;
  }
  if (typeof params.banner_position === 'number' && Number.isFinite(params.banner_position)) {
    safeParams.banner_position = Math.max(1, Math.round(params.banner_position));
  }
  if (params.banner_destination) {
    const val = sanitizeSafeLabel(params.banner_destination, 80);
    if (val) safeParams.banner_destination = val;
  }
  if (params.banner_surface) {
    const val = sanitizeSafeLabel(params.banner_surface, 20);
    if (val) safeParams.banner_surface = val;
  }
  if (params.traffic_type === 'internal' || isInternalTraffic()) {
    safeParams.traffic_type = 'internal';
  }
  safeParams.device_type =
    params.device_type === 'mobile' ||
    params.device_type === 'tablet' ||
    params.device_type === 'desktop'
      ? params.device_type
      : getDeviceType();

  // Strict permanent dedupe for completion and result-view events per attempt_id
  // (attempt_id itself is NEVER sent to GA4)
  if (
    (eventName === 'practice_completed' ||
      eventName === 'result_viewed' ||
      eventName === 'pyq_completed' ||
      eventName === 'cbt_completed' ||
      eventName === 'mock_completed' ||
      eventName === 'local_practice_completed') &&
    params.attempt_id
  ) {
    const completionKey = `${eventName}:${params.attempt_id}`;
    if (completedAttemptEventIds.has(completionKey)) {
      return;
    }
    completedAttemptEventIds.add(completionKey);
  }

  // Strict permanent dedupe for purchase events per hashed transaction_id,
  // so checkout retries / recovery re-renders never double-count revenue.
  // (GA4 also deduplicates `purchase` by transaction_id server-side.)
  if (
    (eventName === 'purchase' || eventName === 'purchase_recovered') &&
    hashedTransactionId
  ) {
    const purchaseKey = `${eventName}:${hashedTransactionId}`;
    if (completedAttemptEventIds.has(purchaseKey)) {
      return;
    }
    completedAttemptEventIds.add(purchaseKey);
  }

  // Hero slide session me ek hi baar: pehle manual view aaya to autoplay
  // wala dobara nahi, aur ulta bhi. view_item bhi per item ek baar/session.
  if (
    (eventName === 'hero_banner_view' || eventName === 'hero_banner_autoplay_view') &&
    safeParams.banner_id &&
    !claimSessionEvent(`hero_banner:${safeParams.banner_id}`)
  ) {
    return;
  }
  if (
    eventName === 'view_item' &&
    safeParams.item_id &&
    !claimSessionEvent(`view_item:${safeParams.item_id}`)
  ) {
    return;
  }

  // GA4 ecommerce: purchase/begin_checkout/view_item me items array
  // bina item-level revenue report khaali rehti thi (value akela tha).
  const ecommerceParams: Record<string, unknown> = { ...safeParams };
  if (
    (eventName === 'purchase' || eventName === 'begin_checkout' || eventName === 'view_item') &&
    safeParams.item_id
  ) {
    ecommerceParams.items = [
      {
        item_id: safeParams.item_id,
        ...(safeParams.item_name ? { item_name: safeParams.item_name } : {}),
        ...(typeof safeParams.value === 'number' ? { price: safeParams.value } : {}),
        quantity: 1,
      },
    ];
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
      ...ecommerceParams,
    } as Record<string, string | number | boolean>);
  } catch {
    // Never interrupt user actions if analytics fails
  }
}

export interface PurchaseEventInput {
  /** Raw internal order id; hashed before transmission, never sent to GA4 as-is */
  orderId: string;
  /** Amount actually paid, in `currency` units */
  value: number;
  /** ISO currency code; defaults to 'INR' */
  currency?: string;
  item_id?: string;
  item_name?: string;
  /** Coarse payment method label only, e.g. 'razorpay' | 'upi' */
  method?: string;
  source?: string;
  source_page?: string;
}

/**
 * Fires the GA4 `purchase` event exactly once per order (permanent in-memory
 * dedupe on the hashed transaction_id, on top of GA4's own transaction_id
 * deduplication). Safe to call from checkout success, order-status polling
 * and purchase-recovery paths: repeat calls for the same orderId are dropped.
 * Never pass email, phone or payment ids; only the coarse fields above.
 */
export function trackPurchaseEvent(input: PurchaseEventInput): void {
  if (!input || !String(input.orderId || '').trim()) {
    return;
  }
  trackOMREvent('purchase', {
    transaction_id: input.orderId,
    value: input.value,
    currency: input.currency || 'INR',
    item_id: input.item_id,
    item_name: input.item_name,
    method: input.method,
    source: input.source,
    source_page: input.source_page,
  });
}

export const trackEvent = trackOMREvent;

/**
 * Resets internal deduplication memory (intended for automated verification tests).
 */
export function resetAnalyticsTrackerState(): void {
  recentEvents.clear();
  completedAttemptEventIds.clear();
  sessionDedupedKeys.clear();
  lastTrackedPagePath = null;
  lastTrackedPageAt = 0;
  hasSentInitialPageView = false;
}
