import { useEffect, useState } from 'react';
import { useOptionalAuth } from '../context/AuthContext';
import { checkTestPassStatus, type TestPassPlanId } from '../services/testPassService';

// Library cards ko pass-aware banane ke liye ek baar status fetch.
// Guest / bina Supabase session ke koi call nahi (401 noise nahi);
// uid-wise cache taaki PYQ+CBT dono library mount par duplicate na ho.
const cache = new Map<string, Promise<TestPassPlanId | null>>();

function fetchPlan(uid: string): Promise<TestPassPlanId | null> {
  const existing = cache.get(uid);
  if (existing) return existing;
  const promise = (async (): Promise<TestPassPlanId | null> => {
    // Session pre-check mat karo: Firebase login hai par Supabase session
    // bridge nahi hua ho to purana code bina check kiye null de deta tha,
    // hub cards locked dikhte the jabki detail page (jo bridge karta hai)
    // UNLOCKED dikhata tha. checkTestPassStatus khud bridge karke status
    // lata hai — hub aur detail ab ek hi raaste se agree karenge.
    const res = await checkTestPassStatus().catch(() => null);
    if (res && res.ok && res.hasActivePass && res.pass?.planId) {
      return res.pass.planId;
    }
    return null;
  })();
  cache.set(uid, promise);
  // Fail/null result hamesha ke liye cache mat karo — bridge ke baad
  // uid badlega, fir bhi purana null chipka na rahe.
  promise.then((plan) => {
    if (!plan) cache.delete(uid);
  });
  return promise;
}

export function useActiveTestPassPlanState(): {
  plan: TestPassPlanId | null;
  /** Signed-in user ka pass check abhi chal raha hai — tab tak cards par
   * locked CTA mat dikhao (pass holder ko locked flash hota tha). */
  checking: boolean;
} {
  const authCtx = useOptionalAuth();
  const uid = authCtx?.user?.uid || null;
  const [plan, setPlan] = useState<TestPassPlanId | null>(null);
  const [checking, setChecking] = useState<boolean>(Boolean(uid));

  useEffect(() => {
    if (!uid) {
      setPlan(null);
      setChecking(false);
      return;
    }
    setChecking(true);
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const load = (isRetry: boolean) => {
      fetchPlan(uid)
        .then((result) => {
          if (cancelled) return;
          setPlan(result);
          if (result || isRetry) setChecking(false);
          // Bridge/status transient fail ho to ek baar retry — warna
          // cards is mount par hamesha locked chipke rahenge.
          if (!result && !isRetry) {
            retryTimer = setTimeout(() => {
              if (!cancelled) load(true);
            }, 4000);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPlan(null);
            setChecking(false);
          }
        });
    };
    load(false);
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [uid]);

  return { plan, checking };
}

export function useActiveTestPassPlan(): TestPassPlanId | null {
  return useActiveTestPassPlanState().plan;
}
