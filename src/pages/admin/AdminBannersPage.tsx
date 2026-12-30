import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_HERO_BANNERS,
  HeroBanner,
  sanitizeBannerGradient,
  sanitizeBannerImageUrl,
  sanitizeBannerText,
  validateBannerUrl,
} from '../../data/heroBanners';
import {
  adminDeleteHeroBanner,
  adminListHeroBanners,
  adminReorderHeroBanners,
  adminSaveHeroBanner,
} from '../../services/heroBannerService';

interface AdminBannersPageProps {
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const emptyBanner = (sortOrder: number): HeroBanner => ({
  id: `banner-${Date.now()}`,
  eyebrow: 'OMRWALLAH',
  heading: '',
  description: '',
  ctaLabel: 'Open',
  ctaUrl: 'practice',
  gradient: 'linear-gradient(125deg,#112b5b,#194ead 110%)',
  enabled: true,
  sortOrder,
  startsAt: null,
  endsAt: null,
});

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-[#2463eb]';
const labelClass = 'block text-xs font-bold uppercase tracking-wide text-slate-500';

/**
 * Banner Management — homepage hero carousel ke banner.
 * Supabase `hero_banners` table (RLS: sirf admin likh sakta hai).
 * Table na bani ho to error dikhega aur default banner chalte rahenge;
 * SQL file supabase/hero-banners.sql Ritik ko chalani hai.
 */
export const AdminBannersPage: React.FC<AdminBannersPageProps> = ({ showToast }) => {
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [draft, setDraft] = useState<HeroBanner | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await adminListHeroBanners();
      setBanners(rows.length ? rows : DEFAULT_HERO_BANNERS);
      if (!rows.length) {
        setError('DB me abhi koi banner nahi hai — default banner dikh rahe hain. Save karne par DB me jayenge (table bani honi chahiye: supabase/hero-banners.sql).');
      }
    } catch (e) {
      setBanners(DEFAULT_HERO_BANNERS);
      setError(
        `Banner DB se nahi mile (${e instanceof Error ? e.message : 'error'}). Default banner chal rahe hain. Table banane ke liye supabase/hero-banners.sql chalao.`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveDraft = async () => {
    if (!draft) return;
    const heading = sanitizeBannerText(draft.heading, 80);
    const ctaUrl = validateBannerUrl(draft.ctaUrl);
    if (!heading) {
      showToast?.('Heading zaroori hai.', 'error');
      return;
    }
    if (!ctaUrl) {
      showToast?.('CTA URL sahi nahi hai — internal route (jaise practice) ya https:// URL do.', 'error');
      return;
    }
    const clean: HeroBanner = {
      ...draft,
      heading,
      eyebrow: sanitizeBannerText(draft.eyebrow, 32) || 'OMRWALLAH',
      description: sanitizeBannerText(draft.description, 160),
      ctaLabel: sanitizeBannerText(draft.ctaLabel, 32) || 'Open',
      ctaUrl,
      gradient: sanitizeBannerGradient(draft.gradient),
      imageUrl: sanitizeBannerImageUrl(draft.imageUrl),
    };
    setSaving(true);
    try {
      await adminSaveHeroBanner(clean);
      showToast?.('Banner save ho gaya.', 'success');
      setDraft(null);
      await load();
    } catch (e) {
      showToast?.(e instanceof Error ? e.message : 'Save fail hua.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (banner: HeroBanner) => {
    if (!window.confirm(`"${banner.heading}" banner delete karu?`)) return;
    try {
      await adminDeleteHeroBanner(banner.id);
      showToast?.('Banner delete ho gaya.', 'info');
      await load();
    } catch (e) {
      showToast?.(e instanceof Error ? e.message : 'Delete fail hua.', 'error');
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const next = [...banners];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBanners(next);
    try {
      await adminReorderHeroBanners(next);
      showToast?.('Banner kram save ho gaya.', 'success');
    } catch (e) {
      showToast?.(e instanceof Error ? e.message : 'Kram save fail hua.', 'error');
      await load();
    }
  };

  const toggleEnabled = async (banner: HeroBanner) => {
    try {
      await adminSaveHeroBanner({ ...banner, enabled: !banner.enabled });
      await load();
    } catch (e) {
      showToast?.(e instanceof Error ? e.message : 'Update fail hua.', 'error');
    }
  };

  const preview = draft || banners[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Banner Management</h1>
          <p className="text-sm text-slate-600">
            Homepage mobile hero carousel ke banner — create, edit, delete, reorder, schedule.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDraft(emptyBanner(banners.length + 1))}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2463eb] px-4 py-2.5 text-sm font-bold text-white"
        >
          <Plus className="h-4 w-4" /> Naya Banner
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          {error}
        </div>
      )}
      {loading && <p className="text-sm font-semibold text-slate-600">Banner load ho rahe hain…</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* List */}
        <div className="space-y-3">
          {banners.map((banner, i) => (
            <article key={banner.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div
                className="mb-3 rounded-xl px-4 py-3 text-white"
                style={{ background: banner.gradient }}
              >
                <p className="text-[10px] font-bold tracking-widest text-[#b5d4ff]">{banner.eyebrow}</p>
                <p className="text-base font-extrabold leading-tight">{banner.heading}</p>
                <p className="text-xs text-[#dceaff]">{banner.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="rounded-md bg-slate-100 px-2 py-1">#{i + 1}</span>
                <span className="rounded-md bg-slate-100 px-2 py-1">{banner.ctaLabel} → {banner.ctaUrl}</span>
                <span className={`rounded-md px-2 py-1 ${banner.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {banner.enabled ? 'Enabled' : 'Disabled'}
                </span>
                {(banner.startsAt || banner.endsAt) && (
                  <span className="rounded-md bg-slate-100 px-2 py-1">
                    {banner.startsAt ? new Date(banner.startsAt).toLocaleDateString() : '…'} –{' '}
                    {banner.endsAt ? new Date(banner.endsAt).toLocaleDateString() : '…'}
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setDraft({ ...banner })} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold disabled:opacity-40">
                  <ArrowUp className="h-3.5 w-3.5" /> Upar
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === banners.length - 1} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold disabled:opacity-40">
                  <ArrowDown className="h-3.5 w-3.5" /> Neeche
                </button>
                <button type="button" onClick={() => toggleEnabled(banner)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold">
                  {banner.enabled ? 'Disable' : 'Enable'}
                </button>
                <button type="button" onClick={() => remove(banner)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Editor + preview */}
        <div className="space-y-4">
          {preview && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Eye className="h-4 w-4" /> Preview (mobile + desktop)
              </p>
              <div className="mx-auto w-[320px] max-w-full overflow-hidden rounded-[16px] text-white" style={{ background: sanitizeBannerGradient(preview.gradient) }}>
                <div className="p-4">
                  <p className="text-[10px] font-bold tracking-widest text-[#b5d4ff]">{preview.eyebrow}</p>
                  <p className="my-1 text-xl font-extrabold leading-tight">{preview.heading || 'Heading yahan dikhegi'}</p>
                  <p className="text-xs text-[#dceaff]">{preview.description}</p>
                  <span className="mt-3 inline-block rounded-[9px] bg-white px-3 py-2 text-xs font-bold text-[#1546a6]">
                    {preview.ctaLabel || 'Open'}
                  </span>
                </div>
              </div>
              <div className="mt-3 overflow-hidden rounded-[16px] text-white" style={{ background: sanitizeBannerGradient(preview.gradient) }}>
                <div className="p-5">
                  <p className="text-[10px] font-bold tracking-widest text-[#b5d4ff]">{preview.eyebrow}</p>
                  <p className="my-1 text-2xl font-extrabold leading-tight">{preview.heading || 'Heading yahan dikhegi'}</p>
                  <p className="text-sm text-[#dceaff]">{preview.description}</p>
                </div>
              </div>
            </div>
          )}

          {draft && (
            <form
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
              onSubmit={(e) => {
                e.preventDefault();
                saveDraft();
              }}
            >
              <h2 className="text-sm font-extrabold text-slate-900">Banner {draft.heading ? 'edit' : 'create'} karo</h2>
              <div>
                <label className={labelClass} htmlFor="banner-eyebrow">Eyebrow (chhota label)</label>
                <input id="banner-eyebrow" className={inputClass} value={draft.eyebrow} maxLength={32} onChange={(e) => setDraft({ ...draft, eyebrow: e.target.value })} />
              </div>
              <div>
                <label className={labelClass} htmlFor="banner-heading">Heading *</label>
                <input id="banner-heading" className={inputClass} value={draft.heading} maxLength={80} required onChange={(e) => setDraft({ ...draft, heading: e.target.value })} />
              </div>
              <div>
                <label className={labelClass} htmlFor="banner-desc">Description</label>
                <textarea id="banner-desc" className={inputClass} value={draft.description} maxLength={160} rows={2} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="banner-cta">CTA label</label>
                  <input id="banner-cta" className={inputClass} value={draft.ctaLabel} maxLength={32} onChange={(e) => setDraft({ ...draft, ctaLabel: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="banner-url">CTA URL / route *</label>
                  <input id="banner-url" className={inputClass} value={draft.ctaUrl} placeholder="practice ya https://…" required onChange={(e) => setDraft({ ...draft, ctaUrl: e.target.value })} />
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="banner-gradient">Gradient / rang</label>
                <input id="banner-gradient" className={inputClass} value={draft.gradient} onChange={(e) => setDraft({ ...draft, gradient: e.target.value })} />
                <p className="mt-1 text-[11px] text-slate-500">linear-gradient(125deg,#112b5b,#194ead) ya #112b5b jaisa hex rang.</p>
              </div>
              <div>
                <label className={labelClass} htmlFor="banner-image">Image URL (optional, https)</label>
                <input id="banner-image" className={inputClass} value={draft.imageUrl || ''} placeholder="https://…" onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value || undefined })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="banner-start">Schedule start</label>
                  <input id="banner-start" type="datetime-local" className={inputClass} value={draft.startsAt ? draft.startsAt.slice(0, 16) : ''} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="banner-end">Schedule expiry</label>
                  <input id="banner-end" type="datetime-local" className={inputClass} value={draft.endsAt ? draft.endsAt.slice(0, 16) : ''} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} />
                Enabled (homepage par dikhe)
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={saving} className="rounded-xl bg-[#2463eb] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                  {saving ? 'Save ho raha hai…' : 'Save Banner'}
                </button>
                <button type="button" onClick={() => setDraft(null)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
