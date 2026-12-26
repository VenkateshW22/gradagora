import { UserRoleSchema } from '@gradagora/contracts';
import Link from 'next/link';
import { AppHeader } from '@/components/app-header';

const ROLES = UserRoleSchema.options;

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-3xl flex-col justify-center gap-6 px-6 py-20">
        <div className="inline-flex w-fit items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          v1.0.1 · University Interview &amp; Placement Platform
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
          Prepare together. Get placed faster.
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-300">
          University-exclusive interview preparation hub and automated Corporate Resource Centre
          (CRC) placement portal.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/drives"
            className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Placement Drives
          </Link>
          <Link
            href="/interviews"
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            Interview Hub
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            Sign In
          </Link>
        </div>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Configured Access Roles (@gradagora/contracts)
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {ROLES.map((role) => (
              <span
                key={role}
                className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {role}
              </span>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
