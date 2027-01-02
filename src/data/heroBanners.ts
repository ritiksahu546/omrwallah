/**
 * Homepage hero banner carousel — default slides + sanitize/validate helpers.
 * Admin banners Supabase `hero_banners` table se aate hain (heroBannerService);
 * DB na mile / khaali ho to ye default slides chalte hain.
 * Design slide ke id se lagta hai (MobileHeroCarousel): handwritten-notes,
 * new-year-offer, omr-practice, cbt-demo, pyq-library, free-omr-pdf,
 * test-pass, exam-planner.
 * Unknown id par generic blue design chalta hai, admin feature tootta nahi.
 */
import {
  TEST_PASS_OFFER_END_MS,
  TEST_PASS_OFFER_START_MS,
  isTestPassOfferActive,
} from '../lib/testPassOffer';

export const HANDWRITTEN_NOTES_BANNER_ID = 'handwritten-notes';
export const NEW_YEAR_OFFER_BANNER_ID = 'new-year-offer';

export interface HeroBanner {
  id: string;
  eyebrow: string;
  heading: string;
  description: string;
  ctaLabel: string;
  /** Internal route (bina leading slash) ya https URL. */
  ctaUrl: string;
  /** CSS gradient (validate kiya hua) */
  gradient: string;
  imageUrl?: string;
  imageAlt?: string;
  enabled: boolean;
  sortOrder: number;
  startsAt?: string | null;
  endsAt?: string | null;
}

export const HANDWRITTEN_NOTES_BANNER: HeroBanner = {
  id: HANDWRITTEN_NOTES_BANNER_ID,
  eyebrow: 'Handwritten Notes · नया',
  heading: 'हाथ की लिखाई वाले Notes',
  description: 'CTET · MP TET — हिंदी + English अलग PDF, अध्याय MCQ + हल।',
  ctaLabel: 'मुफ़्त Sample देखें',
  // Notes live hain: slide/CTA seedha /notes page kholta hai (sample + buy wahi).
  ctaUrl: 'notes',
  gradient: '#fffdf4',
  imageUrl: '/images/notes/notes-page.webp',
  imageAlt: 'CTET Handwritten Notes ka asal sample page',
  enabled: true,
  sortOrder: 0,
};

export const NEW_YEAR_OFFER_BANNER: HeroBanner = {
  id: NEW_YEAR_OFFER_BANNER_ID,
  eyebrow: 'New Year Offer · 1–3 Jan',
  heading: '2027 ka sahi jawab bharo.',
  description: 'Test Pass — 6 mahine, saare paper khule.',
  ctaLabel: 'Offer dekho',
  ctaUrl: 'test-pass',
  gradient: '#ffffff',
  enabled: true,
  sortOrder: 1,
  startsAt: new Date(TEST_PASS_OFFER_START_MS).toISOString(),
  // activeHeroBanners endsAt inclusive maanta hai, isliye window ke aakhiri ms tak.
  endsAt: new Date(TEST_PASS_OFFER_END_MS - 1).toISOString(),
};

export const KIDS_WORKSHEETS_BANNER_ID = 'kids-worksheets';

export const KIDS_WORKSHEETS_BANNER: HeroBanner = {
  id: KIDS_WORKSHEETS_BANNER_ID,
  eyebrow: 'Kids Worksheets',
  heading: '1500 Worksheets',
  description: 'Hindi, English, Maths, Coloring — bachcho ke liye.',
  ctaLabel: 'Abhi Dekho',
  ctaUrl: 'https://kids.omrwallah.in',
  gradient: '#eaf3ff',
  imageUrl: '/images/kids-worksheets-banner.webp',
  imageAlt: '1500 Kids Worksheets — Hindi, English, Maths, Coloring, sirf 199 rupaye',
  enabled: true,
  sortOrder: 8,
};

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  HANDWRITTEN_NOTES_BANNER,
  NEW_YEAR_OFFER_BANNER,
  {
    id: 'omr-practice',
    eyebrow: 'Papers Live',
    heading: 'Bubble bharo. Score turant.',
    description: 'Asli OMR sheet jaisa practice — bina print kiye.',
    ctaLabel: 'Start Practice',
    ctaUrl: 'practice',
    gradient: '#0c4a34',
    imageUrl: '/images/banner-omr.webp',
    imageAlt: 'Student OMR answer sheet par bubble bhar raha hai',
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'cbt-demo',
    eyebrow: 'CBT Mode',
    heading: 'Asli exam jaisa feel.',
    description: 'Timer, palette aur instant result — bilkul centre jaisa.',
    ctaLabel: 'Try CBT',
    ctaUrl: 'cbt',
    gradient: '#0b1226',
    enabled: true,
    sortOrder: 3,
  },
  {
    id: 'pyq-library',
    eyebrow: 'PYQ Papers',
    heading: 'Purane papers. Behtar taiyari.',
    description: 'Har exam ke pichhle saal ke asli paper, jawab ke saath.',
    ctaLabel: 'Explore PYQ',
    ctaUrl: 'pyq',
    gradient: '#f7ead2',
    imageUrl: '/images/banner-pyq.webp',
    imageAlt: 'Previous year question papers aur OMR sheets',
    enabled: true,
    sortOrder: 4,
  },
  {
    id: 'free-omr-pdf',
    eyebrow: 'Free OMR PDF',
    heading: 'Sheet download. Print karo.',
    description: 'Har exam ki A4 OMR sheet — bilkul free.',
    ctaLabel: 'Download Free',
    ctaUrl: 'omr-sheet-pdf',
    gradient: '#fff1f0',
    enabled: true,
    sortOrder: 5,
  },
  {
    id: 'test-pass',
    eyebrow: 'Test Pass',
    heading: 'Ek pass. Sab paper khule.',
    description: '6 mahine tak PYQ PDF + OMR + CBT, sab unlock.',
    ctaLabel: 'Pass dekho',
    ctaUrl: 'test-pass',
    gradient: '#17130a',
    enabled: true,
    sortOrder: 6,
  },
  {
    id: 'exam-planner',
    eyebrow: 'Exam Planner',
    heading: 'Roz ka plan. Sahi dohrai.',
    description: '30/60/90 din ka padhai plan, print karne layak.',
    ctaLabel: 'Planner dekho',
    ctaUrl: 'exam-planner',
    gradient: '#e6f6f4',
    enabled: true,
    sortOrder: 7,
  },
  KIDS_WORKSHEETS_BANNER,
];

