'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  authErrorKind,
  isAuthConfigured,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  type AuthErrorKind,
} from '../../lib/auth/authClient';
import { STRINGS, type Strings } from '../../lib/i18n';
import { useLanguage } from '../providers/AppProviders';
import { PageShell } from '../layout/PageShell';

const ERROR_TEXT: Record<AuthErrorKind, keyof Strings> = {
  invalidCredentials: 'errInvalidCredentials',
  emailInUse: 'errEmailInUse',
  weakPassword: 'errWeakPassword',
  network: 'errNetwork',
  cancelled: 'errCancelled',
  popupBlocked: 'errPopupBlocked',
  accountExists: 'errAccountExists',
  unknown: 'errUnknown',
};

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { language } = useLanguage();
  const router = useRouter();
  const t = STRINGS[language];
  const register = mode === 'register';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKind | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (register) await signUpWithEmail(email.trim(), password, name.trim());
      else await signInWithEmail(email.trim(), password);
      // New accounts go straight to choosing their university and level.
      router.push(register ? '/profile' : '/');
    } catch (caught) {
      setError(authErrorKind(caught));
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    setBusy(true);
    setError(null);
    try {
      const { isNewUser } = await signInWithGoogle();
      // A first-time Google account chooses its university and level, like a new registration.
      router.push(isNewUser ? '/profile' : '/');
    } catch (caught) {
      setError(authErrorKind(caught));
      setBusy(false);
    }
  }

  return (
    <PageShell back={{ href: '/', label: t.backToHome }}>
      <main className="form-page">
        <h1>{register ? t.signUpTitle : t.signInTitle}</h1>

        {!isAuthConfigured() ? (
          <p role="status" className="notice">
            {t.authNotConfigured}
          </p>
        ) : (
          <>
            {error ? (
              <p role="alert" className="form-error">
                {t[ERROR_TEXT[error]] as string}
              </p>
            ) : null}
            <div className="google-sign-in">
              <button
                type="button"
                className="google-button"
                disabled={busy}
                onClick={() => void continueWithGoogle()}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
                  />
                </svg>
                {t.continueWithGoogle}
              </button>
              <small className="muted">{t.googleHint}</small>
            </div>
            <p className="auth-divider" aria-hidden="true">
              {t.orDivider}
            </p>
            <form onSubmit={(event) => void submit(event)} className="auth-form">
              {register ? (
                <div className="field">
                  <label htmlFor="name">{t.displayName}</label>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    maxLength={100}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
              ) : null}
              <div className="field">
                <label htmlFor="email">{t.email}</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="password">{t.password}</label>
                <input
                  id="password"
                  type="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                {register ? <small className="muted">{t.passwordHint}</small> : null}
              </div>

              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? t.working : register ? t.signUpTitle : t.signInTitle}
              </button>
            </form>
          </>
        )}

        <p className="form-switch">
          <Link href={register ? '/login' : '/register'}>
            {register ? t.signInLink : t.signUpLink}
          </Link>
        </p>
      </main>
    </PageShell>
  );
}
