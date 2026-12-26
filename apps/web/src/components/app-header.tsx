'use client';

import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';
import { useAuth } from '@/lib/auth-context';

export function AppHeader() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center shrink-0" aria-label="GradAgora home">
          <img
            src="/brand/logo-wordmark-light.svg"
            alt="GradAgora"
            className="h-7 w-auto dark:hidden"
          />
          <img
            src="/brand/logo-wordmark-dark.svg"
            alt="GradAgora"
            className="hidden h-7 w-auto dark:block"
          />
        </Link>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Link
              href="/interviews"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Open Workspace →
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
