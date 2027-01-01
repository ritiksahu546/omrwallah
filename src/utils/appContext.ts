// Android TWA app context detection.
// Play Store app (package in.omrwallah.app) TWA hai — pehle launch par
// document.referrer "android-app://in.omrwallah.app" aata hai. SPA ke andar
// route badalne par document nahi badalta, aur reload par referrer kho sakta
// hai, isliye pehchan sessionStorage me rakhte hain (tab band = saaf; normal
// website tab par iska asar nahi padta). App me buy/Razorpay checkout band
// rahega (Play Billing abhi nahi) — website/PWA par sab pehle jaisa.

export const ANDROID_APP_PACKAGE = 'in.omrwallah.app';
const SESSION_FLAG_KEY = 'omr_android_app';

export function isAndroidAppReferrer(referrer: unknown): boolean {
  return (
    typeof referrer === 'string' &&
    referrer.trim().toLowerCase().startsWith(`android-app://${ANDROID_APP_PACKAGE}`)
  );
}

export function isAndroidApp(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    if (window.sessionStorage?.getItem(SESSION_FLAG_KEY) === '1') return true;
  } catch {
    // Storage band ho to referrer hi kaafi hai.
  }
  if (isAndroidAppReferrer(document.referrer)) {
    try {
      window.sessionStorage?.setItem(SESSION_FLAG_KEY, '1');
    } catch {
      // Ignore — is page par referrer se pehchan ho gayi hai.
    }
    return true;
  }
  return false;
}

/** App me kharidari band hai — neutral message, website ki taraf steer nahi. */
export const APP_CHECKOUT_UNAVAILABLE_MESSAGE =
  'App me kharidari uplabdh nahi hai. Free demo papers aur tools app me hi use karein.';
