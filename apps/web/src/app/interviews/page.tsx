'use client';

import type {
  CompanyDto,
  PaginatedResponse,
  PostResponseDto,
  TagDto,
} from '@gradagora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { useAuth } from '@/lib/auth-context';

export default function InterviewsPage() {
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<'feed' | 'companies'>('feed');

  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [tags, setTags] = useState<TagDto[]>([]);
  const [posts, setPosts] = useState<PostResponseDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingPosts, setLoadingPosts] = useState(false);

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
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto flex max-w-5xl items-center justify-center px-6 py-24">
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading interview hub…</p>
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
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              Interview Hub
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Verified, university-specific interview experiences and round breakdowns.
            </p>
          </div>
          {(user.role === 'STUDENT' || user.role === 'ALUMNI' || user.role === 'FACULTY') && (
            <Link
              href="/interviews/new"
              className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              + Share Experience
            </Link>
          )}
        </header>

        <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              activeTab === 'feed'
                ? 'border-slate-950 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Experiences ({total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('companies')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              activeTab === 'companies'
                ? 'border-slate-950 text-slate-950 dark:border-indigo-400 dark:text-white'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Companies ({companies.length})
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
                className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600"
              >
                <h2 className="font-semibold text-slate-950 dark:text-white">{c.name}</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {c.industry ?? 'Technology'}
                </p>
                <p className="mt-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                  {c.postCount} experience{c.postCount === 1 ? '' : 's'}
                </p>
              </button>
            ))}
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            <aside className="flex h-fit flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Search
                </label>
                <input
                  type="search"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Role, topic, keywords…"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Company
                </label>
                <select
                  value={companyId}
                  onChange={(e) => {
                    setCompanyId(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">All Companies</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Topic Tag
                </label>
                <select
                  value={tag}
                  onChange={(e) => {
                    setTag(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">All Tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Verdict
                </label>
                <select
                  value={verdict}
                  onChange={(e) => {
                    setVerdict(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Any Verdict</option>
                  <option value="SELECTED">Selected</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="WAITLISTED">Waitlisted</option>
                  <option value="PENDING">Pending</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => {
                    setDifficulty(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Any</option>
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={String(d)}>
                      {d} / 5
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Batch Year
                </label>
                <input
                  type="number"
                  value={batchYear}
                  onChange={(e) => {
                    setBatchYear(e.target.value);
                    setPage(1);
                  }}
                  placeholder="e.g. 2027"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => {
                    setVerifiedOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                Faculty Verified Only
              </label>
            </aside>

            <section className="flex flex-col gap-4">
              {loadingPosts ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Searching experiences…</p>
              ) : posts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  No interview experiences match these filters yet.
                </div>
              ) : (
                posts.map((post) => (
                  <Link
                    key={post.id}
                    href={`/interviews/${post.id}`}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                          {post.company.name} · {post.batchYear}
                        </p>
                        <h2 className="mt-0.5 text-lg font-semibold text-slate-950 dark:text-white">
                          {post.roleTitle}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {post.verifiedAt && (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Faculty Verified
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {post.verdict}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                      {post.summary}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        By {post.author.displayName} · Difficulty {post.difficulty}/5 ·{' '}
                        {post.rounds.length} round{post.rounds.length === 1 ? '' : 's'}
                      </span>
                      <span className="font-mono">▲ {post.upvoteCount}</span>
                    </div>
                  </Link>
                ))
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