const MAX_HEADING = 80;
const MAX_DESC = 160;
const MAX_CTA = 32;
const MAX_EYEBROW = 32;

/** HTML/script hatao, lambai seemit karo. */
export function sanitizeBannerText(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * CTA URL validate: internal route (a-z0-9/-) ya https:// URL hi chalega.
 * javascript:/data:/protocol-relative band.
 */
export function validateBannerUrl(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (/^https:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' ? url.toString() : null;
    } catch {
      return null;
    }
  }
  const route = raw.replace(/^\/+/, '').replace(/\/+$/, '');
  if (/^[a-z0-9][a-z0-9\-/]*$/i.test(route) && !route.includes('..')) return route;
  return null;
}

/** Gradient sirf hex rang + linear-gradient; warna default. */
export function sanitizeBannerGradient(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (/^linear-gradient\([0-9a-z#%,.\s-]+\)$/i.test(raw) && raw.length <= 160) return raw;
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw;
  return '#173f8f';
}

export function sanitizeBannerImageUrl(value: unknown): string | undefined {
  const raw = String(value ?? '').trim();
  if (!raw) return undefined;
  if (/^https:\/\//i.test(raw)) {
    try {
      return new URL(raw).toString();
    } catch {
      return undefined;
    }
  }
  if (/^\/(images|pdfs)\/[a-z0-9\-/_.]+$/i.test(raw)) return raw;
  return undefined;
}

/** DB row / koi bhi input -> saaf HeroBanner, galat ho to null. */
export function normalizeHeroBanner(raw: any): HeroBanner | null {
  if (!raw || typeof raw !== 'object') return null;
  const heading = sanitizeBannerText(raw.heading, MAX_HEADING);
  const ctaUrl = validateBannerUrl(raw.cta_url ?? raw.ctaUrl);
  if (!heading || !ctaUrl) return null;
  return {
    id: sanitizeBannerText(raw.id, 64) || `banner-${Math.abs(hashCode(heading))}`,
    eyebrow: sanitizeBannerText(raw.eyebrow, MAX_EYEBROW) || 'OMRWALLAH',
    heading,
    description: sanitizeBannerText(raw.description, MAX_DESC),
    ctaLabel: sanitizeBannerText(raw.cta_label ?? raw.ctaLabel, MAX_CTA) || 'Open',
    ctaUrl,
    gradient: sanitizeBannerGradient(raw.gradient),
    imageUrl: sanitizeBannerImageUrl(raw.image_url ?? raw.imageUrl),
    imageAlt: sanitizeBannerText(raw.image_alt ?? raw.imageAlt, 120) || undefined,
    enabled: raw.enabled !== false,
    sortOrder: Number.isFinite(Number(raw.sort_order ?? raw.sortOrder))
      ? Number(raw.sort_order ?? raw.sortOrder)
      : 999,
    startsAt: raw.starts_at ?? raw.startsAt ?? null,
    endsAt: raw.ends_at ?? raw.endsAt ?? null,
  };
}

function hashCode(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash << 5) - hash + text.charCodeAt(i);
  return hash;
}

/**
 * Enabled + schedule ke andar wale banner, sortOrder ke kram me.
 * Slider me 5 slide, order fix hai (Ritik, 1-2 Jan 2027):
 * 1 Handwritten Notes, 2 Offer Test Pass (window ke bahar normal
 * Test Pass), 3 OMR PDF, 4 PYQ/CBT, 5 Kids Worksheets
 * (kids.omrwallah.in). DB/cache kuch bhi de, yahi 5 slide isi
 * order me dikhengi; koi id DB me na mile to default copy.
 */
export function activeHeroBanners(banners: HeroBanner[], now: Date = new Date()): HeroBanner[] {
  const t = now.getTime();
  const active = banners
    .filter((b) => b.enabled)
    .filter((b) => !b.startsAt || new Date(b.startsAt).getTime() <= t)
    .filter((b) => !b.endsAt || new Date(b.endsAt).getTime() >= t)
    .filter(
      (b) =>
        b.id !== HANDWRITTEN_NOTES_BANNER_ID &&
        b.id !== NEW_YEAR_OFFER_BANNER_ID &&
        b.id !== KIDS_WORKSHEETS_BANNER_ID,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const pick = (id: string): HeroBanner =>
    active.find((b) => b.id === id) ??
    DEFAULT_HERO_BANNERS.find((b) => b.id === id) ??
    HANDWRITTEN_NOTES_BANNER;
  return [
    HANDWRITTEN_NOTES_BANNER,
    isTestPassOfferActive(t) ? NEW_YEAR_OFFER_BANNER : pick('test-pass'),
    pick('free-omr-pdf'),
    {
      ...pick('pyq-library'),
      eyebrow: 'PYQ + CBT',
      heading: 'PYQ + CBT practice.',
      description: 'Purane paper OMR aur CBT, dono mode me lagao.',
      ctaLabel: 'Explore PYQ',
      ctaUrl: 'pyq',
    },
    KIDS_WORKSHEETS_BANNER,
  ];
}
