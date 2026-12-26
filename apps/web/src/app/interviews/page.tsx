'use client';

import type {
  CompanyDto,
  InterviewVerdict,
  PaginatedResponse,
  PostResponseDto,
  TagDto,
} from '@gradagora/contracts';
import { BadgeCheck, BookOpen, Building2, Plus, Search, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { FeedCardSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import { getAvatarTint, getInitials } from '@/lib/initials';

const VERDICT_VARIANT: Record<InterviewVerdict, BadgeVariant> = {
  SELECTED: 'emerald',
  REJECTED: 'rose',
  WAITLISTED: 'amber',
  PENDING: 'slate',
};

export default function InterviewsPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<'feed' | 'companies'>('feed');

  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [tags, setTags] = useState<TagDto[]>([]);
  const [posts, setPosts] = useState<PostResponseDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingPosts, setLoadingPosts] = useState(true);

  const [q, setQ] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [tag, setTag] = useState('');
  const [verdict, setVerdict] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [batchYear, setBatchYear] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [page, setPage] = useState(1);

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
    });
  }, [user, apiFetch]);

  const fetchPosts = useCallback(async () => {
    if (!user) return;
    setLoadingPosts(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (companyId) params.set('companyId', companyId);
      if (tag) params.set('tag', tag);
      if (verdict) params.set('verdict', verdict);
      if (difficulty) params.set('difficulty', difficulty);
      if (batchYear) params.set('batchYear', batchYear);
      if (verifiedOnly) params.set('verifiedOnly', 'true');
      params.set('page', String(page));
      params.set('limit', '20');

      const res = await apiFetch<PaginatedResponse<PostResponseDto>>(
        `/posts?${params.toString()}`,
      );
      setPosts(res.data);
      setTotal(res.meta.total);
    } finally {
      setLoadingPosts(false);
    }
  }, [user, apiFetch, q, companyId, tag, verdict, difficulty, batchYear, verifiedOnly, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPosts();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchPosts]);

  if (isLoading || !user) {
    return (
      <AppShell title="Interviews" breadcrumb="Workspace">
        <div className="space-y-3">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      </AppShell>
    );
  }

  const canShare = user.role === 'STUDENT' || user.role === 'ALUMNI' || user.role === 'FACULTY';

  return (
    <AppShell title="Interview Hub" breadcrumb="Workspace">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              Interview Hub
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Verified, university-specific interview experiences and round breakdowns.
            </p>
          </div>
          {canShare && (
            <Link
              href="/interviews/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Share Experience
            </Link>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className={cn(
              'inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition',
              activeTab === 'feed'
                ? 'border-indigo-600 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            <BookOpen className="h-4 w-4" />
            Experiences
            <Badge variant="slate" className="px-1.5 py-0 text-[10px]">
              {total}
            </Badge>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('companies')}
            className={cn(
              'inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition',
              activeTab === 'companies'
                ? 'border-indigo-600 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            <Building2 className="h-4 w-4" />
            Companies
            <Badge variant="slate" className="px-1.5 py-0 text-[10px]">
              {companies.length}
            </Badge>
          </button>
        </div>

        {activeTab === 'companies' ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCompanyId(c.id);
                  setActiveTab('feed');
                  setPage(1);
                }}
                className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-white p-5 text-left shadow-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/50"
              >
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-bold',
                    getAvatarTint(c.name),
                  )}
                >
                  {getInitials(c.name)}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                    {c.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {c.industry ?? 'Technology'}
                  </p>
                  <p className="mt-2 font-mono text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    {c.postCount} experience{c.postCount === 1 ? '' : 's'}
                  </p>
                </div>
              </button>
            ))}
          </section>
        ) : (
          <div className="space-y-4">
            {/* Horizontal Filter Toolbar */}
            <Card className="p-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    type="search"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search role, topic, keywords…"
                    className="pl-9"
                  />
                </div>
                <Select
                  value={companyId}
                  onChange={(e) => {
                    setCompanyId(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by company"
                  className="w-auto min-w-[136px] text-xs"
                >
                  <option value="">All Companies</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={tag}
                  onChange={(e) => {
                    setTag(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by tag"
                  className="w-auto min-w-[112px] text-xs"
                >
                  <option value="">All Tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={verdict}
                  onChange={(e) => {
                    setVerdict(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by verdict"
                  className="w-auto min-w-[122px] text-xs"
                >
                  <option value="">Any Verdict</option>
                  <option value="SELECTED">Selected</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="WAITLISTED">Waitlisted</option>
                  <option value="PENDING">Pending</option>
                </Select>
                <Select
                  value={difficulty}
                  onChange={(e) => {
                    setDifficulty(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by difficulty"
                  className="w-auto min-w-[132px] text-xs"
                >
                  <option value="">Any Difficulty</option>
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={String(d)}>
                      {d} / 5
                    </option>
                  ))}
                </Select>
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedOnly((v) => !v);
                    setPage(1);
                  }}
                  className={cn(
                    'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition',
                    verifiedOnly
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Verified
                </button>
              </div>
              {batchYear && (
                <button
                  type="button"
                  onClick={() => setBatchYear('')}
                  className="mt-2 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Clear batch filter ({batchYear})
                </button>
              )}
            </Card>

            {/* Feed */}
            <section className="space-y-3">
              {loadingPosts ? (
                <>
                  <FeedCardSkeleton />
                  <FeedCardSkeleton />
                  <FeedCardSkeleton />
                </>
              ) : posts.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title="No interview experiences found"
                  description="Try adjusting your search or filter criteria, or be the first to share an experience."
                  action={
                    canShare ? (
                      <Link
                        href="/interviews/new"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Share Experience
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                posts.map((post) => (
                  <Link
                    key={post.id}
                    href={`/interviews/${post.id}`}
                    className="group block rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/50"
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-bold',
                          getAvatarTint(post.company.name),
                        )}
                      >
                        {getInitials(post.company.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {post.company.name}
                            </span>{' '}
                            · Batch {post.batchYear}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {post.verifiedAt && (
                              <Badge variant="emerald">
                                <BadgeCheck className="h-3 w-3" />
                                Faculty Verified
                              </Badge>
                            )}
                            <Badge variant={VERDICT_VARIANT[post.verdict]}>{post.verdict}</Badge>
                          </div>
                        </div>
                        <h2 className="mt-1 text-base font-semibold text-slate-950 transition group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                          {post.roleTitle}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                          {post.summary}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            By {post.author.displayName} · Difficulty {post.difficulty}/5 ·{' '}
                            {post.rounds.length} round{post.rounds.length === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-600 dark:text-slate-300">
                            <ThumbsUp className="h-3 w-3" />
                            {post.upvoteCount}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
