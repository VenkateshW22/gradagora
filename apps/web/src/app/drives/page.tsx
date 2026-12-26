'use client';

import type { DriveListItemDto } from '@gradagora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { NotificationBell } from '@/components/notification-bell';
import { useAuth } from '@/lib/auth-context';

export default function DrivesPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [drives, setDrives] = useState<DriveListItemDto[]>([]);
  const [loadingDrives, setLoadingDrives] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadDrives = useCallback(async () => {
    if (!user) return;
    setLoadingDrives(true);
    try {
      const res = await apiFetch<{ data: DriveListItemDto[] }>('/drives');
      setDrives(res.data);
    } finally {
      setLoadingDrives(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    void loadDrives();
  }, [loadDrives]);

  const handlePublish = async (driveId: string) => {
    await apiFetch(`/drives/${driveId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'OPEN' }),
    });
    await loadDrives();
  };

  if (isLoading || !user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6">
        <p className="text-sm text-slate-500">Loading placement drives…</p>
      </main>
    );
  }

  const isCrcOrAdmin = user.role === 'CRC' || user.role === 'SUPER_ADMIN';

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">CRC Placement Drives</h1>
          <p className="text-sm text-slate-600">
            Real-time eligibility matching and company-linked interview prep.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          {isCrcOrAdmin && (
            <Link
              href="/crc/drives/new"
              className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              + New Drive
            </Link>
          )}
          <Link
            href="/interviews"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Interview Hub
          </Link>
          <Link
            href="/profile"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {user.role}
          </Link>
        </div>
      </header>

      {loadingDrives ? (
        <p className="text-sm text-slate-500">Loading drives…</p>
      ) : drives.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No placement drives available yet.
        </div>
      ) : (
        <section className="grid gap-4">
          {drives.map((drive) => (
            <article
              key={drive.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                    {drive.company.name} · {drive.compensationText}
                  </p>
                  <Link
                    href={`/drives/${drive.id}`}
                    className="mt-0.5 block text-lg font-semibold text-slate-950 hover:underline"
                  >
                    {drive.roleTitle}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    Min CGPA {drive.minCgpa.toFixed(2)} · Max Backlogs {drive.maxActiveBacklogs} ·
                    Branches: {drive.allowedBranches.join(', ')} · Batches:{' '}
                    {drive.targetBatches.join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700">
                    {drive.status}
                  </span>
                  {drive.eligibility && (
                    <span
                      title={drive.eligibility.reasons.join('; ')}
                      className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                        drive.eligibility.isEligible
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {drive.eligibility.isEligible ? 'Eligible' : 'Not Eligible'}
                    </span>
                  )}
                  {drive.hasApplied && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      Applied
                    </span>
                  )}
                </div>
              </div>

              {drive.eligibility && !drive.eligibility.isEligible && (
                <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-red-700">
                  {drive.eligibility.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">
                  Deadline: {new Date(drive.applicationDeadline).toLocaleString()}
                  {typeof drive.applicationCount === 'number' &&
                    ` · ${drive.applicationCount} applicant(s)`}
                </span>
                <div className="flex items-center gap-2">
                  {isCrcOrAdmin && drive.status === 'DRAFT' && (
                    <button
                      type="button"
                      onClick={() => void handlePublish(drive.id)}
                      className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Publish (DRAFT → OPEN)
                    </button>
                  )}
                  <Link
                    href={`/drives/${drive.id}`}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    View Details →
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
