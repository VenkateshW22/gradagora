'use client';

import type { ArchiveBatchResponse } from '@gradagora/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { ApiClientError, useAuth } from '@/lib/auth-context';

export default function AdminPage() {
  const { user, apiFetch, isLoading } = useAuth();
  const [batchYear, setBatchYear] = useState('2027');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleArchiveCheck = async () => {
    setStatusMessage(null);
    setErrorBanner(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<ArchiveBatchResponse>('/admin/batches/archive', {
        method: 'POST',
        body: JSON.stringify({ batchYear: Number(batchYear) }),
      });
      setStatusMessage(
        `Archived batch ${res.batchYear}: ${res.transitionedCount} student(s) transitioned to ${res.toRole}.`,
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorBanner(
          `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message} (correlationId: ${err.apiError.correlationId})`,
        );
      } else {
        setErrorBanner('Request failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
        <header className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-950 dark:text-white">
              Admin Lifecycle Console
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Protected by Zero-Trust RBAC (`CRC` / `SUPER_ADMIN`).
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {isLoading ? '…' : (user?.role ?? 'UNAUTHENTICATED')}
          </span>
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Batch Archival (`POST /api/v1/admin/batches/archive`)
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Requires `SUPER_ADMIN`. Attempting this action as `STUDENT` returns RFC 7807 403.
          </p>

          <div className="mt-4 flex items-center gap-3">
            <input
              type="number"
              value={batchYear}
              onChange={(e) => setBatchYear(e.target.value)}
              className="w-28 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              aria-label="Batch year"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleArchiveCheck()}
              className="rounded-md bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              {submitting ? 'Submitting…' : 'Archive Batch'}
            </button>
          </div>

          {statusMessage && (
            <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
              {statusMessage}
            </p>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 font-mono text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
            >
              {errorBanner}
            </div>
          )}
        </section>

        <div className="flex flex-wrap gap-4 text-sm">
          <Link
            href="/admin/audit-logs"
            className="text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Audit Logs →
          </Link>
          <Link
            href="/moderation"
            className="text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Moderation Queue →
          </Link>
        </div>
      </main>
    </div>
  );
}
