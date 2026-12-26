'use client';

import type { AuditLogItemDto, PaginatedResponse } from '@gradagora/contracts';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ScrollText,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { TableRowSkeleton } from '@/components/ui/skeleton';
import { ApiClientError, useAuth } from '@/lib/auth-context';

const ROLE_VARIANT: Record<string, BadgeVariant> = {
  SUPER_ADMIN: 'indigo',
  FACULTY: 'emerald',
  CRC: 'amber',
};

export default function AuditLogsPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [logs, setLogs] = useState<AuditLogItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [fetching, setFetching] = useState(true);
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
    setFetching(true);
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
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to load audit logs');
    } finally {
      setFetching(false);
    }
  }, [user, apiFetch, action, entityType, actorRole, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (!isLoading && user && user.role !== 'SUPER_ADMIN') {
    return (
      <AppShell breadcrumb="Governance" title="Audit Logs">
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5 text-rose-500" />}
          title="403 Forbidden"
          description="Immutable audit logs are restricted to SUPER_ADMIN accounts."
          action={
            <Link href="/profile">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Profile
              </Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Governance" title="Audit Logs">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Immutable Audit Logs
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Append-only governance trail ({total} record{total === 1 ? '' : 's'}).
            </p>
          </div>
          <Badge variant="slate" className="font-mono">
            Read-Only
          </Badge>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
            <Input
              label="Action"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. FLAG_RESOLVED_HIDDEN"
              className="font-mono text-xs"
            />
            <Input
              label="Entity Type"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
              placeholder="POST, CRC_DRIVE, BATCH…"
              className="font-mono text-xs"
            />
            <Select
              label="Actor Role"
              value={actorRole}
              onChange={(e) => {
                setActorRole(e.target.value);
                setPage(1);
              }}
              className="text-xs"
            >
              <option value="">All Roles</option>
              <option value="FACULTY">FACULTY</option>
              <option value="CRC">CRC</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </Select>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Actor</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Entity</th>
                  <th className="px-3 py-2.5 text-right">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {fetching ? (
                  <>
                    <TableRowSkeleton cols={6} />
                    <TableRowSkeleton cols={6} />
                    <TableRowSkeleton cols={6} />
                  </>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6">
                      <EmptyState
                        icon={<ScrollText className="h-5 w-5" />}
                        title="No matching audit records"
                        description="Adjust the action, entity type, or role filters to view older events."
                        className="border-0 bg-transparent py-10 dark:bg-transparent"
                      />
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const expanded = expandedId === log.id;
                    return (
                      <Fragment key={log.id}>
                        <tr className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                            {log.actorDisplayName}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <Badge variant={ROLE_VARIANT[log.actorRole] ?? 'slate'} className="font-mono">
                              {log.actorRole}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                            {log.action}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {log.entityType}{' '}
                            <span className="text-slate-400 dark:text-slate-500">
                              ({log.entityId.slice(0, 6)}…)
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setExpandedId((curr) => (curr === log.id ? null : log.id))}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                            >
                              {expanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              {expanded ? 'Hide JSON' : 'View JSON'}
                            </button>
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="bg-slate-50/70 dark:bg-slate-950/70">
                            <td colSpan={6} className="px-3 py-2.5">
                              <pre className="overflow-x-auto rounded-lg border border-slate-200/80 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100 dark:border-slate-800">
                                {JSON.stringify(log.metadata, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
