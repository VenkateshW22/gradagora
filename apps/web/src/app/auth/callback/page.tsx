'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshSession } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void refreshSession().then((token) => {
      if (!active) return;
      if (token) {
        router.replace('/profile');
      } else {
        setError('SSO callback could not establish a session. Please try signing in again.');
      }
    });
    return () => {
      active = false;
    };
  }, [refreshSession, router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      {error ? (
        <>
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
          <Link href="/login" className="text-sm font-medium text-indigo-600 hover:underline">
            Back to Sign In
          </Link>
        </>
      ) : (
        <p className="text-sm text-slate-600">Completing University SSO sign-in…</p>
      )}
    </main>
  );
}
