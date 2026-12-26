'use client';

import type { DriveApplicationResponseDto, DriveDetailDto } from '@gradagora/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { ApiClientError, useAuth } from '@/lib/auth-context';

export default function DriveDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [drive, setDrive] = useState<DriveDetailDto | null>(null);
  const [tab, setTab] = useState<'overview' | 'prep'>('overview');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadDrive = useCallback(async () => {
    if (!user || !params.id) return;
    try {
      const res = await apiFetch<{ data: DriveDetailDto }>(`/drives/${params.id}`);
      setDrive(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to load drive');
    }
  }, [user, params.id, apiFetch]);

  useEffect(() => {
    void loadDrive();
  }, [loadDrive]);

  const handleApply = async () => {
    if (!drive) return;
    setError(null);
    setMessage(null);
    setApplying(true);
    try {
      const res = await apiFetch<{ data: DriveApplicationResponseDto }>(
        `/drives/${drive.id}/apply`,
        { method: 'POST' },
      );
      setDrive((prev) => (prev ? { ...prev, hasApplied: true } : prev));
      setMessage(
        res.data.alreadyApplied
          ? 'You have already applied to this drive.'
          : 'Application submitted successfully!',
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Application failed');
    } finally {
      setApplying(false);
    }
  };

  if (isLoading || !user) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-4xl items-center justify-center px-6 py-24">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading…</p>
        </main>
      </div>
    );
  }

  if (!drive) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-4xl flex-col items-center justify-center gap-4 px-6 py-24">
          <p className="text-sm text-slate-600 dark:text-slate-400">{error ?? 'Loading drive…'}</p>
          <Link
            href="/drives"
            className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          >
            ← Back to Drives
          </Link>
        </main>
      </div>
    );
  }

  const pastDeadline = new Date(drive.applicationDeadline).getTime() <= Date.now();
  const canApply =
    user.role === 'STUDENT' &&
    drive.status === 'OPEN' &&
    !pastDeadline &&
    !drive.hasApplied &&
    Boolean(drive.eligibility?.isEligible);

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-10">
        <Link
          href="/drives"
          className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
        >
          ← Back to Drives
        </Link>

        <header className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                {drive.company.name} · {drive.compensationText}
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
                {drive.roleTitle}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Deadline: {new Date(drive.applicationDeadline).toLocaleString()}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {drive.status}
              </span>
              {drive.eligibility && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    drive.eligibility.isEligible
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-red-50 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                  }`}
                >
                  {drive.eligibility.isEligible ? 'Eligible' : 'Not Eligible'}
                </span>
              )}
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </p>
          )}
          {message && (
            <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
              {message}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {user.role === 'STUDENT' && (
              <button
                type="button"
                disabled={!canApply || applying}
                onClick={() => void handleApply()}
                className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {drive.hasApplied ? 'Applied' : applying ? 'Submitting…' : 'Apply Now'}
              </button>
            )}
            {drive.jdDownloadUrl && (
              <a
                href={drive.jdDownloadUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Download JD PDF
              </a>
            )}
          </div>
        </header>

        <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'overview'
                ? 'border-slate-950 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            Overview &amp; Eligibility
          </button>
          <button
            type="button"
            onClick={() => setTab('prep')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'prep'
                ? 'border-slate-950 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            Prepare for {drive.company.name} ({drive.linkedPrep.totalPosts})
          </button>
        </div>

        {tab === 'overview' ? (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-4 dark:bg-slate-950">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Min CGPA</span>
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {drive.minCgpa.toFixed(2)}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Max Backlogs</span>
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {drive.maxActiveBacklogs}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Allowed Branches</span>
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {drive.allowedBranches.join(', ')}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Target Batches</span>
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {drive.targetBatches.join(', ')}
                </p>
              </div>
            </div>

            {drive.eligibility && !drive.eligibility.isEligible && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
                <p className="font-semibold">Why you are not eligible:</p>
                <ul className="mt-1 list-disc pl-5">
                  {drive.eligibility.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
                Job Description
              </h2>
              <MarkdownRenderer content={drive.descriptionMd} />
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            {drive.linkedPrep.topTags.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Top Asked Topics
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {drive.linkedPrep.topTags.map((t) => (
                    <span
                      key={t.id}
                      className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {drive.linkedPrep.experiences.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                No interview experiences published for {drive.company.name} yet.
              </div>
            ) : (
              drive.linkedPrep.experiences.map((exp) => (
                <Link
                  key={exp.id}
                  href={`/interviews/${exp.id}`}
                  className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-950 dark:text-white">
                      {exp.roleTitle}
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {exp.verdict}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                    {exp.summary}
                  </p>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    By {exp.author.displayName} · Batch {exp.batchYear} · Difficulty{' '}
                    {exp.difficulty}/5
                  </p>
                </Link>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}
