'use client';

import type { ModerationQueueResponseDto } from '@gradagora/contracts';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TableRowSkeleton } from '@/components/ui/skeleton';
import { ApiClientError, useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';

export default function ModerationPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [tab, setTab] = useState<'flags' | 'pending'>('flags');
  const [queue, setQueue] = useState<ModerationQueueResponseDto | null>(null);
  const [fetching, setFetching] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadQueue = useCallback(async () => {
    if (!user || (user.role !== 'FACULTY' && user.role !== 'SUPER_ADMIN')) return;
    setFetching(true);
    try {
      const res = await apiFetch<ModerationQueueResponseDto>('/moderation/queue');
      setQueue(res);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to load queue');
    } finally {
      setFetching(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleResolveFlag = async (
    flagId: string,
    status: 'RESOLVED_APPROVED' | 'RESOLVED_HIDDEN',
  ) => {
    const resolutionNote = (notes[flagId] ?? '').trim();
    if (!resolutionNote) {
      toast.error('Please enter a mandatory resolution note before resolving.');
      return;
    }

    setBusyId(flagId);
    try {
      await apiFetch(`/moderation/flags/${flagId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNote }),
      });
      toast.success(`Flag resolved as ${status}. Audit log recorded.`);
      await loadQueue();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
          : 'Failed to resolve flag',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handlePendingPost = async (postId: string, status: 'PUBLISHED' | 'ARCHIVED') => {
    setBusyId(postId);
    try {
      await apiFetch(`/posts/${postId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(`Post updated to ${status}.`);
      await loadQueue();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.apiError.message : 'Failed to update post');
    } finally {
      setBusyId(null);
    }
  };

  if (!isLoading && user && user.role !== 'FACULTY' && user.role !== 'SUPER_ADMIN') {
    return (
      <AppShell breadcrumb="Governance" title="Moderation Queue">
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5 text-rose-500" />}
          title="403 Forbidden"
          description="Moderation Queue is restricted to FACULTY and SUPER_ADMIN roles."
          action={
            <Link href="/interviews">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Interview Hub
              </Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  const flags = queue?.flags.data ?? [];
  const pendingPosts = queue?.pendingPosts ?? [];

  return (
    <AppShell breadcrumb="Governance" title="Moderation Queue">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Moderation Queue
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Review flagged content and pending posts. Every decision writes an immutable audit log.
            </p>
          </div>
          {user?.role === 'SUPER_ADMIN' && (
            <Link href="/admin/audit-logs">
              <Button variant="outline" size="sm">
                <ScrollText className="h-3.5 w-3.5" />
                Audit Logs
              </Button>
            </Link>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="flex gap-1 border-b border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('flags')}
            className={cn(
              'inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition',
              tab === 'flags'
                ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            Open Flags
            <Badge variant={flags.length > 0 ? 'rose' : 'slate'} className="px-1.5 py-0 font-mono">
              {queue?.flags.meta.total ?? 0}
            </Badge>
          </button>
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={cn(
              'inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition',
              tab === 'pending'
                ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            Pending Review Posts
            <Badge
              variant={pendingPosts.length > 0 ? 'amber' : 'slate'}
              className="px-1.5 py-0 font-mono"
            >
              {pendingPosts.length}
            </Badge>
          </button>
        </div>

        {tab === 'flags' ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Flag</th>
                    <th className="px-4 py-3">Snippet</th>
                    <th className="px-4 py-3">Reporter</th>
                    <th className="px-4 py-3 min-w-[260px]">Resolution &amp; Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {fetching ? (
                    <>
                      <TableRowSkeleton cols={4} />
                      <TableRowSkeleton cols={4} />
                    </>
                  ) : flags.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6">
                        <EmptyState
                          icon={<ShieldCheck className="h-5 w-5 text-emerald-500" />}
                          title="Queue is clear"
                          description="No open flags are currently awaiting moderator review."
                          className="border-0 bg-transparent py-10 dark:bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    flags.map((flag) => (
                      <tr
                        key={flag.id}
                        className="align-top transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col gap-1.5">
                            <Badge variant="rose" className="w-fit font-mono">
                              {flag.reason}
                            </Badge>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {flag.entityType}
                            </span>
                            {flag.targetPostId && (
                              <Link
                                href={`/interviews/${flag.targetPostId}`}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                Open Post
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </td>
                        <td className="max-w-sm px-4 py-3.5">
                          {flag.entityTitle && (
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {flag.entityTitle}
                            </p>
                          )}
                          <p className="mt-0.5 line-clamp-3 text-slate-600 dark:text-slate-300">
                            {flag.previewSnippet}
                          </p>
                          {flag.details && (
                            <p className="mt-1.5 rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              <strong>Note:</strong> {flag.details}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                          {flag.reporterDisplayName}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col gap-2">
                            <input
                              type="text"
                              value={notes[flag.id] ?? ''}
                              onChange={(e) =>
                                setNotes((prev) => ({ ...prev, [flag.id]: e.target.value }))
                              }
                              placeholder="Mandatory resolution note…"
                              aria-label="Resolution note"
                              className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                loading={busyId === flag.id}
                                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                                onClick={() => void handleResolveFlag(flag.id, 'RESOLVED_APPROVED')}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                loading={busyId === flag.id}
                                onClick={() => void handleResolveFlag(flag.id, 'RESOLVED_HIDDEN')}
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                                Hide
                              </Button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Role &amp; Summary</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {fetching ? (
                    <TableRowSkeleton cols={3} />
                  ) : pendingPosts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="p-6">
                        <EmptyState
                          icon={<ShieldCheck className="h-5 w-5 text-emerald-500" />}
                          title="No pending posts"
                          description="All submitted interview experiences have been reviewed."
                          className="border-0 bg-transparent py-10 dark:bg-transparent"
                        />
                      </td>
                    </tr>
                  ) : (
                    pendingPosts.map((post) => (
                      <tr
                        key={post.id}
                        className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <Badge variant="indigo">{post.companyName}</Badge>
                        </td>
                        <td className="max-w-md px-4 py-3.5">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {post.roleTitle}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-slate-600 dark:text-slate-400">
                            {post.summary}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex gap-2">
                            <Button
                              size="sm"
                              loading={busyId === post.id}
                              className="bg-emerald-600 text-white hover:bg-emerald-500"
                              onClick={() => void handlePendingPost(post.id, 'PUBLISHED')}
                            >
                              Publish
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              loading={busyId === post.id}
                              onClick={() => void handlePendingPost(post.id, 'ARCHIVED')}
                            >
                              Archive
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
