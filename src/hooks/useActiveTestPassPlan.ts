import { useEffect, useState } from 'react';
import { useOptionalAuth } from '../context/AuthContext';
import { getValidSupabaseSession, isSupabaseActive } from '../lib/supabase';
import { checkTestPassStatus, type TestPassPlanId } from '../services/testPassService';

// Library cards ko pass-aware banane ke liye ek baar status fetch.
// Guest / bina Supabase session ke koi call nahi (401 noise nahi);
// uid-wise cache taaki PYQ+CBT dono library mount par duplicate na ho.
const cache = new Map<string, Promise<TestPassPlanId | null>>();

function fetchPlan(uid: string): Promise<TestPassPlanId | null> {
  const existing = cache.get(uid);
  if (existing) return existing;
  const promise = (async (): Promise<TestPassPlanId | null> => {
    if (isSupabaseActive()) {
      const session = await getValidSupabaseSession().catch(() => null);
      if (!session?.accessToken) return null;
    }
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

export function useActiveTestPassPlan(): TestPassPlanId | null {
  const authCtx = useOptionalAuth();
  const uid = authCtx?.user?.uid || null;
  const [plan, setPlan] = useState<TestPassPlanId | null>(null);

  useEffect(() => {
    if (!uid) {
      setPlan(null);
      return;
    }
    let cancelled = false;
    fetchPlan(uid)
      .then((result) => {
        if (!cancelled) setPlan(result);
      })
      .catch(() => {
        if (!cancelled) setPlan(null);
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  return plan;
}
