'use client';

import type {
  CompanyDto,
  DriveDetailDto,
  PresignMediaResponseDto,
} from '@gradagora/contracts';
import { ArrowLeft, FileUp, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select, Textarea } from '@/components/ui/input';
import { ApiClientError, useAuth } from '@/lib/auth-context';

export default function NewCrcDrivePage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [companies, setCompanies] = useState<CompanyDto[]>([]);

  const [companyId, setCompanyId] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [compensationText, setCompensationText] = useState('');
  const [descriptionMd, setDescriptionMd] = useState('');
  const [applicationDeadline, setApplicationDeadline] = useState('2027-01-31T23:59');
  const [minCgpa, setMinCgpa] = useState('7.00');
  const [maxActiveBacklogs, setMaxActiveBacklogs] = useState('0');
  const [allowedBranches, setAllowedBranches] = useState('CSE, IT, ECE');
  const [targetBatches, setTargetBatches] = useState('2027');
  const [jdObjectKey, setJdObjectKey] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void apiFetch<{ data: CompanyDto[] }>('/companies').then((res) => {
      setCompanies(res.data);
      if (res.data[0]) setCompanyId(res.data[0].id);
    });
  }, [user, apiFetch]);

  const handleUploadPdf = async (file: File) => {
    setError(null);
    setUploadingPdf(true);
    try {
      const presign = await apiFetch<PresignMediaResponseDto>('/media/presign', {
        method: 'POST',
        body: JSON.stringify({
          contentType: 'application/pdf',
          fileSizeBytes: file.size,
          fileName: file.name,
        }),
      });
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`PDF upload failed (${putRes.status})`);
      }
      setJdObjectKey(presign.objectKey);
      toast.success('Job Description PDF uploaded');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
          : err instanceof Error
            ? err.message
            : 'PDF upload failed';
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSubmit = async (publishImmediately: boolean) => {
    setError(null);
    setSubmitting(true);
    try {
      const deadlineIso = new Date(applicationDeadline).toISOString();
      const created = await apiFetch<{ data: DriveDetailDto }>('/drives', {
        method: 'POST',
        body: JSON.stringify({
          companyId,
          roleTitle,
          compensationText,
          descriptionMd,
          jdObjectKey,
          applicationDeadline: deadlineIso,
          minCgpa: Number(minCgpa),
          maxActiveBacklogs: Number(maxActiveBacklogs),
          allowedBranches: allowedBranches
            .split(',')
            .map((b) => b.trim().toUpperCase())
            .filter(Boolean),
          targetBatches: targetBatches
            .split(',')
            .map((b) => Number(b.trim()))
            .filter((n) => Number.isInteger(n)),
        }),
      });

      if (publishImmediately) {
        await apiFetch(`/drives/${created.data.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'OPEN' }),
        });
        toast.success('Drive published and eligible student alerts queued!');
      } else {
        toast.success('Drive saved as DRAFT');
      }

      router.push(`/drives/${created.data.id}`);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
          : 'Failed to create drive';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isLoading && user && user.role !== 'CRC' && user.role !== 'SUPER_ADMIN') {
    return (
      <AppShell breadcrumb="Governance" title="New CRC Drive">
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5 text-rose-500" />}
          title="403 Forbidden"
          description="Only CRC and SUPER_ADMIN roles can create and publish placement drives."
          action={
            <Link href="/drives">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Drives
              </Button>
            </Link>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Governance" title="New CRC Drive">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Create CRC Placement Drive
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Save as DRAFT for review or publish immediately to OPEN and notify eligible students.
            </p>
          </div>
          <Link href="/drives">
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </Link>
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
          <CardHeader>
            <CardTitle>Role &amp; Compensation</CardTitle>
            <CardDescription>Core details shown on the Placement Drives feed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Company"
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Input
                label="Role Title"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Software Development Engineer"
              />
              <Input
                label="CTC / Stipend"
                value={compensationText}
                onChange={(e) => setCompensationText(e.target.value)}
                placeholder="e.g. 18 LPA CTC"
              />
              <Input
                label="Application Deadline"
                type="datetime-local"
                value={applicationDeadline}
                onChange={(e) => setApplicationDeadline(e.target.value)}
              />
            </div>

            <Textarea
              label="Job Description (Markdown)"
              rows={4}
              value={descriptionMd}
              onChange={(e) => setDescriptionMd(e.target.value)}
              placeholder="Role responsibilities, selection process, and location…"
            />

            <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Eligibility Rules
              </p>
              <div className="grid gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/60">
                <Input
                  label="Min CGPA"
                  type="number"
                  step="0.01"
                  value={minCgpa}
                  onChange={(e) => setMinCgpa(e.target.value)}
                />
                <Input
                  label="Max Active Backlogs"
                  type="number"
                  value={maxActiveBacklogs}
                  onChange={(e) => setMaxActiveBacklogs(e.target.value)}
                />
                <Input
                  label="Allowed Branches"
                  hint="Comma-separated (e.g. CSE, IT, ECE)"
                  value={allowedBranches}
                  onChange={(e) => setAllowedBranches(e.target.value)}
                />
                <Input
                  label="Target Batches"
                  hint="Comma-separated years (e.g. 2027)"
                  value={targetBatches}
                  onChange={(e) => setTargetBatches(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">
                <FileUp className="h-3.5 w-3.5" />
                {uploadingPdf ? 'Uploading PDF…' : 'Upload JD PDF (max 10 MB)'}
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  disabled={uploadingPdf}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadPdf(file);
                  }}
                />
              </label>
              {jdObjectKey && (
                <Badge variant="emerald" className="font-mono">
                  Uploaded: {jdObjectKey}
                </Badge>
              )}
            </div>
          </CardContent>
          <CardFooter className="justify-end">
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => void handleSubmit(false)}
            >
              Save as Draft
            </Button>
            <Button
              loading={submitting}
              className="bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              onClick={() => void handleSubmit(true)}
            >
              Create &amp; Publish (OPEN)
            </Button>
          </CardFooter>
        </Card>
      </div>
    </AppShell>
  );
}
