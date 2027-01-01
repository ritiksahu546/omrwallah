import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  Mail,
  Play,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Breadcrumbs } from '../components/common/Breadcrumbs';
import { AuthModal } from '../components/common/AuthModal';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { ensureSupabaseAccessToken, isSupabaseActive } from '../lib/supabase';
import { trackOMREvent } from '../utils/analytics';
import { isAndroidApp } from '../utils/appContext';

interface MyPurchasesPageProps {
  onNavigate: (route: string) => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
}

interface Purchase {
  product: string;
  planId: string;
  amountPaise: number | null;
  currency: string;
  status: string;
  purchasedAt: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  orderId: string;
}

const SUPPORT_EMAIL = 'omrwallah@gmail.com';

function normalizeKey(value: string): string {
  return String(value || '').trim().toLowerCase().replace(/_/g, '-');
}

function isTestPass(p: Purchase): boolean {
  const product = normalizeKey(p.product);
  return product.includes('test-pass') || product.includes('testpass') || p.planId === 'teaching' || p.planId === 'all-govt';
}

function isNotes(p: Purchase): boolean {
  const product = normalizeKey(p.product);
  return product.includes('notes') || p.planId === 'ctet-paper-1-notes';
}

function isPlanner(p: Purchase): boolean {
  const product = normalizeKey(p.product);
  return product.includes('planner') || p.planId === 'basic' || p.planId === 'complete';
}

function productName(p: Purchase): string {
  if (isTestPass(p)) {
    if (p.planId === 'teaching') return 'Teaching Test Pass';
    if (p.planId === 'all-govt') return 'All Govt Exam Pass';
    return 'OMRWallah Test Pass';
  }
  if (isNotes(p)) return 'CTET Paper 1 Handwritten Notes (Hindi + English)';
  if (isPlanner(p)) {
    if (p.planId === 'basic') return 'Exam Planner — Basic';
    if (p.planId === 'complete') return 'Exam Planner — Complete Bundle';
    return 'Exam Planner';
  }
  const label = `${p.product} ${p.planId}`.trim().replace(/[-_]+/g, ' ');
  return label ? label.replace(/\b\w/g, (c) => c.toUpperCase()) : 'OMRWallah Purchase';
}

type DerivedStatus = 'active' | 'expired' | 'refunded' | 'pending';

function derivedStatus(p: Purchase): DerivedStatus {
  const status = normalizeKey(p.status);
  if (status.includes('refund')) return 'refunded';
  if (status.includes('expire')) return 'expired';
  if (p.expiresAt) {
    const expiry = new Date(p.expiresAt).getTime();
    if (Number.isFinite(expiry) && expiry < Date.now()) return 'expired';
  }
  if (status.includes('pending') || status.includes('created') || status.includes('processing')) return 'pending';
  return 'active';
}

