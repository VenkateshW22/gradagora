'use client';

import type { DriveListItemDto } from '@gradagora/contracts';
import { Briefcase, Calendar, CheckCircle2, Plus, Send, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FeedCardSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import { getAvatarTint, getInitials } from '@/lib/initials';

export default function DrivesPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [drives, setDrives] = useState<DriveListItemDto[]>([]);
  const [loadingDrives, setLoadingDrives] = useState(true);
  const [publishingId, setPublishingId] = useState<string | null>(null);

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
    setPublishingId(driveId);
    try {
      await apiFetch(`/drives/${driveId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'OPEN' }),
      });
      toast.success('Drive published! Eligible students will be notified.');
      await loadDrives();
    } catch {
      toast.error('Failed to publish drive');
    } finally {
      setPublishingId(null);
    }
  };

  if (isLoading || !user) {
    return (
      <AppShell title="Placement Drives" breadcrumb="Workspace">
        <div className="space-y-3">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      </AppShell>
    );
  }

  const isCrcOrAdmin = user.role === 'CRC' || user.role === 'SUPER_ADMIN';

  return (
    <AppShell title="Placement Drives" breadcrumb="Workspace">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              CRC Placement Drives
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Real-time eligibility matching and company-linked interview preparation.
            </p>
          </div>
          {isCrcOrAdmin && (
            <Link
              href="/crc/drives/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Create Drive
            </Link>
          )}
        </div>

        {loadingDrives ? (
          <div className="space-y-3">
            <FeedCardSkeleton />
            <FeedCardSkeleton />
          </div>
        ) : drives.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No placement drives yet"
            description="Active CRC drives will appear here once published."
            action={
              isCrcOrAdmin ? (
                <Link
                  href="/crc/drives/new"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Drive
                </Link>
              ) : undefined
            }
          />
        ) : (
          <section className="space-y-3">
            {drives.map((drive) => (
              <article
                key={drive.id}
                className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="flex flex-wrap items-start gap-3.5">
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-bold',
                      getAvatarTint(drive.company.name),
                    )}
                  >
                    {getInitials(drive.company.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                            {drive.company.name}
                          </span>{' '}
                          · {drive.compensationText}
                        </p>
                        <Link
                          href={`/drives/${drive.id}`}
                          className="mt-0.5 block text-base font-semibold text-slate-950 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                        >
                          {drive.roleTitle}
                        </Link>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={drive.status === 'OPEN' ? 'indigo' : 'slate'} className="font-mono">
                          {drive.status}
                        </Badge>
                        {drive.eligibility && (
                          <Badge
                            variant={drive.eligibility.isEligible ? 'emerald' : 'rose'}
                            title={drive.eligibility.reasons.join('; ')}
                          >
                            {drive.eligibility.isEligible ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Eligible
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3 w-3" />
                                Not Eligible
                              </>
                            )}
                          </Badge>
                        )}
                        {drive.hasApplied && <Badge variant="indigo">Applied</Badge>}
                      </div>
                    </div>

                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Min CGPA <span className="font-mono font-medium">{drive.minCgpa.toFixed(2)}</span>{' '}
                      · Max Backlogs <span className="font-mono font-medium">{drive.maxActiveBacklogs}</span>{' '}
                      · Branches: {drive.allowedBranches.join(', ')} · Batches:{' '}
                      {drive.targetBatches.join(', ')}
                    </p>

                    {drive.eligibility && !drive.eligibility.isEligible && (
                      <ul className="mt-2.5 list-disc space-y-0.5 rounded-lg border border-rose-200/70 bg-rose-50/70 py-2 pl-7 pr-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                        {drive.eligibility.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Calendar className="h-3.5 w-3.5" />
                        Deadline: {new Date(drive.applicationDeadline).toLocaleString()}
                        {typeof drive.applicationCount === 'number' &&
                          ` · ${drive.applicationCount} applicant(s)`}
                      </span>
                      <div className="flex items-center gap-2">
                        {isCrcOrAdmin && drive.status === 'DRAFT' && (
                          <Button
                            variant="primary"
                            size="sm"
                            loading={publishingId === drive.id}
                            onClick={() => void handlePublish(drive.id)}
                          >
                            <Send className="h-3.5 w-3.5" />
                            Publish (OPEN)
                          </Button>
                        )}
                        <Link
                          href={`/drives/${drive.id}`}
                          className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          View Details →
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </AppShell>
  );
}
