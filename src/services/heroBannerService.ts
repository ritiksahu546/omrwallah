import {
  DEFAULT_HERO_BANNERS,
  HeroBanner,
  activeHeroBanners,
  normalizeHeroBanner,
} from '../data/heroBanners';
import { isSupabaseActive, supabaseSelect, supabaseTableRequest } from '../lib/supabase';

/**
 * Hero banner config: Supabase `hero_banners` table (RLS: public read sirf
 * enabled+scheduled, write sirf admin role). Table na ho / DB na mile to
 * default local banner chalte hain — homepage kabhi khaali nahi hoga.
 * Config 5 minute cache hoti hai (localStorage), taaki har visit par DB
 * call na ho.
 */

const CACHE_KEY = 'omr_hero_banners_cache_v1';
const CACHE_TTL_MS = 5 * 60 * 1000;
// Table abhi bani nahi ho (404) to har visit par wahi galat call na jaye:
// 6 ghante negative cache, default banner chalte rahenge. Admin save par
// clearHeroBannerCache ise bhi saaf kar deta hai.
const NEGATIVE_KEY = 'omr_hero_banners_missing_v1';
const NEGATIVE_TTL_MS = 6 * 60 * 60 * 1000;
let inFlightLoad: Promise<HeroBanner[]> | null = null;

interface BannerCache {
  savedAt: number;
  banners: HeroBanner[];
}

function readCache(): HeroBanner[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BannerCache;
    if (!parsed || Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    const banners = (parsed.banners || [])
      .map(normalizeHeroBanner)
      .filter(Boolean) as HeroBanner[];
    return banners.length ? banners : null;
  } catch {
    return null;
  }
}

function writeCache(banners: HeroBanner[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), banners }));
  } catch {
    // cache na bane to bhi banner chalega
  }
}

export function clearHeroBannerCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(NEGATIVE_KEY);
  } catch {
    // ignore
  }
}

function tableMissingRecently(): boolean {
  try {
    const ts = Number(localStorage.getItem(NEGATIVE_KEY) || 0);
    return Number.isFinite(ts) && ts > 0 && Date.now() - ts < NEGATIVE_TTL_MS;
  } catch {
    return false;
  }
}

function markTableMissing(): void {
  try {
    localStorage.setItem(NEGATIVE_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

/** Homepage ke liye active banner (cache -> DB -> default). */
export function loadHeroBanners(): Promise<HeroBanner[]> {
  // Mobile + desktop dono carousel mount hote hain - ek hi call jaye.
  if (!inFlightLoad) {
    inFlightLoad = loadHeroBannersOnce().finally(() => {
      inFlightLoad = null;
    });
  }
  return inFlightLoad;
}

async function loadHeroBannersOnce(): Promise<HeroBanner[]> {
  const cached = readCache();
  if (cached) {
    const active = activeHeroBanners(cached);
    if (active.length) return active;
  }
  if (isSupabaseActive() && !tableMissingRecently()) {
    try {
      const rows = await supabaseSelect<any>(
        'hero_banners',
        'select=id,eyebrow,heading,description,cta_label,cta_url,gradient,image_url,enabled,sort_order,starts_at,ends_at&enabled=eq.true&order=sort_order.asc'
      );
      const banners = (rows || []).map(normalizeHeroBanner).filter(Boolean) as HeroBanner[];
      if (banners.length) {
        writeCache(banners);
        const active = activeHeroBanners(banners);
        if (active.length) return active;
      }
    } catch {
      markTableMissing();
      // table abhi bani nahi / DB band — default banner
    }
  }
  return activeHeroBanners(DEFAULT_HERO_BANNERS);
}

/** Admin: saare banner (disabled/scheduled bhi). DB na mile to error. */
export async function adminListHeroBanners(): Promise<HeroBanner[]> {
  const rows = await supabaseSelect<any>(
    'hero_banners',
    'select=id,eyebrow,heading,description,cta_label,cta_url,gradient,image_url,enabled,sort_order,starts_at,ends_at&order=sort_order.asc'
  );
  return (rows || []).map(normalizeHeroBanner).filter(Boolean) as HeroBanner[];
}

function toRow(banner: HeroBanner): Record<string, unknown> {
  return {
    id: banner.id,
    eyebrow: banner.eyebrow,
    heading: banner.heading,
    description: banner.description,
    cta_label: banner.ctaLabel,
    cta_url: banner.ctaUrl,
    gradient: banner.gradient,
    image_url: banner.imageUrl ?? null,
    enabled: banner.enabled,
    sort_order: banner.sortOrder,
    starts_at: banner.startsAt || null,
    ends_at: banner.endsAt || null,
  };
}

/** Admin: create ya update (upsert). RLS sirf admin role ko likhne deta hai. */
export async function adminSaveHeroBanner(banner: HeroBanner): Promise<void> {
  const clean = normalizeHeroBanner({ ...banner, cta_url: banner.ctaUrl, cta_label: banner.ctaLabel });
  if (!clean) throw new Error('Banner data sahi nahi hai — heading aur CTA URL check karo.');
  await supabaseTableRequest('POST', 'hero_banners', 'on_conflict=id', toRow(clean), {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
  clearHeroBannerCache();
}

export async function adminDeleteHeroBanner(id: string): Promise<void> {
  await supabaseTableRequest('DELETE', 'hero_banners', `id=eq.${encodeURIComponent(id)}`);
  clearHeroBannerCache();
}

/** Admin: naya kram save karo (har banner ka sort_order update). */
export async function adminReorderHeroBanners(ordered: HeroBanner[]): Promise<void> {
  for (let i = 0; i < ordered.length; i += 1) {
    await supabaseTableRequest(
      'PATCH',
      'hero_banners',
      `id=eq.${encodeURIComponent(ordered[i].id)}`,
      { sort_order: i + 1 },
      { Prefer: 'return=minimal' }
    );
  }
  clearHeroBannerCache();
}
