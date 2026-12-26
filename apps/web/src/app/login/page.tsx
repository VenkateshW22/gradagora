'use client';

import { UserRoleSchema, type UserRole } from '@gradagora/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, useAuth } from '@/lib/auth-context';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';
const IS_DEV = process.env.NODE_ENV === 'development';
const ROLES = UserRoleSchema.options;

export default function LoginPage() {
  const router = useRouter();
  const { loginWithDevRole } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);

  const handleDevLogin = async (role: UserRole) => {
    setError(null);
    setPendingRole(role);
    try {
      await loginWithDevRole(role);
      router.push('/profile');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.apiError.error} (${err.apiError.statusCode}): ${err.apiError.message}`);
      } else {
        setError('Unable to sign in. Verify the API server is running.');
      }
    } finally {
      setPendingRole(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 px-6 py-16">
      <div className="space-y-3">
        <img src="/logo-wordmark.svg" alt="GradAgora" className="h-10 w-auto" />
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
          GradAgora SSO
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">Sign in to GradAgora</h1>
        <p className="text-sm text-slate-600">
          Restricted to verified university email domains via OIDC Single Sign-On.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <a
        href={`${API_BASE_URL}/auth/sso/login`}
        className="inline-flex w-full items-center justify-center rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
      >
        Sign in with University SSO
      </a>

      {IS_DEV && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
            Development Role Switcher (NODE_ENV=development only)
          </h2>
          <p className="mt-1 text-xs text-amber-800">
            Sign in as a seeded local account without live OIDC credentials.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ROLES.map((role) => (
              <button
                key={role}
                type="button"
                disabled={pendingRole !== null}
                onClick={() => void handleDevLogin(role)}
                className="rounded-md border border-amber-300 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-800 transition hover:bg-amber-100 disabled:opacity-50"
              >
                {pendingRole === role ? 'Signing in…' : role}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
