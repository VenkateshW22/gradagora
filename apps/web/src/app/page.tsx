import { ArrowRight, BadgeCheck, BookOpen, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { AppHeader } from '@/components/app-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <AppHeader />
      <main className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:48px_48px] opacity-35 dark:bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] dark:opacity-25"
          aria-hidden="true"
        />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-12 px-6 py-20 sm:py-28">
          <div className="max-w-2xl space-y-5">
            <Badge variant="indigo">v1.1.0 · Closed-Network Campus Platform</Badge>
            <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl dark:text-white">
              Verified interview prep meets automated CRC placements.
            </h1>
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              GradAgora gives students structured, company-specific interview experiences while
              giving Faculty and CRC full governance over eligibility, verification, and auditability.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
              >
                Sign in with University SSO
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/interviews"
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Explore Interview Hub
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="space-y-2.5 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <BookOpen className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Structured Prep Hub
                </h2>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Round-by-round Markdown, syntax-highlighted code, LaTeX math, and private
                  presigned diagram uploads with instant PostgreSQL FTS search.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-2.5 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <BadgeCheck className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Real-Time Eligibility
                </h2>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Automated CGPA, backlog, branch, and batch matching paired with BullMQ alerts
                  and auto-linked company interview prep.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-2.5 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Accountable Governance
                </h2>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  University SSO gating, accountable anonymity for peers, Faculty verification,
                  moderation queues, and immutable audit logs.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
