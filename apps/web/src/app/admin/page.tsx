'use client';

import type { ArchiveBatchResponse } from '@gradagora/contracts';
import { Archive, ArrowRight, ScrollText, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
      const msg = `Archived batch ${res.batchYear}: ${res.transitionedCount} student(s) transitioned to ${res.toRole}.`;
      setStatusMessage(msg);
      toast.success(msg);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const msg = `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message} (correlationId: ${err.apiError.correlationId})`;
        setErrorBanner(msg);
        toast.error(`${err.apiError.statusCode}: ${err.apiError.message}`);
      } else {
        setErrorBanner('Request failed.');
        toast.error('Request failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell breadcrumb="Governance" title="Admin Console">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Admin Lifecycle Console
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Protected by Zero-Trust RBAC (<code className="font-mono">SUPER_ADMIN</code>).
            </p>
          </div>
          <Badge variant="indigo" className="font-mono">
            {isLoading ? '…' : (user?.role ?? 'UNAUTHENTICATED')}
          </Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Archive className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Batch Archival
            </CardTitle>
            <CardDescription>
              Bulk-transitions all <code className="font-mono">STUDENT</code> accounts in a cohort
              to <code className="font-mono">ALUMNI</code> via{' '}
              <code className="font-mono">POST /api/v1/admin/batches/archive</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-36">
                <Input
                  label="Batch Year"
                  type="number"
                  value={batchYear}
                  onChange={(e) => setBatchYear(e.target.value)}
                  className="font-mono"
                />
              </div>
              <Button loading={submitting} onClick={() => void handleArchiveCheck()}>
                <Archive className="h-4 w-4" />
                Archive Batch
              </Button>
            </div>

            {statusMessage && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                {statusMessage}
              </p>
            )}

            {errorBanner && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 font-mono text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {errorBanner}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Governance Tools</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            <Link href="/admin/audit-logs">
              <Button variant="outline" size="sm">
                <ScrollText className="h-3.5 w-3.5" />
                Audit Logs
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link href="/moderation">
              <Button variant="outline" size="sm">
                <ShieldAlert className="h-3.5 w-3.5" />
                Moderation Queue
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
