'use client';

import {
  RoundTypeSchema,
  type CompanyDto,
  type DriveType,
  type InterviewVerdict,
  type PostResponseDto,
  type PresignMediaResponseDto,
  type Round,
  type RoundType,
  type TagDto,
} from '@gradagora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { ApiClientError, useAuth } from '@/lib/auth-context';

const ROUND_TYPES = RoundTypeSchema.options;

export default function ShareExperienceWizardPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [tags, setTags] = useState<TagDto[]>([]);

  const [companyId, setCompanyId] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [driveType, setDriveType] = useState<DriveType>('ON_CAMPUS');
  const [batchYear, setBatchYear] = useState(2027);
  const [verdict, setVerdict] = useState<InterviewVerdict>('SELECTED');
  const [difficulty, setDifficulty] = useState(3);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [summary, setSummary] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);

  const [rounds, setRounds] = useState<Round[]>([
    {
      roundNumber: 1,
      type: 'ONLINE_ASSESSMENT',
      durationMinutes: 60,
      contentMarkdown: '',
      mediaObjectKeys: [],
    },
  ]);

  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      apiFetch<{ data: CompanyDto[] }>('/companies'),
      apiFetch<{ data: TagDto[] }>('/tags'),
    ]).then(([c, t]) => {
      setCompanies(c.data);
      setTags(t.data);
      if (c.data[0]) setCompanyId(c.data[0].id);
    });
  }, [user, apiFetch]);

  const handleUploadImage = async (roundIdx: number, file: File) => {
    setError(null);
    setUploadingIdx(roundIdx);
    try {
      const presign = await apiFetch<PresignMediaResponseDto>('/media/presign', {
        method: 'POST',
        body: JSON.stringify({
          contentType: file.type,
          fileSizeBytes: file.size,
          fileName: file.name,
        }),
      });

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error(`Direct storage upload failed (${putRes.status})`);
      }

      setRounds((prev) =>
        prev.map((r, idx) =>
          idx === roundIdx
            ? { ...r, mediaObjectKeys: [...r.mediaObjectKeys, presign.objectKey] }
            : r,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: PostResponseDto }>('/posts', {
        method: 'POST',
        body: JSON.stringify({
          companyId,
          roleTitle,
          driveType,
          batchYear,
          verdict,
          difficulty,
          isAnonymous,
          summary,
          tagIds: selectedTagIds,
          rounds,
        }),
      });
      router.push(`/interviews/${res.data.id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.apiError.error}: ${err.apiError.message}`);
      } else {
        setError('Failed to submit experience');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading || !user) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-3xl items-center justify-center px-6 py-24">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading wizard…</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
        <header className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-950 dark:text-white">
              Share Interview Experience
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Step {step} of 3</p>
          </div>
          <Link
            href="/interviews"
            className="text-sm text-slate-600 hover:underline dark:text-slate-400"
          >
            Cancel
          </Link>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Company</span>
                <select
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Role Title</span>
                <input
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="e.g. SDE Intern / Backend Engineer"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Drive Type</span>
                <select
                  value={driveType}
                  onChange={(e) => setDriveType(e.target.value as DriveType)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="ON_CAMPUS">On-Campus</option>
                  <option value="OFF_CAMPUS">Off-Campus</option>
                  <option value="POOL_CAMPUS">Pool-Campus</option>
                </select>
              </label>

              <label className="text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Batch Year</span>
                <input
                  type="number"
                  value={batchYear}
                  onChange={(e) => setBatchYear(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <label className="text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Verdict</span>
                <select
                  value={verdict}
                  onChange={(e) => setVerdict(e.target.value as InterviewVerdict)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="SELECTED">Selected</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="WAITLISTED">Waitlisted</option>
                  <option value="PENDING">Pending</option>
                </select>
              </label>

              <label className="text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Difficulty (1–5)
                </span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={difficulty}
                  onChange={(e) => setDifficulty(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">Summary</span>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="High-level overview of the process and prep tips (min 10 chars)…"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>

            <div>
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Topic Tags
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {tags.map((t) => {
                  const selected = selectedTagIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSelectedTagIds((prev) =>
                          selected ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${
                        selected
                          ? 'border-slate-950 bg-slate-950 text-white dark:border-indigo-500 dark:bg-indigo-600'
                          : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                Next: Rounds →
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {rounds.map((round, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Round {round.roundNumber}
                  </h2>
                  <div className="flex items-center gap-2">
                    <select
                      value={round.type}
                      onChange={(e) =>
                        setRounds((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, type: e.target.value as RoundType } : r,
                          ),
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {ROUND_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={5}
                      value={round.durationMinutes}
                      onChange={(e) =>
                        setRounds((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, durationMinutes: Number(e.target.value) } : r,
                          ),
                        )
                      }
                      className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      aria-label="Duration minutes"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">min</span>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={round.contentMarkdown}
                  onChange={(e) =>
                    setRounds((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, contentMarkdown: e.target.value } : r,
                      ),
                    )
                  }
                  placeholder="Supports Markdown, ```code``` blocks, and $LaTeX$ math…"
                  className="w-full rounded-md border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <label className="cursor-pointer rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                    {uploadingIdx === idx ? 'Uploading…' : 'Upload Image (PNG/JPG/WebP, max 5MB)'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploadingIdx !== null}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadImage(idx, file);
                      }}
                    />
                  </label>
                  {round.mediaObjectKeys.length > 0 && (
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                      {round.mediaObjectKeys.length} image(s) uploaded
                    </span>
                  )}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setRounds((prev) => [
                  ...prev,
                  {
                    roundNumber: prev.length + 1,
                    type: 'TECHNICAL',
                    durationMinutes: 45,
                    contentMarkdown: '',
                    mediaObjectKeys: [],
                  },
                ])
              }
              className="w-fit rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              + Add Round
            </button>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                Next: Preview &amp; Submit →
              </button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-sm text-slate-700 dark:text-slate-300">
                <strong>Post Anonymously</strong> — displays as &ldquo;Anonymous Student&rdquo; to
                peers (`STUDENT`, `ALUMNI`, `CRC`), while `FACULTY` and `SUPER_ADMIN` retain
                attribution for accountability.
              </span>
            </label>

            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Preview</h2>
              <MarkdownRenderer content={summary || '_No summary provided._'} />
              {rounds.map((r) => (
                <div
                  key={r.roundNumber}
                  className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                >
                  <p className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Round {r.roundNumber}: {r.type} ({r.durationMinutes} min)
                  </p>
                  <MarkdownRenderer content={r.contentMarkdown || '_No notes._'} />
                  {r.mediaObjectKeys.length > 0 && (
                    <p className="mt-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                      Attachments: {r.mediaObjectKeys.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {submitting ? 'Publishing…' : 'Publish Experience'}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
