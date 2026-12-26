'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';
import { useAuth } from '@/lib/auth-context';

export function AppHeader() {
  const pathname = usePathname();
  const { user } = useAuth();

  const navLink = (href: string, label: string) => {
    const active = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
    return (
      <Link
        href={href}
        className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition ${
          active
            ? 'bg-slate-900 text-white dark:bg-indigo-500/20 dark:text-indigo-200'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center shrink-0" aria-label="GradAgora home">
            <img
              src="/brand/logo-wordmark-light.svg"
              alt="GradAgora"
              className="h-8 w-auto dark:hidden"
            />
            <img
              src="/brand/logo-wordmark-dark.svg"
              alt="GradAgora"
              className="hidden h-8 w-auto dark:block"
            />
          </Link>

          <nav className="flex flex-wrap items-center gap-1" aria-label="Primary">
            {navLink('/interviews', 'Interviews')}
            {navLink('/drives', 'Drives')}
            {user && (user.role === 'FACULTY' || user.role === 'SUPER_ADMIN') &&
              navLink('/moderation', 'Moderation')}
            {user && user.role === 'SUPER_ADMIN' && navLink('/admin', 'Admin')}
            {user && navLink('/profile', 'Profile')}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user && <NotificationBell />}
          <ThemeToggle />
          {user ? (
            <Link
              href="/profile"
              className="hidden rounded-full bg-indigo-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-700 sm:inline-block dark:bg-indigo-500/20 dark:text-indigo-200"
            >
              {user.role}
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
