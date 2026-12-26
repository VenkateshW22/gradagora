'use client';

import type { ModerationQueueResponseDto } from '@gradagora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { ApiClientError, useAuth } from '@/lib/auth-context';

export default function ModerationPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [tab, setTab] = useState<'flags' | 'pending'>('flags');
  const [queue, setQueue] = useState<ModerationQueueResponseDto | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadQueue = useCallback(async () => {
    if (!user || (user.role !== 'FACULTY' && user.role !== 'SUPER_ADMIN')) return;
    try {
      const res = await apiFetch<ModerationQueueResponseDto>('/moderation/queue');
      setQueue(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to load queue');
    }
  }, [user, apiFetch]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleResolveFlag = async (
    flagId: string,
    status: 'RESOLVED_APPROVED' | 'RESOLVED_HIDDEN',
  ) => {
    setError(null);
    setMessage(null);
    const resolutionNote = (notes[flagId] ?? '').trim();
    if (!resolutionNote) {
      setError('A resolution note is mandatory before resolving a flag.');
      return;
    }

    try {
      await apiFetch(`/moderation/flags/${flagId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNote }),
      });
      setMessage(`Flag resolved as ${status}. Audit log recorded.`);
      await loadQueue();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
          : 'Failed to resolve flag',
      );
    }
  };

  const handlePendingPost = async (postId: string, status: 'PUBLISHED' | 'ARCHIVED') => {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/posts/${postId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMessage(`Post updated to ${status}.`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to update post');
    }
  };

  if (isLoading || !user) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-5xl items-center justify-center px-6 py-24">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading moderation queue…</p>
        </main>
      </div>
    );
  }

  if (user.role !== 'FACULTY' && user.role !== 'SUPER_ADMIN') {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-4 px-6 py-24 text-center">
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
            403 FORBIDDEN — Moderation Queue is restricted to FACULTY and SUPER_ADMIN roles.
          </p>
          <Link
            href="/interviews"
            className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          >
            ← Back to Interview Hub
          </Link>
        </main>
      </div>
    );
  }

  const flags = queue?.flags.data ?? [];
  const pendingPosts = queue?.pendingPosts ?? [];

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Moderation Queue</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Review flagged content and pending posts. All decisions write immutable audit logs.
            </p>
          </div>
          {user.role === 'SUPER_ADMIN' && (
            <Link
              href="/admin/audit-logs"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Audit Logs
            </Link>
          )}
        </header>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
          >
            {error}
          </p>
        )}
        {message && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
            {message}
          </p>
        )}

        <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('flags')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'flags'
                ? 'border-slate-950 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            Open Flags ({queue?.flags.meta.total ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'pending'
                ? 'border-slate-950 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            Pending Review Posts ({pendingPosts.length})
          </button>
        </div>

        {tab === 'flags' ? (
          <section className="space-y-4">
            {flags.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                No open flags awaiting review.
              </div>
            ) : (
              flags.map((flag) => (
                <article
                  key={flag.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                        {flag.reason}
                      </span>
                      <span className="ml-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {flag.entityType} · Reported by {flag.reporterDisplayName}
                      </span>
                      {flag.entityTitle && (
                        <h2 className="mt-1 font-semibold text-slate-950 dark:text-white">
                          {flag.entityTitle}
                        </h2>
                      )}
                    </div>
                    {flag.targetPostId && (
                      <Link
                        href={`/interviews/${flag.targetPostId}`}
                        className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Open Post →
                      </Link>
                    )}
                  </div>

                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                    {flag.previewSnippet}
                  </p>

                  {flag.details && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <strong>Reporter note:</strong> {flag.details}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="text"
                      value={notes[flag.id] ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [flag.id]: e.target.value }))}
                      placeholder="Mandatory resolution note…"
                      aria-label="Resolution note"
                      className="min-w-[220px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => void handleResolveFlag(flag.id, 'RESOLVED_APPROVED')}
                      className="rounded-md border border-emerald-600 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/50 dark:bg-slate-950 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveFlag(flag.id, 'RESOLVED_HIDDEN')}
                      className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
                    >
                      Hide
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        ) : (
          <section className="space-y-4">
            {pendingPosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                No pending posts awaiting review.
              </div>
            ) : (
              pendingPosts.map((post) => (
                <article
                  key={post.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                      {post.companyName}
                    </p>
                    <h2 className="font-semibold text-slate-950 dark:text-white">
                      {post.roleTitle}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                      {post.summary}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePendingPost(post.id, 'PUBLISHED')}
                      className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve &amp; Publish
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePendingPost(post.id, 'ARCHIVED')}
                      className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Archive
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}
