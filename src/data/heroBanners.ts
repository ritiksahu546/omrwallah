/**
 * Homepage hero banner carousel — default slides + sanitize/validate helpers.
 * Admin banners Supabase `hero_banners` table se aate hain (heroBannerService);
 * DB na mile / khaali ho to ye default slides chalte hain.
 */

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
  enabled: boolean;
  sortOrder: number;
  startsAt?: string | null;
  endsAt?: string | null;
}

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'omr-practice',
    eyebrow: 'EXAM PRACTICE',
    heading: 'Practice Karo. Confidence Badhao.',
    description: 'OMR, CBT aur PYQ — ek hi jagah.',
    ctaLabel: 'Start Practice',
    ctaUrl: 'practice',
    gradient: 'linear-gradient(125deg,#112b5b,#194ead 110%)',
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'cbt-demo',
    eyebrow: 'CBT PRACTICE',
    heading: 'Real Exam Jaisa Experience',
    description: 'Timer, palette aur instant result ke saath CBT demo try karo.',
    ctaLabel: 'Try Free Demo',
    ctaUrl: 'cbt',
    gradient: 'linear-gradient(125deg,#0b3b5e,#1273b8 110%)',
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'pyq-library',
    eyebrow: 'PREVIOUS YEAR PAPERS',
    heading: 'Purane Papers. Behtar Taiyari.',
    description: 'Asal PYQ papers PDF + OMR + CBT mode me practice karo.',
    ctaLabel: 'Explore PYQ',
    ctaUrl: 'pyq',
    gradient: 'linear-gradient(125deg,#173a7d,#2b6fe0 110%)',
    enabled: true,
    sortOrder: 3,
  },
  {
    id: 'free-omr-pdf',
    eyebrow: 'FREE OMR PDF',
    heading: 'Download. Print. Practice.',
    description: 'Har exam ki prebuilt A4 OMR sheet free download karo.',
    ctaLabel: 'Download Free',
    ctaUrl: 'omr-sheet-pdf',
    gradient: 'linear-gradient(125deg,#0e4d64,#0e7fa8 110%)',
    enabled: true,
    sortOrder: 4,
  },
  {
    id: 'test-pass',
    eyebrow: 'TEST PASS',
    heading: '6 Mahine Ki Taiyari ₹149 Se',
    description: 'Saare live papers unlock karo, ek hi pass me.',
    ctaLabel: 'Explore Test Pass',
    ctaUrl: 'test-pass',
    gradient: 'linear-gradient(125deg,#4a2c82,#7a4fd0 110%)',
    enabled: true,
    sortOrder: 5,
  },
  {
    id: 'local-pdf',
    eyebrow: 'LOCAL PDF PRACTICE',
    heading: 'Apna Question Paper Upload Karo',
    description: 'Apne paper ke saath digital OMR par timed practice karo.',
    ctaLabel: 'Start Free',
    ctaUrl: 'pyq/local-practice',
    gradient: 'linear-gradient(125deg,#123f6e,#1d7ac2 110%)',
    enabled: true,
    sortOrder: 6,
  },
  {
    id: 'exam-planner',
    eyebrow: 'EXAM PLANNER',
    heading: 'Smart Planning. Better Preparation.',
    description: 'Roz kya padhna hai aur dohrai kab karni hai — plan banao.',
    ctaLabel: 'Explore Planners',
    ctaUrl: 'exam-planner',
    gradient: 'linear-gradient(125deg,#0c4a4a,#0f8a7d 110%)',
    enabled: true,
    sortOrder: 7,
  },
  {
    id: 'mock-tests',
    eyebrow: 'MOCK TESTS',
    heading: 'Test Your Exam Preparation',
    description: 'Full-length mock test dekar apni taiyari jaancho.',
    ctaLabel: 'Start Mock Test',
    ctaUrl: 'mock-tests',
    gradient: 'linear-gradient(125deg,#5b2a12,#b05a1e 110%)',
    enabled: true,
    sortOrder: 8,
  },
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
  if (/^#[0-9a-f]{6}$/i.test(raw)) return `linear-gradient(125deg,${raw},#194ead 110%)`;
  return DEFAULT_HERO_BANNERS[0].gradient;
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

/** Enabled + schedule ke andar wale banner, sortOrder ke kram me. */
export function activeHeroBanners(banners: HeroBanner[], now: Date = new Date()): HeroBanner[] {
  const t = now.getTime();
  return banners
    .filter((b) => b.enabled)
    .filter((b) => !b.startsAt || new Date(b.startsAt).getTime() <= t)
    .filter((b) => !b.endsAt || new Date(b.endsAt).getTime() >= t)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}
