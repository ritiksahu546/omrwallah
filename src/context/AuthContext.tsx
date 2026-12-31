import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  User,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  updatePassword as firebaseUpdatePassword,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  consumeSupabaseAuthHash,
  ensureSupabaseAccessToken,
  getStoredSupabaseSession,
  getValidSupabaseSession,
  isSupabaseActive,
  supabaseGoogleOAuthEnabled,
  supabaseResetPassword,
  supabaseSelect,
  supabaseSignInWithEmail,
  supabaseSignInWithGoogle,
  supabaseSignOut,
  supabaseSignUpWithEmail,
  supabaseUpdateDisplayName,
  supabaseUpdatePassword,
  type SupabaseSession,
} from '../lib/supabase';
import { trackOMREvent } from '../utils/analytics';
import {
  deleteAllUserCloudData,
  requestServerAccountDeletion,
} from '../services/omrFirebaseService';
import {
  AgeGroup,
  ParentalConsentStatus,
  clearAllStudentLocalData,
  saveDPDPPrivacyPreferences,
} from '../utils/privacyStorage';

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  role: 'student' | 'teacher';
  institute: string;
  targetExam: string;
  rollNumber: string;
  plan: 'free' | 'pro' | 'coaching';
  // DPDP Act preparation — age-appropriate privacy & guardian consent metadata
  ageGroup?: AgeGroup;
  parentalConsentStatus?: ParentalConsentStatus;
  guardianName?: string;
  guardianEmail?: string;
  privacyConsentUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SignUpConsentMetadata {
  ageGroup: AgeGroup;
  parentalConsentStatus: ParentalConsentStatus;
  guardianName?: string;
  guardianEmail?: string;
}

export interface DeleteAccountResult {
  ok: boolean;
  requiresReauth?: boolean;
  retryable?: boolean;
  failedSteps?: string[];
  providerId?: string;
  message: string;
  deletedSheets?: number;
  deletedResults?: number;
  deletedAttempts?: number;
  deletedBookmarks?: number;
  deletedStorageFiles?: number;
  deletionMode?: 'server' | 'client_verified';
}

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    pass: string,
    name: string,
    dpdpConsent?: SignUpConsentMetadata
  ) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  /** Recovery link se aaya hai: naya password set karna baki hai */
  passwordRecovery: boolean;
  clearPasswordRecovery: () => void;
  updatePassword: (newPassword: string) => Promise<void>;
  /** OAuth/confirm redirect fail hua to saaf error (App toast dikhata hai) */
  authRedirectError: string | null;
  clearAuthRedirectError: () => void;
  logOut: () => Promise<void>;
  updateProfileData: (data: Partial<UserProfile>) => Promise<void>;
  deleteAccountAndData: (options?: {
    password?: string;
    reauthWithGoogle?: boolean;
  }) => Promise<DeleteAccountResult>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const USER_PROFILE_CACHE_PREFIX = 'omrwallah_user_profile_';

