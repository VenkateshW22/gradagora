'use client';

import type {
  CompanyDto,
  DriveDetailDto,
  PresignMediaResponseDto,
} from '@gradagora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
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
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
          : err instanceof Error
            ? err.message
            : 'PDF upload failed',
      );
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
      }

      router.push(`/drives/${created.data.id}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
          : 'Failed to create drive',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading || !user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-6">
        <p className="text-sm text-slate-500">Loading…</p>
      </main>
    );
  }

  if (user.role !== 'CRC' && user.role !== 'SUPER_ADMIN') {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          403 FORBIDDEN — Only CRC and SUPER_ADMIN roles can create placement drives.
        </p>
        <Link href="/drives" className="text-sm text-indigo-600 hover:underline">
          ← Back to Drives
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-6 py-10">
      <header className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Create CRC Placement Drive</h1>
          <p className="text-xs text-slate-500">Saves as DRAFT or publishes immediately to OPEN.</p>
        </div>
        <Link href="/drives" className="text-sm text-slate-600 hover:underline">
          Cancel
        </Link>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="font-medium text-slate-700">Company</span>
            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Role Title</span>
            <input
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="e.g. Software Development Engineer"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">CTC / Stipend</span>
            <input
              type="text"
              value={compensationText}
              onChange={(e) => setCompensationText(e.target.value)}
              placeholder="e.g. 18 LPA CTC"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Application Deadline</span>
            <input
              type="datetime-local"
              value={applicationDeadline}
              onChange={(e) => setApplicationDeadline(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="font-medium text-slate-700">Job Description (Markdown)</span>
          <textarea
            rows={4}
            value={descriptionMd}
            onChange={(e) => setDescriptionMd(e.target.value)}
            placeholder="Role responsibilities, selection process, and location…"
            className="mt-1 w-full rounded-md border border-slate-300 p-3 text-sm"
          />
        </label>

        <div className="grid gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="font-medium text-slate-700">Min CGPA</span>
            <input
              type="number"
              step="0.01"
              value={minCgpa}
              onChange={(e) => setMinCgpa(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Max Active Backlogs</span>
            <input
              type="number"
              value={maxActiveBacklogs}
              onChange={(e) => setMaxActiveBacklogs(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Allowed Branches (comma-separated)</span>
            <input
              type="text"
              value={allowedBranches}
              onChange={(e) => setAllowedBranches(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Target Batches (comma-separated)</span>
            <input
              type="text"
              value={targetBatches}
              onChange={(e) => setTargetBatches(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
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
            <span className="font-mono text-xs text-emerald-700">Uploaded: {jdObjectKey}</span>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            Save as Draft
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit(true)}
            className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? 'Publishing…' : 'Create & Publish (OPEN)'}
          </button>
        </div>
      </section>
    </main>
  );
}
