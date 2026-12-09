/**
 * Centralized OMRWallah V23 Platform Feature Flags & Launch Configuration.
 *
 * Phase 1 Launch Policy:
 * - All student preparation & OMR creation features are 100% FREE.
 * - Monetization, subscriptions, payments, advertisements, and institute modules are INACTIVE.
 * - Physical OMR camera/image scanning is permanently retired (archived outside src/).
 * - Admin CMS runs against an isolated local/test data adapter so ZERO dev/test writes
 *   ever touch production Firestore or production GA4.
 */
export const PLATFORM_CONFIG = {
  brandName: 'OMRWallah',
  domain: 'omrwallah.in',
  tagline: 'Practice Today. Perform Better Tomorrow.',
  version: '23.1.0-phase1',

  // Student Launch Flags (100% Free)
  monetizationEnabled: false,
  subscriptionsEnabled: false,
  paymentsEnabled: false,
  advertisementsEnabled: false,
  institutesEnabled: false,
  physicalScannerEnabled: false,

  // Safety Isolation Flags
  productionHosts: ['omrwallah.in', 'www.omrwallah.in'] as readonly string[],
  /**
   * When true, Super Admin CMS reads/writes use the clearly labeled isolated local test
   * storage adapter instead of production Firestore. Set to false ONLY when connected to
   * a dedicated staging/production Firebase project with deployed V23 security rules.
   */
  useIsolatedAdminTestAdapter: false,
} as const;

export function isProductionHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location?.hostname || '').toLowerCase();
  return PLATFORM_CONFIG.productionHosts.includes(host);
}
