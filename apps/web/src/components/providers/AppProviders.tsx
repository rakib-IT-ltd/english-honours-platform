'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { SupportedLanguage } from '@ehp/shared-types';
import { getApiBaseUrl } from '../../lib/api';
import {
  getIdToken,
  isAuthConfigured,
  signOutUser,
  subscribeToAuth,
  type SignedInUser,
} from '../../lib/auth/authClient';
import { getMe, updateMe, type Me } from '../../lib/meApi';

// ---------- Language ----------
interface LanguageContextValue {
  language: SupportedLanguage;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used inside AppProviders');
  return value;
}

// ---------- Academic content language ----------
// Separate from the interface language above. It decides which language study material opens in.
// Signed in: saved on the account. Signed out: kept in this browser, and saved to the account at the
// next sign-in. Choices made on a single part of the material are remembered on this device only.
interface ContentLanguageValue {
  contentLanguage: SupportedLanguage;
  setContentLanguage: (next: SupportedLanguage) => void;
  /** The language one unit of study material is showing (its own choice, else the default). */
  unitLanguage: (unitKey: string) => SupportedLanguage;
  setUnitLanguage: (unitKey: string, next: SupportedLanguage) => void;
}

const CONTENT_LANGUAGE_KEY = 'ehp.contentLanguage';
const CONTENT_LANGUAGE_PENDING_KEY = 'ehp.contentLanguage.unsaved';
const UNIT_LANGUAGE_KEY = 'ehp.unitLanguage.v1';

const ContentLanguageContext = createContext<ContentLanguageValue>({
  contentLanguage: 'en',
  setContentLanguage: () => undefined,
  unitLanguage: () => 'en',
  setUnitLanguage: () => undefined,
});

export function useContentLanguage(): ContentLanguageValue {
  return useContext(ContentLanguageContext);
}

const storageListeners = new Set<() => void>();

function subscribeToStorage(listener: () => void): () => void {
  storageListeners.add(listener);
  window.addEventListener('storage', listener); // another tab changed a choice
  return () => {
    storageListeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // storage can be blocked (private mode); the choice then lasts until the page is closed
  }
  storageListeners.forEach((listener) => listener());
}

function parseUnitOverrides(raw: string | null): Record<string, SupportedLanguage> {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, SupportedLanguage] => entry[1] === 'en' || entry[1] === 'bn',
      ),
    );
  } catch {
    return {};
  }
}

// ---------- Authentication ----------
export type AuthStatus = 'disabled' | 'loading' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: AuthStatus;
  user: SignedInUser | null;
  /** The platform account (academic identity), when the API is connected. */
  me: Me | null;
  signOut: () => Promise<void>;
  /** Re-reads the platform account, e.g. after saving the profile. */
  setMe: (me: Me) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AppProviders');
  return value;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const configured = isAuthConfigured();

  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [status, setStatus] = useState<AuthStatus>(configured ? 'loading' : 'disabled');
  const [user, setUser] = useState<SignedInUser | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  // Browser-kept choices. The server-rendered page and the first paint use the defaults, then the
  // saved choices apply, so the static page and the browser agree.
  const storedContentLanguage = useSyncExternalStore(
    subscribeToStorage,
    () => readStorage(CONTENT_LANGUAGE_KEY),
    () => null,
  );
  const contentLanguage: SupportedLanguage = storedContentLanguage === 'bn' ? 'bn' : 'en';
  const storedOverrides = useSyncExternalStore(
    subscribeToStorage,
    () => readStorage(UNIT_LANGUAGE_KEY),
    () => null,
  );
  const unitOverrides = useMemo(() => parseUnitOverrides(storedOverrides), [storedOverrides]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!configured) return;
    return subscribeToAuth((next) => {
      setUser(next);
      setStatus(next ? 'signedIn' : 'signedOut');
      if (!next) setMe(null);
    });
  }, [configured]);

  // Load the platform account once someone is signed in (needs the API).
  const signedInEmail = user?.email ?? null;
  useEffect(() => {
    if (status !== 'signedIn' || !getApiBaseUrl()) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const account = await getMe(token);
        if (cancelled) return;
        setMe(account);
        setLanguage(account.preferredLanguage);
        // A choice made while signed out is saved to the account now; otherwise the account wins.
        const unsaved = readStorage(CONTENT_LANGUAGE_PENDING_KEY) === '1';
        const local = readStorage(CONTENT_LANGUAGE_KEY);
        if (unsaved && (local === 'en' || local === 'bn') && local !== account.contentLanguage) {
          try {
            const saved = await updateMe(token, { contentLanguage: local });
            if (!cancelled) setMe(saved);
          } catch {
            // it stays in this browser and is tried again at the next sign-in
            return;
          }
        } else {
          writeStorage(CONTENT_LANGUAGE_KEY, account.contentLanguage);
        }
        writeStorage(CONTENT_LANGUAGE_PENDING_KEY, null);
      } catch {
        if (!cancelled) setMe(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status, signedInEmail]);

  const toggleLanguage = useCallback(() => {
    const next: SupportedLanguage = language === 'en' ? 'bn' : 'en';
    setLanguage(next);
    // Remember the choice on the account (best effort).
    if (status === 'signedIn' && getApiBaseUrl()) {
      void (async () => {
        try {
          const token = await getIdToken();
          if (token) setMe(await updateMe(token, { preferredLanguage: next }));
        } catch {
          // the interface language already changed locally; saving can fail silently
        }
      })();
    }
  }, [language, status]);

  const setContentLanguage = useCallback(
    (next: SupportedLanguage) => {
      writeStorage(CONTENT_LANGUAGE_KEY, next);
      if (status === 'signedIn' && getApiBaseUrl()) {
        writeStorage(CONTENT_LANGUAGE_PENDING_KEY, null);
        void (async () => {
          try {
            const token = await getIdToken();
            if (token) setMe(await updateMe(token, { contentLanguage: next }));
          } catch {
            // the choice already applies here; if saving failed it is kept for the next sign-in
            writeStorage(CONTENT_LANGUAGE_PENDING_KEY, '1');
          }
        })();
      } else {
        writeStorage(CONTENT_LANGUAGE_PENDING_KEY, '1');
      }
    },
    [status],
  );

  const unitLanguage = useCallback(
    (unitKey: string): SupportedLanguage => unitOverrides[unitKey] ?? contentLanguage,
    [unitOverrides, contentLanguage],
  );

  const setUnitLanguage = useCallback(
    (unitKey: string, next: SupportedLanguage) => {
      const updated = { ...parseUnitOverrides(readStorage(UNIT_LANGUAGE_KEY)) };
      // Going back to the default language removes the override, so the unit follows the default.
      if (next === contentLanguage) delete updated[unitKey];
      else updated[unitKey] = next;
      writeStorage(UNIT_LANGUAGE_KEY, JSON.stringify(updated));
    },
    [contentLanguage],
  );

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const languageValue = useMemo(() => ({ language, toggleLanguage }), [language, toggleLanguage]);
  const contentValue = useMemo(
    () => ({ contentLanguage, setContentLanguage, unitLanguage, setUnitLanguage }),
    [contentLanguage, setContentLanguage, unitLanguage, setUnitLanguage],
  );
  const authValue = useMemo(
    () => ({ status, user, me, signOut, setMe }),
    [status, user, me, signOut],
  );

  return (
    <LanguageContext.Provider value={languageValue}>
      <ContentLanguageContext.Provider value={contentValue}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      </ContentLanguageContext.Provider>
    </LanguageContext.Provider>
  );
}