const STATUS_META: Record<DerivedStatus, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  expired: { label: 'Expired', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  refunded: { label: 'Refunded', className: 'bg-rose-50 text-rose-800 border-rose-200' },
  pending: { label: 'Pending', className: 'bg-slate-100 text-slate-700 border-slate-200' },
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function remainingDays(p: Purchase): number | null {
  if (!p.expiresAt) return null;
  const expiry = new Date(p.expiresAt).getTime();
  if (!Number.isFinite(expiry)) return null;
  return Math.max(0, Math.floor((expiry - Date.now()) / 86_400_000));
}

function formatPrice(p: Purchase): string {
  if (p.amountPaise === null) return 'Granted';
  const rupees = (Number(p.amountPaise) || 0) / 100;
  const symbol = (p.currency || 'INR').toUpperCase() === 'INR' ? '₹' : `${p.currency} `;
  return `${symbol}${rupees.toLocaleString('en-IN', { maximumFractionDigits: rupees % 1 ? 2 : 0 })}`;
}

export const MyPurchasesPage: React.FC<MyPurchasesPageProps> = ({ onNavigate }) => {
  const { user, loading: authLoading } = useAuth();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(null);

  const [claimOrderId, setClaimOrderId] = useState('');
  const [claimPaymentId, setClaimPaymentId] = useState('');
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);

  // Supabase mode me SIRF Supabase token API ko jayega (2026-12-30 fix):
  // pehle session na mile to Firebase token fallback bhej diya jata tha aur
  // /api/account/purchases 401 'session verify nahi ho saka' deta tha,
  // jabki navbar signed-in dikhta tha. Ab central helper Firebase login
  // se bridge karke naya Supabase session banata hai; Firebase token sirf
  // bridge endpoint ko jata hai, purchases/claim API ko kabhi nahi.
  const getBearerToken = useCallback(
    async (forceSessionRefresh = false): Promise<string | null> => {
      if (isSupabaseActive()) {
        return ensureSupabaseAccessToken(
          async () => (auth?.currentUser ? auth.currentUser.getIdToken() : null),
          { force: forceSessionRefresh },
        ).catch(() => null);
      }
      try {
        if (user) return await user.getIdToken();
      } catch {
        // ignore
      }
      return null;
    },
    [user],
  );

  // 401 aaye to ek baar session re-bridge/refresh karke retry; dusri baar
  // bhi fail ho to caller saaf message + sign-in prompt dikhata hai.
  const fetchWithSessionRetry = useCallback(
    async (url: string, init?: RequestInit): Promise<Response | null> => {
      const token = await getBearerToken();
      if (!token) return null;
      const doFetch = (bearer: string) =>
        fetch(url, {
          ...init,
          signal: init?.signal || AbortSignal.timeout(30000),
          headers: { ...(init?.headers || {}), Authorization: `Bearer ${bearer}` },
        });
      const res = await doFetch(token);
      if (res.status !== 401 || !isSupabaseActive()) return res;
      const retryToken = await getBearerToken(true);
      if (!retryToken || retryToken === token) return res;
      return doFetch(retryToken);
    },
    [getBearerToken],
  );

  const fetchPurchases = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setError(null);
    setNeedsSignIn(false);
    try {
      const res = await fetchWithSessionRetry('/api/account/purchases');
      if (!res) {
        setNeedsSignIn(true);
        setError(
          'Login session connect nahi ho saka. Dobara sign in karein — purchases usi account par dikhengi jis se kharida tha.',
        );
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) setNeedsSignIn(true);
        setError(
          res.status === 401
            ? 'Login session connect nahi ho saka. Dobara sign in karein — purchases usi account par dikhengi jis se kharida tha.'
            : data?.userMessage || data?.error || data?.message ||
              'Purchases load nahi ho paayi. Thodi der baad dobara try karein.'
        );
        return;
      }
      const list = Array.isArray(data?.purchases) ? data.purchases : [];
      setPurchases(
        list.map((row: any) => ({
          product: String(row?.product || ''),
          planId: String(row?.planId || ''),
          amountPaise: row?.amountPaise === null || row?.amountPaise === undefined ? null : Number(row.amountPaise) || 0,
          currency: String(row?.currency || 'INR'),
          status: String(row?.status || ''),
          purchasedAt: row?.purchasedAt || null,
          startsAt: row?.startsAt || null,
          expiresAt: row?.expiresAt || null,
          orderId: String(row?.orderId || ''),
        }))
      );
    } catch {
      setError('Server se connect nahi ho paaya. Internet check karke dobara try karein.');
    } finally {
      setIsLoading(false);
    }
  }, [user, fetchWithSessionRetry]);

  useEffect(() => {
    if (user) void fetchPurchases();
  }, [user, fetchPurchases]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClaiming) return;
    const orderId = claimOrderId.trim();
    const paymentId = claimPaymentId.trim();
    setClaimError(null);
    setClaimSuccess(null);
    if (!/^order_[A-Za-z0-9]{6,64}$/.test(orderId) || !/^pay_[A-Za-z0-9]{6,64}$/.test(paymentId)) {
      setClaimError('Kripya sahi Razorpay Order ID (order_...) aur Payment ID (pay_...) dalein.');
      return;
    }
    setIsClaiming(true);
    try {
      const res = await fetchWithSessionRetry('/api/payments/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, paymentId }),
      });
      if (!res) {
        setNeedsSignIn(true);
        setClaimError(
          'Login session connect nahi ho saka. Dobara sign in karke claim karein.',
        );
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        if (res.status === 401) setNeedsSignIn(true);
        setClaimError(
          res.status === 401
            ? 'Login session connect nahi ho saka. Dobara sign in karke claim karein.'
            : data?.userMessage || data?.error || data?.message ||
              'Ye purchase is account se link nahi ho paayi. Order ID + Payment ID check karein.'
        );
        return;
      }
      trackOMREvent('purchase_recovered', {
        transaction_id: orderId,
        item_id: normalizeKey(`${data.product || 'purchase'}_${data.planId || ''}`).replace(/-/g, '_').slice(0, 60),
        source: 'claim',
        source_page: 'my-purchases',
      });
      setClaimSuccess(
        data.alreadyLinked
          ? 'Ye purchase pehle se is account se judi hui hai. Neeche list me dikh rahi hai.'
          : 'Purchase is account se link ho gayi hai. Neeche list refresh ho rahi hai.'
      );
      setClaimOrderId('');
      setClaimPaymentId('');
      await fetchPurchases();
    } catch {
      setClaimError('Server se connect nahi ho paaya. Thodi der baad dobara try karein.');
    } finally {
      setIsClaiming(false);
    }
  };

  const renderActions = (p: Purchase) => {
    const status = derivedStatus(p);
    if (isTestPass(p)) {
      if (status === 'active') {
        return (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate('pyq')} className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-primary text-xs">
              <Play className="w-3.5 h-3.5" /> Start Practice
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-secondary text-xs"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
          </div>
        );
      }
      if (isAndroidApp()) return null;
      return (
        <button type="button" onClick={() => onNavigate('test-pass')} className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-primary text-xs">
          <RotateCcw className="w-3.5 h-3.5" /> Renew Pass
        </button>
      );
    }
    if (isNotes(p)) return 'CTET Paper 1 Handwritten Notes (Hindi + English)';
  if (isPlanner(p)) {
      return (
        <div className="flex flex-wrap gap-2">
          {status !== 'refunded' && (
            <button
              type="button"
              onClick={() => onNavigate('exam-planner')}
              className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-primary text-xs"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
          )}
          {!isAndroidApp() && (status === 'expired' || status === 'refunded') && (
            <button type="button" onClick={() => onNavigate('exam-planner')} className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-secondary text-xs">
              <RotateCcw className="w-3.5 h-3.5" /> Buy Again
            </button>
          )}
        </div>
      );
    }
    return (
      <button type="button" onClick={() => onNavigate('dashboard')} className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-secondary text-xs">
        Open Dashboard <ArrowRight className="w-3.5 h-3.5" />
      </button>
    );
  };

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8 min-w-0">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Dashboard', route: 'dashboard', path: '/dashboard' },
            { label: 'My Purchases' },
          ]}
          onNavigate={onNavigate}
        />

        <header className="ow-card bg-white p-6 sm:p-8 space-y-2">
          <div className="ow-kicker">Account • Orders &amp; Access</div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
            <Receipt className="w-8 h-8 text-[#047857] shrink-0" /> My Purchases
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Aapke Test Pass aur Exam Planner orders, unki validity aur access yahan dikhega.
            Guest me kharida tha to neeche Order ID + Payment ID se purchase is account se link kar lein.
          </p>
        </header>

        {authLoading ? (
          <div className="ow-card bg-white p-8 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500" aria-busy="true">
            <Loader2 className="w-4 h-4 animate-spin" /> Login check ho raha hai...
          </div>
        ) : !user ? (
          <section className="ow-card bg-white p-6 sm:p-8 text-center space-y-4">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#047857]">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">Purchases dekhne ke liye login karein</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Aapki purchases aapke account se judi hoti hain. Usi email se sign in karein jis se
              kharida tha, ya naya free account bana kar guest purchase claim kar lein.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button type="button" onClick={() => setAuthModalMode('login')} className="px-5 py-2.5 ow-btn-primary text-xs sm:text-sm">
                Sign In
              </button>
              <button type="button" onClick={() => setAuthModalMode('signup')} className="px-5 py-2.5 ow-btn-secondary text-xs sm:text-sm">
                Create Free Account
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="ow-card bg-white p-4 sm:p-6 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold text-slate-900">Aapke Orders</h2>
                <button
                  type="button"
                  onClick={() => void fetchPurchases()}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 ow-btn-secondary text-xs disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>

              {isLoading && purchases.length === 0 ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500" aria-busy="true">
                  <Loader2 className="w-4 h-4 animate-spin" /> Purchases load ho rahi hain...
                </div>
              ) : error ? (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 space-y-3">
                  <p className="flex items-start gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {needsSignIn && (
                      <button type="button" onClick={() => setAuthModalMode('login')} className="px-4 py-2 ow-btn-primary text-xs">
                        Dobara Sign In Karein
                      </button>
                    )}
                    <button type="button" onClick={() => void fetchPurchases()} className="px-4 py-2 ow-btn-secondary text-xs">
                      Dobara Try Karein
                    </button>
                  </div>
                </div>
              ) : purchases.length === 0 ? (
                <div className="py-8 text-center space-y-4">
                  <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                    Is account par abhi koi purchase nahi dikhi. Guest me kharida tha to neeche
                    claim form se link karein, ya naya pass / planner lein.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button type="button" onClick={() => onNavigate('test-pass')} className="px-5 py-2.5 ow-btn-primary text-xs sm:text-sm">
                      Test Pass Dekhein
                    </button>
                    <button type="button" onClick={() => onNavigate('exam-planner')} className="px-5 py-2.5 ow-btn-secondary text-xs sm:text-sm">
                      Exam Planner Dekhein
                    </button>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-3 pr-4 font-bold">Product</th>
                        <th className="py-3 pr-4 font-bold">Price</th>
                        <th className="py-3 pr-4 font-bold">Purchased</th>
                        <th className="py-3 pr-4 font-bold">Status</th>
                        <th className="py-3 pr-4 font-bold">Expiry</th>
                        {purchases.some((row) => row.orderId) && (
                          <th className="py-3 pr-4 font-bold">Order Ref</th>
                        )}
                        <th className="py-3 font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchases.map((p, idx) => {
                        const status = derivedStatus(p);
                        const meta = STATUS_META[status];
                        const days = remainingDays(p);
                        return (
                          <tr key={`${p.orderId || 'order'}-${idx}`} className="border-b border-slate-100 align-top">
                            <td className="py-4 pr-4">
                              <div className="font-extrabold text-slate-900">{productName(p)}</div>
                              {p.startsAt && (
                                <div className="text-xs text-slate-500 mt-0.5">Start: {formatDate(p.startsAt)}</div>
                              )}
                            </td>
                            <td className="py-4 pr-4 font-bold text-slate-900 whitespace-nowrap">{formatPrice(p)}</td>
                            <td className="py-4 pr-4 text-slate-700 whitespace-nowrap">{formatDate(p.purchasedAt)}</td>
                            <td className="py-4 pr-4">
                              <span className={`inline-flex px-2.5 py-1 rounded-full border text-xs font-bold ${meta.className}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className="py-4 pr-4 text-slate-700 whitespace-nowrap">
                              {p.expiresAt ? (
                                <>
                                  <div className="inline-flex items-center gap-1">
                                    <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                                    {formatDate(p.expiresAt)}
                                  </div>
                                  {status === 'active' && days !== null && (
                                    <div className="text-xs font-semibold text-emerald-700 mt-0.5">
                                      {days === 0 ? 'Aaj last din' : `${days} din baki`}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-500">Lifetime / PDF</span>
                              )}
                            </td>
                            {purchases.some((row) => row.orderId) && (
                              <td className="py-4 pr-4 font-mono text-xs text-slate-600 break-all max-w-[160px]">
                                {p.orderId || 'Granted'}
                              </td>
                            )}
                            <td className="py-4">{renderActions(p)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="ow-card bg-white p-6 sm:p-8 space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#047857]" /> Guest Purchase Claim Karein
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                Bina login kharida tha? Razorpay receipt / email me mile Order ID (order_...) aur
                Payment ID (pay_...) dalein — server verify karke purchase is account se link kar dega.
              </p>
              <form onSubmit={handleClaim} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                <div>
                  <label htmlFor="claim-order" className="block text-xs font-bold text-slate-700 mb-1">Order ID</label>
                  <input
                    id="claim-order"
                    type="text"
                    value={claimOrderId}
                    onChange={(e) => setClaimOrderId(e.target.value)}
                    placeholder="order_..."
                    autoComplete="off"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:outline-none focus:border-[#047857]"
                  />
                </div>
                <div>
                  <label htmlFor="claim-payment" className="block text-xs font-bold text-slate-700 mb-1">Payment ID</label>
                  <input
                    id="claim-payment"
                    type="text"
                    value={claimPaymentId}
                    onChange={(e) => setClaimPaymentId(e.target.value)}
                    placeholder="pay_..."
                    autoComplete="off"
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:outline-none focus:border-[#047857]"
                  />
                </div>
                <button type="submit" disabled={isClaiming} className="min-h-[44px] px-5 py-2.5 ow-btn-primary text-xs sm:text-sm disabled:opacity-50">
                  {isClaiming ? 'Verify ho raha hai...' : 'Claim Purchase'}
                </button>
              </form>
              {claimError && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs sm:text-sm font-semibold text-rose-900 space-y-2">
                  <p>{claimError}</p>
                  {needsSignIn && (
                    <button type="button" onClick={() => setAuthModalMode('login')} className="px-4 py-2 ow-btn-primary text-xs">
                      Dobara Sign In Karein
                    </button>
                  )}
                </div>
              )}
              {claimSuccess && (
                <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs sm:text-sm font-semibold text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> {claimSuccess}
                </p>
              )}
            </section>
          </>
        )}

        <section className="ow-card bg-emerald-50/60 border border-emerald-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <Mail className="w-6 h-6 text-[#047857] shrink-0" />
          <div className="flex-1 text-sm text-slate-700 leading-relaxed">
            <span className="font-extrabold text-slate-900">Purchase me dikkat hai?</span>{' '}
            Order ID ke saath humein email karein, hum access check karke madad karenge.
          </div>
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('OMRWallah purchase support')}`}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 ow-btn-secondary text-xs sm:text-sm"
          >
            <Mail className="w-4 h-4" /> {SUPPORT_EMAIL}
          </a>
        </section>
      </div>

      <AuthModal
        isOpen={authModalMode !== null}
        mode={authModalMode || 'login'}
        onClose={() => setAuthModalMode(null)}
        onSwitchMode={(mode) => setAuthModalMode(mode)}
        onSuccess={() => {
          setAuthModalMode(null);
          setNeedsSignIn(false);
          void fetchPurchases();
        }}
      />
    </div>
  );
};
