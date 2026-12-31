/**
 * Test Pass New Year Offer — ek hi jagah se saari client pricing.
 *
 * Window: 1 Jan 2027 00:00 IST se 4 Jan 2027 00:00 IST tak (1–3 Jan).
 * IST = UTC+5:30, isliye UTC me start 31 Dec 2026 18:30, end 3 Jan 2027 18:30.
 * Server (api/_lib/razorpay.ts) me yahi window authoritative hai — client
 * sirf dikhata hai, order amount hamesha server date se banta hai.
 */

export type TestPassOfferPlanId = 'teaching' | 'all-govt';

export const TEST_PASS_OFFER_START_MS = Date.UTC(2026, 11, 31, 18, 30, 0, 0);
export const TEST_PASS_OFFER_END_MS = Date.UTC(2027, 0, 3, 18, 30, 0, 0);
export const TEST_PASS_OFFER_LABEL = 'New Year Offer · 1–3 Jan';

export const TEST_PASS_REGULAR_PRICE_RUPEES: Record<TestPassOfferPlanId, number> = {
  teaching: 149,
  'all-govt': 299,
};

export const TEST_PASS_OFFER_PRICE_RUPEES: Record<TestPassOfferPlanId, number> = {
  teaching: 99,
  'all-govt': 199,
};

export function isTestPassOfferActive(nowMs: number = Date.now()): boolean {
  return nowMs >= TEST_PASS_OFFER_START_MS && nowMs < TEST_PASS_OFFER_END_MS;
}

export interface TestPassPrice {
  planId: TestPassOfferPlanId;
  /** Abhi lagne wala price (offer window me offer price). */
  priceRupees: number;
  amountPaise: number;
  /** Kata hua dikhane ke liye purana price. */
  regularPriceRupees: number;
  isOffer: boolean;
}

export function getTestPassPrice(
  planId: TestPassOfferPlanId,
  nowMs: number = Date.now()
): TestPassPrice {
  const isOffer = isTestPassOfferActive(nowMs);
  const regularPriceRupees = TEST_PASS_REGULAR_PRICE_RUPEES[planId];
  const priceRupees = isOffer ? TEST_PASS_OFFER_PRICE_RUPEES[planId] : regularPriceRupees;
  return {
    planId,
    priceRupees,
    amountPaise: priceRupees * 100,
    regularPriceRupees,
    isOffer,
  };
}

/** '₹99' offer me, warna '₹149' — bina kata price ke chhoti jagah ke liye. */
export function testPassPriceLabel(
  planId: TestPassOfferPlanId,
  nowMs: number = Date.now()
): string {
  return `₹${getTestPassPrice(planId, nowMs).priceRupees}`;
}

/**
 * Plain-text jagah (FAQ, schema, CTA label) ke liye poora label:
 * offer me '₹99 (New Year Offer 1–3 Jan, regular ₹149)', warna '₹149'.
 */
export function testPassPriceTextLabel(
  planId: TestPassOfferPlanId,
  nowMs: number = Date.now()
): string {
  const price = getTestPassPrice(planId, nowMs);
  return price.isOffer
    ? `₹${price.priceRupees} (New Year Offer 1–3 Jan, regular ₹${price.regularPriceRupees})`
    : `₹${price.priceRupees}`;
}
