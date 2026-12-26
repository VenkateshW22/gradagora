'use client';

import { ArrowRight, GraduationCap, LogOut, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import { getAvatarTint, getInitials } from '@/lib/initials';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out cleanly');
    router.push('/login');
  };

  if (isLoading || !user) {
    return (
      <AppShell breadcrumb="Workspace" title="Profile">
        <div className="mx-auto max-w-3xl space-y-6">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Workspace" title="Profile">
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-4">
              <div
                className={cn(
                  'flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border text-lg font-bold',
                  getAvatarTint(user.fullName),
                )}
              >
                {getInitials(user.fullName)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {user.fullName}
                  </h1>
                  <Badge variant="indigo" className="font-mono">
                    {user.role}
                  </Badge>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Mail className="h-3.5 w-3.5" />
                  {user.email}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          </CardContent>
        </Card>

        {user.studentProfile && (
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Academic Profile
                </CardTitle>
                <CardDescription>
                  Read-only record verified via University Admin / CRC import.
                </CardDescription>
              </div>
              <Badge variant="emerald">
                <ShieldCheck className="h-3 w-3" />
                Verified
              </Badge>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Roll Number
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user.studentProfile.rollNumber}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Branch
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user.studentProfile.branch}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Batch Year
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user.studentProfile.batchYear}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Current CGPA
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user.studentProfile.currentCgpa.toFixed(2)}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Active Backlogs
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user.studentProfile.activeBacklogs}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Quick Navigation</CardTitle>
            <CardDescription>Jump directly to areas available for your role.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            <Link href="/drives">
              <Button size="sm">
                Placement Drives
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link href="/interviews">
              <Button variant="outline" size="sm">
                Interview Hub
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            {(user.role === 'FACULTY' || user.role === 'SUPER_ADMIN') && (
              <Link href="/moderation">
                <Button variant="outline" size="sm">
                  Moderation Queue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
            {user.role === 'SUPER_ADMIN' && (
              <Link href="/admin/audit-logs">
                <Button variant="outline" size="sm">
                  Audit Logs
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
