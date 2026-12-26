'use client';

import type { AuditLogItemDto, PaginatedResponse } from '@gradagora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { ApiClientError, useAuth } from '@/lib/auth-context';

export default function AuditLogsPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [logs, setLogs] = useState<AuditLogItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [actorRole, setActorRole] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadLogs = useCallback(async () => {
    if (!user || user.role !== 'SUPER_ADMIN') return;
    try {
      const params = new URLSearchParams();
      if (action.trim()) params.set('action', action.trim());
      if (entityType.trim()) params.set('entityType', entityType.trim());
      if (actorRole) params.set('actorRole', actorRole);
      params.set('page', String(page));
      params.set('limit', '20');

      const res = await apiFetch<PaginatedResponse<AuditLogItemDto>>(
        `/admin/audit-logs?${params.toString()}`,
      );
      setLogs(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to load audit logs');
    }
  }, [user, apiFetch, action, entityType, actorRole, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-6xl items-center justify-center px-6 py-24">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading audit logs…</p>
        </main>
      </div>
    );
  }

  if (user.role !== 'SUPER_ADMIN') {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-4 px-6 py-24 text-center">
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
            403 FORBIDDEN — Audit logs are restricted to SUPER_ADMIN.
          </p>
          <Link
            href="/profile"
            className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          >
            ← Back to Profile
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-950 dark:text-white">
              Immutable Audit Logs
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Append-only governance trail ({total} record{total === 1 ? '' : 's'}).
            </p>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <section className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <label className="text-xs">
            <span className="font-semibold uppercase text-slate-500 dark:text-slate-400">
              Action
            </span>
            <input
              type="text"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. FLAG_RESOLVED_HIDDEN"
              className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          <label className="text-xs">
            <span className="font-semibold uppercase text-slate-500 dark:text-slate-400">
              Entity Type
            </span>
            <input
              type="text"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              placeholder="POST, CRC_DRIVE…"
              className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          <label className="text-xs">
            <span className="font-semibold uppercase text-slate-500 dark:text-slate-400">
              Actor Role
            </span>
            <select
              value={actorRole}
              onChange={(e) => {
                setActorRole(e.target.value);
                setPage(1);
              }}
              className="mt-1 block rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">All Roles</option>
              <option value="FACULTY">FACULTY</option>
              <option value="CRC">CRC</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
          </label>
        </section>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    No audit records match the current filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <Fragment key={log.id}>
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {log.actorDisplayName}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">
                        {log.actorRole}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-indigo-700 dark:text-indigo-400">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                        {log.entityType} ({log.entityId.slice(0, 8)}…)
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId((curr) => (curr === log.id ? null : log.id))
                          }
                          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {expandedId === log.id ? 'Hide JSON' : 'View JSON'}
                        </button>
                      </td>
                    </tr>
                    {expandedId === log.id && (
                      <tr className="bg-slate-50 dark:bg-slate-950">
                        <td colSpan={6} className="px-4 py-3">
                          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                            {JSON.stringify(log.metadata, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
