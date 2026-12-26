'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AppHeader } from '@/components/app-header';
import { useAuth } from '@/lib/auth-context';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-2xl items-center justify-center px-6 py-24">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading profile…</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-950 dark:text-white">{user.fullName}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{user.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-indigo-50 px-3 py-1 font-mono text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
              {user.role}
            </span>
            <button
              type="button"
              onClick={() => void logout().then(() => router.push('/login'))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Sign out
            </button>
          </div>
        </header>

        {user.studentProfile && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Academic Profile (Read-Only)
              </h2>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                Managed via Admin/CRC import
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Roll Number</dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {user.studentProfile.rollNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Branch</dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {user.studentProfile.branch}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Batch Year</dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {user.studentProfile.batchYear}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Current CGPA</dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {user.studentProfile.currentCgpa.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Active Backlogs</dt>
                <dd className="mt-0.5 font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                  {user.studentProfile.activeBacklogs}
                </dd>
              </div>
            </dl>
          </section>
        )}

        <nav className="flex flex-wrap gap-3 text-sm">
          <Link
            href="/drives"
            className="rounded-lg bg-slate-950 px-4 py-2 font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Placement Drives →
          </Link>
          <Link
            href="/interviews"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Interview Hub →
          </Link>
          {(user.role === 'FACULTY' || user.role === 'SUPER_ADMIN') && (
            <Link
              href="/moderation"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Moderation Queue →
            </Link>
          )}
          {user.role === 'SUPER_ADMIN' && (
            <Link
              href="/admin/audit-logs"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Audit Logs →
            </Link>
          )}
        </nav>
      </main>
    </div>
  );
}
