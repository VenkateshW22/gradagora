import { UserRoleSchema } from '@gradagora/contracts';
import Link from 'next/link';

const ROLES = UserRoleSchema.options;

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <img
        src="/logo-wordmark.svg"
        alt="GradAgora"
        className="h-12 w-auto self-start"
      />
      <div className="inline-flex w-fit items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
        v1.0.0 · University Interview &amp; Placement Platform
      </div>
      <h1 className="text-4xl font-bold tracking-tight text-slate-950">GradAgora</h1>
      <p className="text-lg text-slate-600">
        University-exclusive interview preparation hub and automated Corporate Resource Centre (CRC)
        placement portal.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/drives"
          className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Placement Drives
        </Link>
        <Link
          href="/interviews"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          Interview Hub
        </Link>
        <Link
          href="/login"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          Sign In
        </Link>
        <Link
          href="/profile"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          My Profile
        </Link>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Configured Access Roles (@gradagora/contracts)
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {ROLES.map((role) => (
            <span
              key={role}
              className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700"
            >
              {role}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
