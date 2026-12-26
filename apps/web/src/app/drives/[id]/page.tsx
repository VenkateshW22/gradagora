'use client';

import type { DriveApplicationResponseDto, DriveDetailDto } from '@gradagora/contracts';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError, useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import { getAvatarTint, getInitials } from '@/lib/initials';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  OPEN: 'emerald',
  DRAFT: 'amber',
  CLOSED: 'slate',
  RESULTS_PUBLISHED: 'indigo',
};

export default function DriveDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [drive, setDrive] = useState<DriveDetailDto | null>(null);
  const [tab, setTab] = useState<'overview' | 'prep'>('overview');
  const [error, setError] = useState<string | null>(null);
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
    setApplying(true);
    try {
      const res = await apiFetch<{ data: DriveApplicationResponseDto }>(
        `/drives/${drive.id}/apply`,
        { method: 'POST' },
      );
      setDrive((prev) => (prev ? { ...prev, hasApplied: true } : prev));
      toast.success(
        res.data.alreadyApplied
          ? 'You have already applied to this drive.'
          : 'Application submitted successfully!',
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.apiError.message : 'Application failed');
    } finally {
      setApplying(false);
    }
  };

  if (isLoading || !user) {
    return (
      <AppShell breadcrumb="Placement Drives" title="Drive Details">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!drive) {
    return (
      <AppShell breadcrumb="Placement Drives" title="Drive Details">
        <div className="space-y-4">
          <Link
            href="/drives"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Placement Drives
          </Link>
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {error ?? 'Loading drive details…'}
            </CardContent>
          </Card>
        </div>
      </AppShell>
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
    <AppShell breadcrumb="Placement Drives" title={drive.roleTitle}>
      <div className="mb-5">
        <Link
          href="/drives"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Placement Drives
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Content */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    'flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border text-sm font-bold',
                    getAvatarTint(drive.company.name),
                  )}
                >
                  {getInitials(drive.company.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {drive.company.name}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                      {drive.compensationText}
                    </span>
                  </div>
                  <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white">
                    {drive.roleTitle}
                  </h1>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <Badge variant={STATUS_VARIANT[drive.status] ?? 'slate'} className="font-mono">
                      {drive.status}
                    </Badge>
                    {drive.eligibility && (
                      <Badge variant={drive.eligibility.isEligible ? 'emerald' : 'rose'}>
                        {drive.eligibility.isEligible ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {drive.eligibility.isEligible ? 'Eligible' : 'Not Eligible'}
                      </Badge>
                    )}
                    {drive.hasApplied && <Badge variant="indigo">Applied</Badge>}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Underline Tabs */}
          <div className="flex gap-1 border-b border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={cn(
                'inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition',
                tab === 'overview'
                  ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              <FileText className="h-4 w-4" />
              Job Description
            </button>
            <button
              type="button"
              onClick={() => setTab('prep')}
              className={cn(
                'inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition',
                tab === 'prep'
                  ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
              )}
            >
              <BookOpen className="h-4 w-4" />
              Prepare for {drive.company.name} ({drive.linkedPrep.totalPosts})
            </button>
          </div>

          {tab === 'overview' ? (
            <Card>
              <CardHeader>
                <CardTitle>Role Overview</CardTitle>
              </CardHeader>
              <CardContent>
                <MarkdownRenderer content={drive.descriptionMd} />
              </CardContent>
            </Card>
          ) : (
            <section className="space-y-4">
              {drive.linkedPrep.topTags.length > 0 && (
                <Card>
                  <CardContent className="p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Top Asked Topics
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {drive.linkedPrep.topTags.map((t) => (
                        <Badge key={t.id} variant="indigo">
                          {t.name}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {drive.linkedPrep.experiences.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title={`No ${drive.company.name} experiences yet`}
                  description="Check back soon or share your own interview experience in the Interview Hub."
                  action={
                    <Link href="/interviews/new">
                      <Button variant="outline" size="sm">
                        Share Experience
                      </Button>
                    </Link>
                  }
                />
              ) : (
                drive.linkedPrep.experiences.map((exp) => (
                  <Link key={exp.id} href={`/interviews/${exp.id}`} className="block group">
                    <Card className="transition hover:border-indigo-300 dark:hover:border-indigo-500/50">
                      <CardContent className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-950 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-300">
                            {exp.roleTitle}
                          </h3>
                          <Badge variant="slate" className="font-mono">
                            {exp.verdict}
                          </Badge>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {exp.summary}
                        </p>
                        <p className="mt-2.5 text-[11px] text-slate-400 dark:text-slate-500">
                          By {exp.author.displayName} · Batch {exp.batchYear} · Difficulty{' '}
                          {exp.difficulty}/5
                        </p>
                      </CardContent>
                    </Card>
                  </Link>
                ))
              )}
            </section>
          )}
        </div>

        {/* Sticky Sidebar */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Application &amp; Eligibility</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    Deadline:{' '}
                    <strong className="font-medium text-slate-900 dark:text-slate-100">
                      {new Date(drive.applicationDeadline).toLocaleString()}
                    </strong>
                  </span>
                </div>

                {drive.eligibility && !drive.eligibility.isEligible && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      Unmet criteria
                    </p>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                      {drive.eligibility.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <dl className="space-y-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Min CGPA</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {drive.minCgpa.toFixed(2)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Max Backlogs</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {drive.maxActiveBacklogs}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Branches</dt>
                    <dd className="text-right font-mono font-medium text-slate-900 dark:text-slate-100">
                      {drive.allowedBranches.join(', ')}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Batches</dt>
                    <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                      {drive.targetBatches.join(', ')}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  {user.role === 'STUDENT' && (
                    <Button
                      loading={applying}
                      disabled={!canApply}
                      className="w-full justify-center"
                      onClick={() => void handleApply()}
                    >
                      {drive.hasApplied
                        ? 'Applied'
                        : pastDeadline
                          ? 'Deadline Passed'
                          : 'Apply Now'}
                    </Button>
                  )}
                  {drive.jdDownloadUrl && (
                    <a
                      href={drive.jdDownloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <Button variant="outline" className="w-full justify-center">
                        <Download className="h-4 w-4" />
                        Download JD PDF
                      </Button>
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