function readCachedUserProfile(uid: string): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${USER_PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    return parsed && parsed.userId === uid ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${USER_PROFILE_CACHE_PREFIX}${profile.userId}`,
      JSON.stringify(profile)
    );
  } catch {
    // ignore storage quota errors
  }
}

function buildCoreProfilePayload(profile: UserProfile): Record<string, string> {
  return {
    userId: profile.userId,
    name: String(profile.name || 'Student').trim().slice(0, 100),
    email: String(profile.email || '').trim().toLowerCase().slice(0, 150),
    role: profile.role === 'teacher' ? 'teacher' : 'student',
    institute: String(profile.institute || '').trim().slice(0, 150),
    targetExam: String(profile.targetExam || '').trim().slice(0, 100),
    rollNumber: String(profile.rollNumber || '').trim().slice(0, 50),
    plan: 'free',
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const msg = String((err as { message?: string })?.message || '').toLowerCase();
  return code.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

/**
 * Supabase session ko existing `user` shape (Firebase User) me adapt karta hai
 * taaki baaki app (uid/email/displayName/getIdToken) bina badle chale.
 * getIdToken Supabase access token deta hai — server use verifySupabaseAccessToken
 * se check karta hai. Sirf flag on (VITE_BACKEND=supabase) par use hota hai.
 */
function supabaseSessionToAuthUser(session: SupabaseSession): User {
  const adapter = {
    uid: session.user.id,
    email: session.user.email,
    displayName: session.user.displayName,
    emailVerified: session.user.emailVerified,
    providerData: [{ providerId: 'password', email: session.user.email }],
    metadata: {},
    getIdToken: async (forceRefresh?: boolean) => {
      // Expired token kabhi return nahi (2026-12-30 fix) — pehle stored
      // expired accessToken fallback me chala jata tha aur API 401 deti
      // thi, jabki navbar signed-in dikhta tha. Session sach me khatam
      // ho to saaf error; caller re-bridge/sign-in prompt dikhayega.
      const valid = await getValidSupabaseSession(forceRefresh === true);
      if (valid?.accessToken) return valid.accessToken;
      throw withAuthErrorCode(
        'Login session expire ho gaya hai. Dobara sign in karein.',
        'auth/session-expired'
      );
    },
    getIdTokenResult: async (forceRefresh?: boolean) => {
      const valid = await getValidSupabaseSession(forceRefresh === true);
      if (!valid?.accessToken) {
        throw withAuthErrorCode(
          'Login session expire ho gaya hai. Dobara sign in karein.',
          'auth/session-expired'
        );
      }
      return {
        token: valid.accessToken,
        authTime: new Date().toISOString(),
      };
    },
  };
  return adapter as unknown as User;
}

function withAuthErrorCode(message: string, code: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const fetchedUidRef = React.useRef<string | null>(null);
  // Prevents onAuthStateChanged from racing signUpWithEmail / signInWithGoogle on initial profile creation
  const authWriteInProgressRef = React.useRef<boolean>(false);
  // Kaunsa backend current session de raha hai (flag off par hamesha 'firebase')
  const authBackendRef = React.useRef<'firebase' | 'supabase' | null>(null);
  // Firebase->Supabase bridge: uid-wise last-attempt time. Pehle one-shot
  // guard tha — ek transient fail ya session expire+refresh-fail ke baad
  // recovery kabhi nahi hoti thi (navbar signed-in, pass/purchases 401).
  // Ab cooldown ke baad retry allowed hai (2026-12-30 fix); in-flight
  // promise shared taaki listener + sign-in flow race na karein.
  const bridgeAttemptedRef = React.useRef<Map<string, number>>(new Map());
  const bridgeInFlightRef = React.useRef<Map<string, Promise<boolean>>>(new Map());
  // Bridge warning dikhaya gaya hai ya nahi — baad me bridge success ho to
  // wahi warning clear ho (OAuth wala error galti se na ude).
  const bridgeWarningShownRef = React.useRef<boolean>(false);

  // Supabase session -> user + profile (profiles row best-effort, baaki local cache)
  const applySupabaseSession = async (
    session: SupabaseSession,
    profileOverrides?: Partial<UserProfile>
  ): Promise<void> => {
    authBackendRef.current = 'supabase';
    fetchedUidRef.current = session.user.id;
    setUser(supabaseSessionToAuthUser(session));
    const cached = readCachedUserProfile(session.user.id);
    const now = new Date().toISOString();
    let profile: UserProfile = {
      userId: session.user.id,
      name: session.user.displayName || session.user.email.split('@')[0] || 'Student',
      email: session.user.email,
      role: 'student',
      institute: '',
      targetExam: '',
      rollNumber: '',
      plan: 'free',
      ageGroup: 'unspecified',
      parentalConsentStatus: 'not_required',
      createdAt: now,
      updatedAt: now,
      ...(cached || {}),
      ...(profileOverrides || {}),
    };
    profile = { ...profile, userId: session.user.id, email: session.user.email || profile.email };
    try {
      const rows = await supabaseSelect<Record<string, any>>(
        'profiles',
        `id=eq.${encodeURIComponent(session.user.id)}&select=id,email,display_name,role,created_at`
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      if (row) {
        profile = {
          ...profile,
          name: profileOverrides?.name || row.display_name || profile.name,
          role: row.role === 'teacher' ? 'teacher' : 'student',
          createdAt: row.created_at || profile.createdAt,
        };
      }
    } catch (err) {
      console.warn('Supabase profile read failed, using local profile:', err);
    }
    writeCachedUserProfile(profile);
    setUserProfile(profile);
    try {
      localStorage.setItem('omrwallah_user_name', profile.name);
    } catch {
      // ignore
    }
  };

  /**
   * Supabase mode me Firebase user mile aur Supabase session na ho to
   * auto bridge: server verified email se Supabase session banata hai,
   * fir user Supabase identity se set hota hai (pass unlock yahi se).
   * Pehla attempt transient fail ho sakta hai (network/server cold start) —
   * isliye backoff ke saath retry hota hai aur warning SIRF saare retry
   * fail hone par dikhta hai. Pehle warning turant dikh jata tha aur
   * refresh par sab theek ho jata tha (2026-12-30 report). Asal fail par
   * saaf message — silent locked kabhi nahi.
   */
  const tryBridgeFirebaseUser = (firebaseUser: User): Promise<boolean> => {
    if (!isSupabaseActive() || !firebaseUser?.uid) return Promise.resolve(false);
    const inFlight = bridgeInFlightRef.current.get(firebaseUser.uid);
    if (inFlight) return inFlight;
    const lastAttemptAt = bridgeAttemptedRef.current.get(firebaseUser.uid) || 0;
    if (Date.now() - lastAttemptAt < 30_000) return Promise.resolve(false);
    bridgeAttemptedRef.current.set(firebaseUser.uid, Date.now());
    const promise = (async (): Promise<boolean> => {
      // 3 attempts: pehla normal, baaki force (helper ka 30s fail-cooldown
      // bypass + pehle stored-session refresh, fir bridge). Warning sirf
      // teeno fail hone ke baad — transient pehle fail par kuch nahi dikhta.
      const retryDelaysMs = [0, 1200, 2500];
      let lastError: unknown = null;
      try {
        for (let attempt = 0; attempt < retryDelaysMs.length; attempt += 1) {
          if (retryDelaysMs[attempt] > 0) {
            await new Promise((resolve) =>
              setTimeout(resolve, retryDelaysMs[attempt])
            );
          }
          try {
            // Central helper: valid session ho to wahi, warna bridge (dedupe +
            // cooldown helper ke andar bhi hai, services ke saath shared).
            const token = await ensureSupabaseAccessToken(
              () => firebaseUser.getIdToken(),
              attempt > 0 ? { force: true } : undefined
            );
            const session = token
              ? await getValidSupabaseSession().catch(() => null)
              : null;
            if (!session) {
              throw new Error('Supabase session bridge nahi ho saka.');
            }
            await applySupabaseSession(
              session,
              firebaseUser.displayName ? { name: firebaseUser.displayName } : undefined
            );
            bridgeAttemptedRef.current.delete(firebaseUser.uid);
            if (bridgeWarningShownRef.current) {
              bridgeWarningShownRef.current = false;
              setAuthRedirectError(null);
            }
            return true;
          } catch (err) {
            lastError = err;
          }
        }
        console.warn('Firebase->Supabase bridge failed after retries:', lastError);
        bridgeWarningShownRef.current = true;
        setAuthRedirectError(
          'Aapka login ho gaya hai, lekin Test Pass unlock ke liye session connect nahi ho saka. Pass unlock ke liye email / forgot-password se sign in karein.'
        );
        return false;
      } finally {
        bridgeInFlightRef.current.delete(firebaseUser.uid);
      }
    })();
    bridgeInFlightRef.current.set(firebaseUser.uid, promise);
    return promise;
  };

  const persistUserProfileSafely = async (
    uid: string,
    desiredProfile: UserProfile
  ): Promise<UserProfile> => {
    const userDocRef = doc(db, 'users', uid);

    let existingProfile: UserProfile | null = null;
    try {
      const snap = await getDoc(userDocRef);
      if (snap.exists()) {
        existingProfile = snap.data() as UserProfile;
      }
    } catch {
      // Proceed to write attempt even if pre-read fails
    }

    if (existingProfile) {
      // Document already exists: strictly preserve immutable security fields (userId, role, plan, createdAt)
      const editableUpdates: Record<string, string> = {
        name: String(desiredProfile.name || existingProfile.name || 'Student').trim().slice(0, 100),
        email: String(desiredProfile.email || existingProfile.email || '')
          .trim()
          .toLowerCase()
          .slice(0, 150),
        updatedAt: desiredProfile.updatedAt,
      };
      if (desiredProfile.institute !== undefined) {
        editableUpdates.institute = String(desiredProfile.institute).trim().slice(0, 150);
      }
      if (desiredProfile.targetExam !== undefined) {
        editableUpdates.targetExam = String(desiredProfile.targetExam).trim().slice(0, 100);
      }
      if (desiredProfile.rollNumber !== undefined) {
        editableUpdates.rollNumber = String(desiredProfile.rollNumber).trim().slice(0, 50);
      }
      if (desiredProfile.ageGroup) editableUpdates.ageGroup = desiredProfile.ageGroup;
      if (desiredProfile.parentalConsentStatus) {
        editableUpdates.parentalConsentStatus = desiredProfile.parentalConsentStatus;
      }
      if (desiredProfile.guardianName !== undefined) {
        editableUpdates.guardianName = String(desiredProfile.guardianName).trim().slice(0, 120);
      }
      if (desiredProfile.guardianEmail !== undefined) {
        editableUpdates.guardianEmail = String(desiredProfile.guardianEmail)
          .trim()
          .toLowerCase()
          .slice(0, 160);
      }
      if (desiredProfile.privacyConsentUpdatedAt) {
        editableUpdates.privacyConsentUpdatedAt = desiredProfile.privacyConsentUpdatedAt;
      }

      const mergedProfile: UserProfile = {
        ...existingProfile,
        ...editableUpdates,
        userId: existingProfile.userId || uid,
        role: existingProfile.role || 'student',
        plan: existingProfile.plan || 'free',
        createdAt: existingProfile.createdAt || desiredProfile.createdAt,
      };

      try {
        await setDoc(userDocRef, editableUpdates, { merge: true });
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          // Retry with core editable fields only in case a stricter deployed ruleset rejects optional fields
          const coreEditable = {
            name: mergedProfile.name,
            email: mergedProfile.email,
            institute: mergedProfile.institute || '',
            targetExam: mergedProfile.targetExam || '',
            rollNumber: mergedProfile.rollNumber || '',
            updatedAt: mergedProfile.updatedAt,
          };
          try {
            await setDoc(userDocRef, coreEditable, { merge: true });
          } catch (retryErr) {
            console.warn('Firestore profile merge fallback used:', retryErr);
          }
        } else {
          console.warn('Firestore profile update warning:', err);
        }
      }

      writeCachedUserProfile(mergedProfile);
      return mergedProfile;
    }

    // Fresh user creation path (no existing Firestore doc)
    try {
      await setDoc(userDocRef, desiredProfile);
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        // Retry with strict core 10-field schema in case older rules reject optional DPDP attributes
        try {
          await setDoc(userDocRef, buildCoreProfilePayload(desiredProfile));
        } catch (retryErr) {
          console.warn('Could not write user profile to Firestore, using local profile cache:', retryErr);
        }
      } else {
        console.warn('Could not write user profile to Firestore, using local profile cache:', err);
      }
    }

    writeCachedUserProfile(desiredProfile);
    return desiredProfile;
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      setLoading(false);
      return;
    }
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    const subscribeFirebase = () => {
    unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      // Supabase session active hai to Firebase events use override na karein
      if (authBackendRef.current === 'supabase') return;
      if (currentUser && isSupabaseActive()) {
        // Purana Firebase login: pehle Supabase session bridge try karo.
        // Success par user Supabase identity se set ho chuka hoga.
        const bridged = await tryBridgeFirebaseUser(currentUser);
        if (bridged || authBackendRef.current === 'supabase') {
          setLoading(false);
          return;
        }
      }
      authBackendRef.current = currentUser ? 'firebase' : null;
      setUser(currentUser);
      if (currentUser) {
        // If signUpWithEmail or signInWithGoogle is actively writing the profile, do not race it
        if (authWriteInProgressRef.current) {
          setLoading(false);
          return;
        }
        if (fetchedUidRef.current === currentUser.uid) {
          setLoading(false);
          return;
        }
        fetchedUidRef.current = currentUser.uid;
        // Fetch or create user document in Firestore
        const userDocRef = doc(db, 'users', currentUser.uid);
        try {
          const snap = await getDoc(userDocRef);
          if (snap.exists()) {
            const loaded = snap.data() as UserProfile;
            writeCachedUserProfile(loaded);
            setUserProfile(loaded);
          } else {
            const cached = readCachedUserProfile(currentUser.uid);
            const now = new Date().toISOString();
            const defaultProfile: UserProfile = cached || {
              userId: currentUser.uid,
              name: currentUser.displayName || currentUser.email?.split('@')[0] || 'Student',
              email: currentUser.email || '',
              role: 'student',
              institute: '',
              targetExam: '',
              rollNumber: '',
              plan: 'free',
              ageGroup: 'unspecified',
              parentalConsentStatus: 'not_required',
              createdAt: now,
              updatedAt: now,
            };
            const persisted = await persistUserProfileSafely(currentUser.uid, defaultProfile);
            setUserProfile(persisted);
          }
        } catch (err) {
          console.warn(
            'Error fetching user profile from Firestore, using cached/offline profile fallback:',
            err
          );
          const cached = readCachedUserProfile(currentUser.uid);
          const now = new Date().toISOString();
          setUserProfile(
            cached || {
              userId: currentUser.uid,
              name: currentUser.displayName || currentUser.email?.split('@')[0] || 'Student',
              email: currentUser.email || '',
              role: 'student',
              institute: '',
              targetExam: '',
              rollNumber: '',
              plan: 'free',
              ageGroup: 'unspecified',
              parentalConsentStatus: 'not_required',
              createdAt: now,
              updatedAt: now,
            }
          );
        }
      } else {
        fetchedUidRef.current = null;
        setUserProfile(null);
      }
      setLoading(false);
    });
    };

    // Safety: auth check kahin atke to page 20s skeleton par na ruke.
    // 6s baad loading band — user baad me aaye to subscription use set kar dega.
    const loadingSafetyTimer = window.setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 6000);

    // OAuth / email-confirm / recovery redirect hash pehle consume karo
    consumeSupabaseAuthHash()
      .then(async (hashResult) => {
        if (cancelled) return;
        if (hashResult?.error) {
          setAuthRedirectError(hashResult.error);
        }
        if (hashResult?.session) {
          await applySupabaseSession(hashResult.session);
          if (cancelled) return;
          if (hashResult.type === 'recovery') {
            setPasswordRecovery(true);
          } else {
            trackOMREvent('login', {
              method: hashResult.provider === 'google' ? 'google' : 'email',
              source_page: 'auth_redirect',
            });
          }
          setLoading(false);
          return;
        }
        startStoredSessionCheck();
      })
      .catch(() => {
        if (!cancelled) startStoredSessionCheck();
      });

    function startStoredSessionCheck() {
    if (isSupabaseActive()) {
      // Supabase-first: stored session mile to wahi, warna Firebase fallback
      getValidSupabaseSession()
        .then(async (session) => {
          if (cancelled) return;
          if (session) {
            await applySupabaseSession(session);
            if (!cancelled) setLoading(false);
          } else {
            subscribeFirebase();
          }
        })
        .catch(() => {
          if (!cancelled) subscribeFirebase();
        });
    } else {
      subscribeFirebase();
    }
    }

    return () => {
      cancelled = true;
      window.clearTimeout(loadingSafetyTimer);
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithGoogle = async () => {
    // Supabase Google OAuth code ready hai; client configure hone par
    // VITE_SUPABASE_GOOGLE_OAUTH=enabled set karte hi redirect flow chalega
    // (login GA event hash-consume par fire hota hai). Tab tak Firebase
    // Google popup fallback — Google login kabhi tootta nahi.
    if (supabaseGoogleOAuthEnabled()) {
      await supabaseSignInWithGoogle(); // PKCE redirect, wapas code/hash se session
      return;
    }
    authWriteInProgressRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        if (isSupabaseActive()) {
          // Google login Firebase se aaya hai — turant Supabase bridge,
          // warna pass locked dikhega. Fail par message + Firebase profile.
          const bridged = await tryBridgeFirebaseUser(result.user);
          if (bridged) {
            trackOMREvent('login', { method: 'google', source_page: 'auth_modal' });
            return;
          }
          authBackendRef.current = 'firebase';
          setUser(result.user);
        }
        fetchedUidRef.current = result.user.uid;
        const userDocRef = doc(db, 'users', result.user.uid);
        let existingSnapData: UserProfile | null = null;
        try {
          const snap = await getDoc(userDocRef);
          if (snap.exists()) {
            existingSnapData = snap.data() as UserProfile;
          }
        } catch {
          // fall through to safe writer
        }

        if (existingSnapData) {
          writeCachedUserProfile(existingSnapData);
          setUserProfile(existingSnapData);
        } else {
          const now = new Date().toISOString();
          const newProfile: UserProfile = {
            userId: result.user.uid,
            name: result.user.displayName || result.user.email?.split('@')[0] || 'Student',
            email: result.user.email || '',
            role: 'student',
            institute: '',
            targetExam: '',
            rollNumber: '',
            plan: 'free',
            ageGroup: 'unspecified',
            parentalConsentStatus: 'not_required',
            createdAt: now,
            updatedAt: now,
          };
          const persisted = await persistUserProfileSafely(result.user.uid, newProfile);
          setUserProfile(persisted);
        }
        trackOMREvent('login', { method: 'google', source_page: 'auth_modal' });
      }
    } finally {
      authWriteInProgressRef.current = false;
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (isSupabaseActive()) {
      try {
        const session = await supabaseSignInWithEmail(cleanEmail, pass.trim());
        await applySupabaseSession(session);
        trackOMREvent('login', { method: 'email', source_page: 'auth_modal' });
        return;
      } catch (err) {
        // Purana Firebase-only account ho sakta hai — fallback try karo.
        // Dono fail hon to Firebase error hi upar jayega (AuthModal codes wahi samajhta hai).
        console.warn('Supabase sign-in failed, trying Firebase fallback:', err);
      }
    }
    const result = await signInWithEmailAndPassword(auth, cleanEmail, pass.trim());
    trackOMREvent('login', { method: 'email', source_page: 'auth_modal' });
    if (isSupabaseActive() && result.user) {
      const bridged = await tryBridgeFirebaseUser(result.user);
      if (bridged) return;
      // Listener subscribe na ho (Supabase session pehle tha) to user yahin set karo;
      // profile onAuthStateChanged / cache se aayega, yahan cached/default turant do.
      authBackendRef.current = 'firebase';
      fetchedUidRef.current = result.user.uid;
      setUser(result.user);
      const cached = readCachedUserProfile(result.user.uid);
      if (cached) setUserProfile(cached);
    }
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    name: string,
    dpdpConsent?: SignUpConsentMetadata
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    const finalName = name?.trim() || cleanEmail.split('@')[0];
    authWriteInProgressRef.current = true;
    try {
      if (isSupabaseActive()) {
        const ageGroupSb: AgeGroup = dpdpConsent?.ageGroup || 'unspecified';
        const consentSb: ParentalConsentStatus =
          dpdpConsent?.parentalConsentStatus ||
          (ageGroupSb === 'under_18' ? 'pending_verification' : 'not_required');
        try {
          const session = await supabaseSignUpWithEmail(cleanEmail, pass.trim(), finalName);
          if (!session) {
            // Email confirmation on hai: account ban gaya, mail confirm karna hoga.
            // Firebase par duplicate account NAHI banana — yahin roko.
            throw withAuthErrorCode(
              'Account created. Please confirm your email from the link we sent, then sign in.',
              'auth/email-confirmation-required'
            );
          }
          const nowSb = new Date().toISOString();
          saveDPDPPrivacyPreferences({
            ageGroup: ageGroupSb,
            parentalConsentStatus: consentSb,
            guardianName: (dpdpConsent?.guardianName || '').trim().slice(0, 120),
            guardianEmail: (dpdpConsent?.guardianEmail || '').trim().toLowerCase().slice(0, 160),
            updatedAt: nowSb,
          });
          await applySupabaseSession(session, {
            name: finalName,
            ageGroup: ageGroupSb,
            parentalConsentStatus: consentSb,
            guardianName: (dpdpConsent?.guardianName || '').trim().slice(0, 120),
            guardianEmail: (dpdpConsent?.guardianEmail || '').trim().toLowerCase().slice(0, 160),
            privacyConsentUpdatedAt: nowSb,
            createdAt: nowSb,
            updatedAt: nowSb,
          });
          return;
        } catch (err) {
          const msg = String((err as Error)?.message || '').toLowerCase();
          const code = String((err as { code?: string })?.code || '');
          if (code === 'auth/email-confirmation-required') throw err;
          if (msg.includes('already registered') || msg.includes('already exists')) {
            throw withAuthErrorCode('Account already exists. Please sign in.', 'auth/email-already-in-use');
          }
          if (msg.includes('password')) {
            throw withAuthErrorCode('Password should be at least 6 characters long.', 'auth/weak-password');
          }
          console.warn('Supabase sign-up failed, trying Firebase fallback:', err);
        }
      }
      const res = await createUserWithEmailAndPassword(auth, cleanEmail, pass.trim());
      if (res.user) {
        fetchedUidRef.current = res.user.uid;
        const now = new Date().toISOString();
        try {
          await updateProfile(res.user, { displayName: finalName });
          localStorage.setItem('omrwallah_user_name', finalName);
        } catch (e) {
          console.warn('Could not set displayName on user object:', e);
        }

        const ageGroup: AgeGroup = dpdpConsent?.ageGroup || 'unspecified';
        const parentalConsentStatus: ParentalConsentStatus =
          dpdpConsent?.parentalConsentStatus ||
          (ageGroup === 'under_18' ? 'pending_verification' : 'not_required');
        const guardianName = (dpdpConsent?.guardianName || '').trim().slice(0, 120);
        const guardianEmail = (dpdpConsent?.guardianEmail || '').trim().toLowerCase().slice(0, 160);

        saveDPDPPrivacyPreferences({
          ageGroup,
          parentalConsentStatus,
          guardianName,
          guardianEmail,
          updatedAt: now,
        });

        const newProfile: UserProfile = {
          userId: res.user.uid,
          name: finalName,
          email: res.user.email || cleanEmail,
          role: 'student',
          institute: '',
          targetExam: '',
          rollNumber: '',
          plan: 'free',
          ageGroup,
          parentalConsentStatus,
          guardianName,
          guardianEmail,
          privacyConsentUpdatedAt: now,
          createdAt: now,
          updatedAt: now,
        };
        const persisted = await persistUserProfileSafely(res.user.uid, newProfile);
        setUserProfile(persisted);
      }
    } finally {
      authWriteInProgressRef.current = false;
    }
  };

  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (isSupabaseActive()) {
      try {
        await supabaseResetPassword(cleanEmail);
        return;
      } catch (err) {
        console.warn('Supabase password reset failed, trying Firebase fallback:', err);
      }
    }
    await sendPasswordResetEmail(auth, cleanEmail);
  };

  const updatePassword = async (newPassword: string) => {
    const clean = newPassword.trim();
    if (clean.length < 6) throw new Error('Password should be at least 6 characters long.');
    if (getStoredSupabaseSession()?.accessToken && authBackendRef.current === 'supabase') {
      await supabaseUpdatePassword(clean);
    } else if (auth.currentUser) {
      await firebaseUpdatePassword(auth.currentUser, clean);
    } else if (getStoredSupabaseSession()?.accessToken) {
      await supabaseUpdatePassword(clean);
    } else {
      throw new Error('Session expire ho gaya hai. Reset link dobara mangayein.');
    }
    setPasswordRecovery(false);
  };

  const logOut = async () => {
    if (isSupabaseActive()) {
      // Dono session saaf karo (jo bhi active ho); ek fail ho to dusra phir bhi
      await supabaseSignOut().catch(() => undefined);
      await signOut(auth).catch(() => undefined);
    } else {
      await signOut(auth);
    }
    authBackendRef.current = null;
    fetchedUidRef.current = null;
    bridgeAttemptedRef.current.clear();
    bridgeInFlightRef.current.clear();
    bridgeWarningShownRef.current = false;
    setUser(null);
    setUserProfile(null);
    try {
      localStorage.removeItem('omrwallah_user_name');
    } catch (e) {
      console.warn('Could not clear local user cache:', e);
    }
  };

  const updateProfileData = async (data: Partial<UserProfile>) => {
    if (!user) return;
    if (authBackendRef.current === 'supabase') {
      // Supabase profiles me sirf display_name client-update hota hai (RLS);
      // baaki editable fields local profile cache me — plan/role kabhi nahi.
      const nowSb = new Date().toISOString();
      const merged: UserProfile = {
        ...(userProfile as UserProfile),
        ...(data.name !== undefined ? { name: String(data.name).trim().slice(0, 100) } : {}),
        ...(data.institute !== undefined
          ? { institute: String(data.institute).trim().slice(0, 150) }
          : {}),
        ...(data.targetExam !== undefined
          ? { targetExam: String(data.targetExam).trim().slice(0, 100) }
          : {}),
        ...(data.rollNumber !== undefined
          ? { rollNumber: String(data.rollNumber).trim().slice(0, 50) }
          : {}),
        userId: user.uid,
        plan: userProfile?.plan || 'free',
        role: userProfile?.role || 'student',
        updatedAt: nowSb,
      };
      writeCachedUserProfile(merged);
      setUserProfile(merged);
      try {
        localStorage.setItem('omrwallah_user_name', merged.name);
      } catch {
        // ignore
      }
      if (data.name && data.name.trim()) {
        try {
          await supabaseUpdateDisplayName(user.uid, data.name.trim());
        } catch (err) {
          console.warn('Supabase display_name update failed (local profile updated):', err);
        }
      }
      return;
    }
    if (data.name && data.name.trim()) {
      try {
        localStorage.setItem('omrwallah_user_name', data.name.trim());
        await updateProfile(user, { displayName: data.name.trim() });
      } catch (e) {
        console.warn('Could not update displayName:', e);
      }
    }

    // Security Hardening: Whitelist editable customer profile fields only.
    // Explicitly reject/strip client-side modifications to plan, role, userId, createdAt, or admin flags.
    const now = new Date().toISOString();
    const safeUpdates: Partial<UserProfile> = {
      updatedAt: now,
    };

    if (data.name !== undefined) safeUpdates.name = String(data.name).trim().slice(0, 100);
    if (data.institute !== undefined)
      safeUpdates.institute = String(data.institute).trim().slice(0, 150);
    if (data.targetExam !== undefined)
      safeUpdates.targetExam = String(data.targetExam).trim().slice(0, 100);
    if (data.rollNumber !== undefined)
      safeUpdates.rollNumber = String(data.rollNumber).trim().slice(0, 50);

    // Whitelisted DPDP privacy/age preference fields
    if (
      data.ageGroup === 'unspecified' ||
      data.ageGroup === 'under_18' ||
      data.ageGroup === '18_plus'
    ) {
      safeUpdates.ageGroup = data.ageGroup;
      safeUpdates.privacyConsentUpdatedAt = now;
    }
    if (
      data.parentalConsentStatus === 'not_required' ||
      data.parentalConsentStatus === 'pending_verification' ||
      data.parentalConsentStatus === 'guardian_declared'
    ) {
      safeUpdates.parentalConsentStatus = data.parentalConsentStatus;
      safeUpdates.privacyConsentUpdatedAt = now;
    }
    if (data.guardianName !== undefined) {
      safeUpdates.guardianName = String(data.guardianName).trim().slice(0, 120);
      safeUpdates.privacyConsentUpdatedAt = now;
    }
    if (data.guardianEmail !== undefined) {
      safeUpdates.guardianEmail = String(data.guardianEmail).trim().toLowerCase().slice(0, 160);
      safeUpdates.privacyConsentUpdatedAt = now;
    }

    const desired: UserProfile = {
      ...(userProfile || {}),
      ...safeUpdates,
      // Strictly maintain immutable identity & entitlement fields
      userId: user.uid,
      name:
        safeUpdates.name ||
        userProfile?.name ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Student',
      email: userProfile?.email || user.email || '',
      institute: safeUpdates.institute ?? userProfile?.institute ?? '',
      targetExam: safeUpdates.targetExam ?? userProfile?.targetExam ?? '',
      rollNumber: safeUpdates.rollNumber ?? userProfile?.rollNumber ?? '',
      plan: userProfile?.plan || 'free',
      role: userProfile?.role || 'student',
      createdAt: userProfile?.createdAt || now,
      updatedAt: now,
    };

    const persisted = await persistUserProfileSafely(user.uid, desired);
    setUserProfile(persisted);
  };

  const deleteAccountAndData = async (options?: {
    password?: string;
    reauthWithGoogle?: boolean;
  }): Promise<DeleteAccountResult> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      if (authBackendRef.current === 'supabase') {
        // Supabase account deletion server endpoint abhi wired nahi hai —
        // jhoothi success nahi; assisted erasure ka rasta do.
        return {
          ok: false,
          retryable: false,
          message:
            'Supabase account deletion is not available in-app yet. Please email omrwallah@gmail.com and we will erase your account and data within 15 days. You can sign out and clear local browser data anytime.',
        };
      }
      return {
        ok: false,
        message: 'No signed-in account found. You can still clear your local browser data.',
      };
    }

    const providerId = currentUser.providerData?.[0]?.providerId || 'password';

    try {
      // Optional upfront re-authentication when user supplies password or requests Google popup
      if (options?.password && currentUser.email && providerId === 'password') {
        const credential = EmailAuthProvider.credential(currentUser.email, options.password.trim());
        await reauthenticateWithCredential(currentUser, credential);
      } else if (options?.reauthWithGoogle && providerId === 'google.com') {
        await reauthenticateWithPopup(currentUser, googleProvider);
      }

      const didReauthNow = Boolean(options?.password || options?.reauthWithGoogle);

      // Verify recent authentication from Firebase ID token authTime (<= 5 minutes)
      const tokenResult = await currentUser.getIdTokenResult(true);
      const authTimeMs = tokenResult.authTime ? Date.parse(tokenResult.authTime) : 0;
      const isRecentAuth = Boolean(authTimeMs && Date.now() - authTimeMs <= 5 * 60 * 1000);

      if (!isRecentAuth && !didReauthNow) {
        return {
          ok: false,
          requiresReauth: true,
          providerId,
          message:
            providerId === 'google.com'
              ? 'For security, please re-verify your Google account to complete permanent deletion.'
              : 'For security, please enter your current password to confirm permanent account deletion.',
        };
      }

      // 1. Primary path: authenticated server-side account deletion (/api/account/delete)
      const idToken = tokenResult.token;
      const serverResult = await requestServerAccountDeletion(idToken);

      if (!serverResult.unavailable) {
        if (serverResult.ok) {
          clearAllStudentLocalData();
          try {
            await signOut(auth);
          } catch {
            // Auth user already deleted on server
          }
          fetchedUidRef.current = null;
          setUser(null);
          setUserProfile(null);

          return {
            ok: true,
            deletionMode: 'server',
            message:
              serverResult.message ||
              'Your account, profile, OMR sheets, attempts, results, bookmarks, private files, and local browser data have been permanently deleted.',
            deletedSheets: serverResult.deletedCounts?.omr_sheets ?? 0,
            deletedResults: serverResult.deletedCounts?.test_results ?? 0,
            deletedAttempts: serverResult.deletedCounts?.attempts ?? 0,
            deletedBookmarks: serverResult.deletedCounts?.bookmarks ?? 0,
            deletedStorageFiles: serverResult.deletedCounts?.storageFiles ?? 0,
          };
        }

        if (serverResult.requiresReauth) {
          return {
            ok: false,
            requiresReauth: true,
            providerId,
            message:
              serverResult.message ||
              'Recent authentication is required before deleting your account.',
          };
        }

        // Fail closed: never report success or sign out when required server cleanup failed
        return {
          ok: false,
          retryable: serverResult.retryable ?? true,
          failedSteps: serverResult.failedSteps || ['server_cleanup'],
          message:
            serverResult.message ||
            'Some cloud records could not be deleted yet. Your login was preserved so you can safely retry deletion.',
        };
      }

      // 2. Verified client fallback (used only when serverless endpoint is unavailable in local dev
      //    or before FIREBASE_SERVICE_ACCOUNT_JSON is configured). Strict fail-closed behavior:
      //    NEVER delete the Firebase Auth login unless EVERY required cloud cleanup step succeeds.
      const cleanup = await deleteAllUserCloudData(currentUser.uid);
      if (!cleanup.ok || cleanup.failedSteps.length > 0) {
        return {
          ok: false,
          retryable: true,
          failedSteps: cleanup.failedSteps,
          message: `Account deletion paused because cleanup could not complete for: ${cleanup.failedSteps.join(
            ', '
          )}. Your sign-in has been preserved so you can retry cleanly.`,
        };
      }

      // 3. Only after every cloud collection + private storage + profile deletion succeeded,
      //    delete the Firebase Authentication user record.
      await deleteUser(currentUser);

      // 4. Erase all student local browser data
      clearAllStudentLocalData();
      fetchedUidRef.current = null;
      setUser(null);
      setUserProfile(null);

      return {
        ok: true,
        deletionMode: 'client_verified',
        message:
          'Your account, profile, cloud-saved OMR sheets, attempts, results, bookmarks, private files, and local browser data have been permanently deleted.',
        deletedSheets: cleanup.deletedSheets,
        deletedResults: cleanup.deletedResults,
        deletedAttempts: cleanup.deletedAttempts,
        deletedBookmarks: cleanup.deletedBookmarks,
        deletedStorageFiles: cleanup.deletedStorageFiles,
      };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        return {
          ok: false,
          requiresReauth: true,
          providerId,
          message:
            providerId === 'google.com'
              ? 'Please re-authenticate with Google to confirm permanent account deletion.'
              : 'Please enter your current password to re-authenticate and delete your account.',
        };
      }
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        return {
          ok: false,
          requiresReauth: true,
          providerId,
          message: 'Incorrect password. Please enter your current password and try again.',
        };
      }
      if (code === 'auth/popup-closed-by-user') {
        return {
          ok: false,
          requiresReauth: true,
          providerId,
          message: 'Google verification popup was closed before completing deletion.',
        };
      }
      return {
        ok: false,
        retryable: true,
        message:
          (err as Error)?.message ||
          'Could not complete account deletion automatically. Your sign-in was preserved so you can retry, or email omrwallah@gmail.com for assisted erasure within 15 days.',
      };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        passwordRecovery,
        clearPasswordRecovery: () => setPasswordRecovery(false),
        updatePassword,
        authRedirectError,
        clearAuthRedirectError: () => setAuthRedirectError(null),
        logOut,
        updateProfileData,
        deleteAccountAndData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

/**
 * SSR-safe optional auth accessor for public detail pages & reusable widgets
 * (returns null outside AuthProvider so prerendering and guest mode degrade cleanly).
 */
export const useOptionalAuth = (): AuthContextType | null => {
  return useContext(AuthContext) ?? null;
};
