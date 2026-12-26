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
import { ArrowLeft, ArrowRight, Check, ImagePlus, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select, Textarea } from '@/components/ui/input';
import { ApiClientError, useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';

const ROUND_TYPES = RoundTypeSchema.options;
const STEPS = [
  { id: 1 as const, label: 'Role & Overview' },
  { id: 2 as const, label: 'Interview Rounds' },
  { id: 3 as const, label: 'Preview & Publish' },
];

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
      toast.success('Image uploaded to secure storage');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed';
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleRemoveRound = (idx: number) => {
    setRounds((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((r, i) => ({ ...r, roundNumber: i + 1 })),
    );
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
      toast.success('Interview experience published!');
      router.push(`/interviews/${res.data.id}`);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.error}: ${err.apiError.message}`
          : 'Failed to submit experience';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell breadcrumb="Interviews" title="Share Experience">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Share Interview Experience
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Document each round with Markdown, code blocks, LaTeX math, and screenshots.
            </p>
          </div>
          <Link href="/interviews">
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </Link>
        </div>

        {/* Stepper */}
        <ol className="grid grid-cols-3 gap-2">
          {STEPS.map((s) => {
            const done = step > s.id;
            const active = step === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition',
                    active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                      : done
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                      active
                        ? 'bg-indigo-600 text-white'
                        : done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : s.id}
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle>Role &amp; Overview</CardTitle>
              <CardDescription>Basic metadata to help peers filter this experience.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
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
                  placeholder="e.g. SDE Intern / Backend Engineer"
                />
                <Select
                  label="Drive Type"
                  value={driveType}
                  onChange={(e) => setDriveType(e.target.value as DriveType)}
                >
                  <option value="ON_CAMPUS">On-Campus</option>
                  <option value="OFF_CAMPUS">Off-Campus</option>
                  <option value="POOL_CAMPUS">Pool-Campus</option>
                </Select>
                <Input
                  label="Batch Year"
                  type="number"
                  value={batchYear}
                  onChange={(e) => setBatchYear(Number(e.target.value))}
                />
                <Select
                  label="Verdict"
                  value={verdict}
                  onChange={(e) => setVerdict(e.target.value as InterviewVerdict)}
                >
                  <option value="SELECTED">Selected</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="WAITLISTED">Waitlisted</option>
                  <option value="PENDING">Pending</option>
                </Select>
                <Input
                  label="Difficulty (1–5)"
                  type="number"
                  min={1}
                  max={5}
                  value={difficulty}
                  onChange={(e) => setDifficulty(Number(e.target.value))}
                />
              </div>

              <Textarea
                label="Summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="High-level overview of the process and prep tips (min 10 characters)…"
              />

              <div>
                <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Topic Tags
                </p>
                <div className="flex flex-wrap gap-1.5">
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
                        className={cn(
                          'rounded-full border px-3 py-1 text-xs font-medium transition',
                          selected
                            ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                        )}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => setStep(2)}>
                Next: Rounds
                <ArrowRight className="h-4 w-4" />
              </Button>
            </CardFooter>
          </Card>
        )}

        {step === 2 && (
          <Card>
            <CardHeader>
              <CardTitle>Interview Rounds</CardTitle>
              <CardDescription>
                Supports Markdown, fenced code blocks, and LaTeX math ($...$ / $$...$$).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {rounds.map((round, idx) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="indigo" className="font-mono">
                      Round {round.roundNumber}
                    </Badge>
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
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                        className="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        aria-label="Duration minutes"
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">min</span>
                      {rounds.length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600"
                          onClick={() => handleRemoveRound(idx)}
                          aria-label="Remove round"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <Textarea
                    rows={5}
                    value={round.contentMarkdown}
                    onChange={(e) =>
                      setRounds((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, contentMarkdown: e.target.value } : r,
                        ),
                      )
                    }
                    placeholder="Questions asked, approach, complexity analysis, and takeaways…"
                    className="font-mono text-xs"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                      <ImagePlus className="h-3.5 w-3.5" />
                      {uploadingIdx === idx ? 'Uploading…' : 'Attach Image (max 5 MB)'}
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
                      <Badge variant="emerald" className="font-mono">
                        {round.mediaObjectKeys.length} image(s) attached
                      </Badge>
                    )}
                  </div>
                </div>
              ))}

              <Button
                variant="outline"
                size="sm"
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
              >
                <Plus className="h-3.5 w-3.5" />
                Add Round
              </Button>
            </CardContent>
            <CardFooter>
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button onClick={() => setStep(3)}>
                Next: Preview
                <ArrowRight className="h-4 w-4" />
              </Button>
            </CardFooter>
          </Card>
        )}

        {step === 3 && (
          <Card>
            <CardHeader>
              <CardTitle>Preview &amp; Publish</CardTitle>
              <CardDescription>Confirm formatting and anonymity preference before publishing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <label className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <strong className="text-slate-950 dark:text-white">Post Anonymously</strong> —
                  displays as &ldquo;Anonymous Student&rdquo; to peers (
                  <code className="font-mono">STUDENT</code>,{' '}
                  <code className="font-mono">ALUMNI</code>, <code className="font-mono">CRC</code>
                  ), while <code className="font-mono">FACULTY</code> and{' '}
                  <code className="font-mono">SUPER_ADMIN</code> retain attribution for
                  accountability.
                </span>
              </label>

              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Summary
                  </p>
                  <MarkdownRenderer content={summary || '_No summary provided._'} />
                </div>

                {rounds.map((r) => (
                  <div
                    key={r.roundNumber}
                    className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800"
                  >
                    <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Round {r.roundNumber}: {r.type.replace(/_/g, ' ')} ({r.durationMinutes} min)
                    </p>
                    <MarkdownRenderer content={r.contentMarkdown || '_No notes._'} />
                    {r.mediaObjectKeys.length > 0 && (
                      <p className="mt-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Attachments: {r.mediaObjectKeys.length} file(s)
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
            <CardFooter>
              <Button variant="outline" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button loading={submitting} onClick={() => void handleSubmit()}>
                Publish Experience
              </Button>
            </CardFooter>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
